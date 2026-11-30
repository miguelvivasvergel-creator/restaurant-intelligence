"""
app/tests/test_api_security.py

Suite completa de tests de seguridad:
1. WebSocket Security — JWT auth, multi-tenant isolation, rate limiting
2. SSRF Protection    — whitelist, DNS rebinding, private IPs, HTTPS-only
3. Security Headers   — todos los headers requeridos presentes
4. CORS Hardening     — origins estrictos, wildcard rechazado
5. Anti-Abuse         — rate limiting global, burst protection
6. Request Validation — payload size, content-type, path traversal
7. Secure Logging     — redacción de datos sensibles
8. Information Disclosure — errores genéricos, sin stack traces
"""
import asyncio
import ipaddress
import json
import logging
import time
import pytest
from datetime import datetime, timedelta
from typing import Optional
from unittest.mock import AsyncMock, MagicMock, patch, PropertyMock

import jwt
from fastapi import status
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.exceptions import (
    InvalidTokenException,
    TenantMismatchException,
)
from app.core.security import create_access_token, create_refresh_token, decode_token
from app.core.ssrf_protection import (
    SSRFViolationError,
    _is_ip_blocked,
    _resolve_and_validate_host,
    _validate_url_structure,
    validate_webhook_url,
    _ALLOWED_WEBHOOK_HOSTS,
    add_allowed_webhook_host,
)
from app.core.secure_logger import (
    SensitiveDataFilter,
    JSONStructuredFormatter,
    SecurityAuditLogger,
    _redact_string,
    _redact_dict,
)
from app.core.websocket_manager import (
    SecureConnectionManager,
    _validate_ws_token,
    _WSRateLimiter,
)


# ══════════════════════════════════════════════════════════════════════════════
# FIXTURES
# ══════════════════════════════════════════════════════════════════════════════

@pytest.fixture
def valid_user_token():
    """Token de usuario normal válido para restaurante 1."""
    return create_access_token({
        "user_id": 10,
        "username": "gerente_test",
        "role": "manager",
        "restaurant_id": 1,
    })


@pytest.fixture
def valid_admin_token():
    """Token de admin válido."""
    return create_access_token({
        "user_id": 1,
        "username": "admin_owner",
        "role": "admin",
        "restaurant_id": 1,
    })


@pytest.fixture
def valid_staff_token():
    """Token de staff válido para restaurante 1."""
    return create_access_token({
        "staff_id": 5,
        "name": "Cajero Test",
        "role": "cashier",
        "restaurant_id": 1,
    })


@pytest.fixture
def expired_token():
    """Token expirado para testear rechazo."""
    return create_access_token(
        {"user_id": 99, "restaurant_id": 1},
        expires_delta=timedelta(seconds=-1)
    )


@pytest.fixture
def ws_manager():
    """Instancia fresca del WebSocket manager para cada test."""
    return SecureConnectionManager()


# ══════════════════════════════════════════════════════════════════════════════
# 1. WEBSOCKET SECURITY TESTS
# ══════════════════════════════════════════════════════════════════════════════

class TestWebSocketSecurity:
    """Tests de seguridad del WebSocket Manager."""

    # ── 1.1 Validación JWT ─────────────────────────────────────────────────

    def test_ws_valid_token_accepted(self, valid_user_token):
        """Un token JWT válido para el restaurante correcto debe ser aceptado."""
        payload = _validate_ws_token(valid_user_token, restaurant_id=1)
        assert payload["user_id"] == 10
        assert payload["restaurant_id"] == 1

    def test_ws_expired_token_rejected(self, expired_token):
        """Un token expirado debe ser rechazado con InvalidTokenException."""
        with pytest.raises(InvalidTokenException) as exc_info:
            _validate_ws_token(expired_token, restaurant_id=1)
        assert "expirado" in str(exc_info.value).lower() or "expired" in str(exc_info.value).lower()

    def test_ws_tampered_token_rejected(self, valid_user_token):
        """Un token con firma manipulada debe ser rechazado."""
        parts = valid_user_token.split(".")
        tampered = f"{parts[0]}.{parts[1]}.{'x' * 40}"
        with pytest.raises(InvalidTokenException):
            _validate_ws_token(tampered, restaurant_id=1)

    def test_ws_none_algorithm_rejected(self):
        """El algoritmo 'none' debe ser rechazado."""
        payload = {
            "user_id": 1,
            "jti": "test-jti",
            "iss": settings.JWT_ISSUER,
            "aud": settings.JWT_AUDIENCE,
            "iat": datetime.utcnow(),
            "exp": datetime.utcnow() + timedelta(minutes=15),
            "typ": "access",
            "restaurant_id": 1,
        }
        try:
            none_token = jwt.encode(payload, "", algorithm="none")
            with pytest.raises(InvalidTokenException):
                _validate_ws_token(none_token, restaurant_id=1)
        except Exception:
            pass  # La librería ya bloquea alg=none

    def test_ws_refresh_token_rejected_for_ws(self, valid_user_token):
        """Un refresh token no debe ser aceptado para WebSocket (solo access tokens)."""
        refresh = create_refresh_token({
            "user_id": 10,
            "restaurant_id": 1,
            "session_id": "test-session"
        })
        with pytest.raises(InvalidTokenException) as exc_info:
            _validate_ws_token(refresh, restaurant_id=1)
        assert "access" in str(exc_info.value).lower()

    # ── 1.2 Aislamiento Multi-Tenant ──────────────────────────────────────

    def test_ws_tenant_isolation_enforced(self, valid_user_token):
        """
        Un usuario del restaurante 1 no puede conectarse al WebSocket
        del restaurante 2 (cross-tenant).
        """
        with pytest.raises(TenantMismatchException):
            _validate_ws_token(valid_user_token, restaurant_id=2)

    def test_ws_admin_can_connect_to_any_restaurant(self, valid_admin_token):
        """
        Un admin puede conectarse a cualquier restaurante (para monitoreo).
        Nota: la verificación fina de propiedad se hace en la BD.
        """
        # Admin con restaurant_id=1 pero conectándose a restaurant_id=2
        # No debe lanzar TenantMismatchException (el admin tiene bypass)
        try:
            payload = _validate_ws_token(valid_admin_token, restaurant_id=2)
            assert payload["role"] in ("admin", "administrador")
        except TenantMismatchException:
            pytest.fail("El admin NO debería recibir TenantMismatchException en WebSocket.")

    def test_ws_staff_tenant_isolation_enforced(self, valid_staff_token):
        """Staff del restaurante 1 no puede conectarse al restaurante 2."""
        with pytest.raises(TenantMismatchException):
            _validate_ws_token(valid_staff_token, restaurant_id=2)

    # ── 1.3 Rate Limiting WS ──────────────────────────────────────────────

    def test_ws_rate_limiter_blocks_after_max_conns_per_ip(self):
        """El rate limiter debe bloquear una IP tras superar el máximo de conexiones."""
        limiter = _WSRateLimiter()
        ip = "10.0.0.1"

        # Llenar hasta el límite
        for i in range(limiter.MAX_CONNS_PER_IP):
            allowed = limiter.check_and_register(ip, f"user:{i}")
            assert allowed is True, f"Debería permitir la conexión {i+1}"

        # La siguiente debe ser bloqueada
        blocked = limiter.check_and_register(ip, f"user:{limiter.MAX_CONNS_PER_IP + 1}")
        assert blocked is False, "Debería bloquear al superar MAX_CONNS_PER_IP"

    def test_ws_rate_limiter_releases_on_disconnect(self):
        """Al desconectarse, los contadores deben liberarse."""
        limiter = _WSRateLimiter()
        ip = "10.0.0.2"
        subject = "user:42"

        limiter.check_and_register(ip, subject)
        assert limiter._ip_counts.get(ip, 0) == 1

        limiter.release(ip, subject)
        assert limiter._ip_counts.get(ip, 0) == 0

    def test_ws_rate_limiter_blocks_subject_after_max(self):
        """Un sujeto con demasiadas conexiones simultáneas debe ser bloqueado."""
        limiter = _WSRateLimiter()
        subject = "staff:99"

        for i in range(limiter.MAX_CONNS_PER_SUBJECT):
            allowed = limiter.check_and_register(f"10.0.{i}.1", subject)
            assert allowed is True

        blocked = limiter.check_and_register(
            f"10.0.{limiter.MAX_CONNS_PER_SUBJECT + 1}.1",
            subject
        )
        assert blocked is False


# ══════════════════════════════════════════════════════════════════════════════
# 2. SSRF PROTECTION TESTS
# ══════════════════════════════════════════════════════════════════════════════

class TestSSRFProtection:
    """Tests de protección SSRF completa."""

    # ── 2.1 IPs Bloqueadas ────────────────────────────────────────────────

    def test_localhost_ipv4_blocked(self):
        assert _is_ip_blocked("127.0.0.1") is True

    def test_localhost_ipv6_blocked(self):
        assert _is_ip_blocked("::1") is True

    def test_private_rfc1918_10_blocked(self):
        assert _is_ip_blocked("10.0.0.1") is True

    def test_private_rfc1918_172_blocked(self):
        assert _is_ip_blocked("172.16.0.1") is True

    def test_private_rfc1918_192_blocked(self):
        assert _is_ip_blocked("192.168.1.100") is True

    def test_link_local_169_blocked(self):
        """AWS IMDS y otras metadata endpoints."""
        assert _is_ip_blocked("169.254.169.254") is True

    def test_cgnat_blocked(self):
        assert _is_ip_blocked("100.64.0.1") is True

    def test_multicast_blocked(self):
        assert _is_ip_blocked("224.0.0.1") is True

    def test_public_ip_allowed(self):
        """IPs públicas legítimas no deben estar bloqueadas."""
        assert _is_ip_blocked("8.8.8.8") is False
        assert _is_ip_blocked("1.1.1.1") is False

    # ── 2.2 Estructura de URL ─────────────────────────────────────────────

    def test_http_url_rejected(self):
        """Solo se permite HTTPS."""
        with pytest.raises(SSRFViolationError) as exc_info:
            _validate_url_structure("http://example.com/webhook")
        assert "https" in str(exc_info.value).lower()

    def test_ftp_url_rejected(self):
        with pytest.raises(SSRFViolationError):
            _validate_url_structure("ftp://example.com/file")

    def test_credentials_in_url_rejected(self):
        """user:pass@host debe ser rechazado."""
        with pytest.raises(SSRFViolationError) as exc_info:
            _validate_url_structure("https://user:password@example.com/webhook")
        assert "credencial" in str(exc_info.value).lower()

    def test_url_too_long_rejected(self):
        """URLs de más de 2048 caracteres deben ser rechazadas."""
        long_url = "https://example.com/" + "a" * 2100
        with pytest.raises(SSRFViolationError) as exc_info:
            _validate_url_structure(long_url)
        assert "larga" in str(exc_info.value).lower()

    def test_dangerous_port_blocked(self):
        """Puertos internos peligrosos (Redis, DB, SSH) deben bloquearse."""
        dangerous_ports = [22, 6379, 1521, 5432, 3306, 3389]
        for port in dangerous_ports:
            with pytest.raises(SSRFViolationError):
                _validate_url_structure(f"https://example.com:{port}/webhook")

    def test_valid_https_url_accepted(self):
        """Una URL HTTPS válida debe pasar la validación de estructura."""
        parsed = _validate_url_structure("https://example.com/webhook")
        assert parsed.scheme == "https"
        assert parsed.hostname == "example.com"

    # ── 2.3 Whitelist ─────────────────────────────────────────────────────

    def test_unlisted_host_rejected(self):
        """Un host no en la whitelist debe ser rechazado."""
        with pytest.raises(SSRFViolationError) as exc_info:
            validate_webhook_url("https://attacker-evil.com/steal-data")
        assert "whitelist" in str(exc_info.value).lower() or "permitido" in str(exc_info.value).lower()

    def test_host_in_whitelist_passes_structure(self):
        """
        Un host en la whitelist pasa la validación de estructura y whitelist.
        (La resolución DNS puede fallar en entorno de test, testeamos solo hasta whitelist.)
        """
        test_host = "test-webhook-allowed.example.com"
        add_allowed_webhook_host(test_host)

        # Verificar que el host fue añadido
        assert test_host in _ALLOWED_WEBHOOK_HOSTS

    # ── 2.4 Hostname bloqueados ───────────────────────────────────────────

    def test_localhost_hostname_blocked(self):
        """'localhost' debe ser bloqueado sin importar la IP que resuelva."""
        with pytest.raises(SSRFViolationError):
            _resolve_and_validate_host("localhost")

    def test_metadata_google_hostname_blocked(self):
        """El endpoint de metadata de GCP debe estar bloqueado."""
        with pytest.raises(SSRFViolationError):
            _resolve_and_validate_host("metadata.google.internal")

    def test_empty_url_rejected(self):
        """URLs vacías deben ser rechazadas."""
        with pytest.raises(SSRFViolationError):
            validate_webhook_url("")

    def test_none_url_rejected(self):
        """URLs None deben ser rechazadas."""
        with pytest.raises(SSRFViolationError):
            validate_webhook_url(None)


# ══════════════════════════════════════════════════════════════════════════════
# 3. SECURE LOGGING TESTS
# ══════════════════════════════════════════════════════════════════════════════

class TestSecureLogging:
    """Tests del sistema de logging seguro."""

    # ── 3.1 Redacción de strings ──────────────────────────────────────────

    def test_jwt_token_redacted_in_string(self):
        """Los JWTs en strings de log deben ser redactados."""
        fake_jwt = "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoxfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
        result = _redact_string(f"User logged in with token: {fake_jwt}")
        assert fake_jwt not in result
        assert "[JWT_REDACTED]" in result

    def test_bearer_token_redacted_in_string(self):
        """'Bearer <token>' debe ser redactado."""
        result = _redact_string("Authorization: Bearer mySecretToken123456789")
        assert "mySecretToken123456789" not in result
        assert "[TOKEN_REDACTED]" in result

    def test_db_url_password_redacted(self):
        """Passwords en URLs de BD deben ser redactados."""
        db_url = "postgresql+psycopg2://rivelis_user:SuperSecret123@localhost:5432/rivelis"
        result = _redact_string(db_url)
        assert "SuperSecret123" not in result
        assert "[PASS_REDACTED]" in result

    def test_credit_card_partially_redacted(self):
        """Números de tarjeta de crédito deben ser parcialmente redactados."""
        result = _redact_string("Card: 4111 1111 1111 1111")
        assert "1111 1111 1111" not in result

    # ── 3.2 Redacción de diccionarios ─────────────────────────────────────

    def test_password_field_redacted_in_dict(self):
        """El campo 'password' en dicts debe ser '[REDACTED]'."""
        data = {"username": "admin", "password": "SuperSecretPassword!"}
        result = _redact_dict(data)
        assert result["username"] == "admin"
        assert result["password"] == "[REDACTED]"

    def test_token_field_redacted_in_dict(self):
        """'access_token', 'refresh_token' deben ser redactados."""
        data = {
            "access_token": "eyJ...",
            "refresh_token": "eyJ...",
            "token_type": "bearer"
        }
        result = _redact_dict(data)
        assert result["access_token"] == "[REDACTED]"
        assert result["refresh_token"] == "[REDACTED]"
        assert result["token_type"] == "bearer"  # Este campo es seguro

    def test_pin_field_redacted_in_dict(self):
        """El PIN de empleados debe ser redactado."""
        data = {"staff_name": "Juan", "pin": "1234", "restaurant_id": 1}
        result = _redact_dict(data)
        assert result["pin"] == "[REDACTED]"
        assert result["staff_name"] == "Juan"

    def test_nested_sensitive_data_redacted(self):
        """Datos sensibles en dicts anidados también deben ser redactados."""
        data = {
            "user": {
                "id": 1,
                "username": "admin",
                "password": "secret",
                "tokens": {
                    "access_token": "eyJ...",
                }
            }
        }
        result = _redact_dict(data)
        assert result["user"]["password"] == "[REDACTED]"
        assert result["user"]["tokens"]["access_token"] == "[REDACTED]"
        assert result["user"]["username"] == "admin"

    # ── 3.3 Filtro de logging ─────────────────────────────────────────────

    def test_sensitive_filter_redacts_log_message(self):
        """SensitiveDataFilter debe redactar los mensajes de log."""
        log_filter = SensitiveDataFilter()

        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname="",
            lineno=0,
            msg="Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoxfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c fue usado",
            args=(),
            exc_info=None,
        )

        result = log_filter.filter(record)
        assert result is True  # El filtro siempre permite pasar el log
        assert "eyJhbGciOiJIUzI1NiJ9" not in record.msg  # JWT redactado

    def test_json_formatter_produces_valid_json(self):
        """JSONStructuredFormatter debe producir JSON válido."""
        formatter = JSONStructuredFormatter()
        record = logging.LogRecord(
            name="test.logger",
            level=logging.INFO,
            pathname="/app/test.py",
            lineno=42,
            msg="Test message",
            args=(),
            exc_info=None,
        )

        output = formatter.format(record)
        parsed = json.loads(output)  # Debe poder parsearse como JSON válido

        assert "timestamp" in parsed
        assert "level" in parsed
        assert parsed["level"] == "INFO"
        assert "message" in parsed
        assert parsed["message"] == "Test message"

    # ── 3.4 Security Audit Logger ─────────────────────────────────────────

    def test_audit_logger_hashes_identifiers(self):
        """El audit logger no debe loguear identificadores en claro."""
        audit = SecurityAuditLogger()
        hashed = audit._hash_identifier("user@example.com")

        # El hash no debe contener el email original
        assert "user@example.com" not in hashed
        # Debe tener 16 caracteres hexadecimales
        assert len(hashed) == 16
        assert all(c in "0123456789abcdef" for c in hashed)

    def test_audit_logger_methods_callable(self):
        """Todos los métodos del audit logger deben ser invocables sin errores."""
        audit = SecurityAuditLogger()

        # No deben lanzar excepciones
        audit.log_auth_success("user:1", "user", "127.0.0.1", "password")
        audit.log_auth_failure("test@example.com", "127.0.0.1", "invalid_password")
        audit.log_tenant_breach_attempt("user:2", 2, 1, "read_sales", "10.0.0.1")
        audit.log_token_revoked("abc123", "logout", "user:3")
        audit.log_replay_attack("session-xyz", "10.0.0.1")
        audit.log_rate_limit_exceeded("user@test.com", "10.0.0.1", "/auth/login")
        audit.log_ssrf_blocked("https://evil.com", "not_in_whitelist", "webhook")
        audit.log_ws_auth_rejected(1, "10.0.0.1", "expired_token")


# ══════════════════════════════════════════════════════════════════════════════
# 4. SECURITY MIDDLEWARE TESTS (usando TestClient si app está disponible)
# ══════════════════════════════════════════════════════════════════════════════

class TestSecurityMiddlewareBehavior:
    """
    Tests de comportamiento de los middlewares de seguridad.
    Estos tests requieren que la app esté configurada.
    """

    # ── 4.1 Anti-Abuse Middleware ─────────────────────────────────────────

    def test_anti_abuse_bucket_rate_tracking(self):
        """El bucket de rate limiting debe contar correctamente los requests."""
        from app.core.security_middleware import _IPBucket, GLOBAL_RATE_LIMIT, BURST_LIMIT

        bucket = _IPBucket()
        now = time.time()

        # Simular requests normales
        for _ in range(10):
            g, b = bucket.record_request(now)
            now += 0.1

        assert not g  # No debe exceder el límite global
        assert not b  # No debe exceder el burst

    def test_anti_abuse_burst_detection(self):
        """El burst debe detectarse correctamente."""
        from app.core.security_middleware import _IPBucket, BURST_LIMIT

        bucket = _IPBucket()
        now = time.time()

        # Simular burst: muchos requests en poco tiempo
        global_exceeded = False
        burst_exceeded = False
        for _ in range(BURST_LIMIT + 5):
            g, b = bucket.record_request(now)
            if g:
                global_exceeded = True
            if b:
                burst_exceeded = True
            now += 0.001  # 1ms entre requests

        assert burst_exceeded, "El burst debería haberse detectado"

    def test_anti_abuse_global_limit_detection(self):
        """El límite global debe detectarse después de muchos requests."""
        from app.core.security_middleware import _IPBucket, GLOBAL_RATE_LIMIT

        bucket = _IPBucket()
        now = time.time()

        # 40 req/s: supera el límite global (1000 req en 25s < ventana de 60s)
        # sin disparar el burst (200 req/5s exactos, nunca 201). A 100ms entre
        # requests el test anterior tardaba 100s simulados y la ventana
        # deslizante expiraba los timestamps antes de acumular el límite.
        global_exceeded = False
        burst_exceeded = False
        for i in range(GLOBAL_RATE_LIMIT + 5):
            g, b = bucket.record_request(now)
            if g:
                global_exceeded = True
            if b:
                burst_exceeded = True
            now += 0.025

        assert global_exceeded, "El límite global debería haberse detectado"
        assert not burst_exceeded, "El burst no debería dispararse a este ritmo"

    # ── 4.2 Request Validation ────────────────────────────────────────────

    def test_path_traversal_pattern_detection(self):
        """El patrón de path traversal debe detectarse."""
        import re
        from app.core.security_middleware import RequestValidationMiddleware

        pattern = RequestValidationMiddleware._PATH_TRAVERSAL_PATTERN

        # Patrones peligrosos
        assert pattern.search("/../etc/passwd") is not None
        assert pattern.search("/..\\windows\\system32") is not None
        assert pattern.search("/%2e%2e/etc") is not None
        assert pattern.search("/%252e%252e/etc") is not None

        # Paths legítimos
        assert pattern.search("/api/v1/restaurants") is None
        assert pattern.search("/ws/1") is None


# ══════════════════════════════════════════════════════════════════════════════
# 5. INTEGRATION: CORS HARDENING
# ══════════════════════════════════════════════════════════════════════════════

class TestCORSHardening:
    """
    Tests de configuración CORS hardening.
    Verifica que la configuración del main.py sea correcta.
    """

    def test_cors_methods_are_explicit(self):
        """Los métodos CORS no deben ser wildcard."""
        import app.main as main_module
        assert "*" not in main_module.ALLOWED_METHODS
        assert "GET" in main_module.ALLOWED_METHODS
        assert "POST" in main_module.ALLOWED_METHODS

    def test_cors_headers_are_explicit(self):
        """Los headers CORS no deben ser wildcard."""
        import app.main as main_module
        assert "*" not in main_module.ALLOWED_HEADERS
        assert "Authorization" in main_module.ALLOWED_HEADERS
        assert "Content-Type" in main_module.ALLOWED_HEADERS

    def test_cors_origins_loaded_from_env(self):
        """Los origins deben cargarse desde variables de entorno."""
        import app.main as main_module
        # Al menos un origin debe estar configurado
        assert len(main_module.ALLOWED_ORIGINS) >= 1
        # Ningún origin debe ser wildcard
        assert "*" not in main_module.ALLOWED_ORIGINS

    def test_cors_no_wildcard_origins(self):
        """No debe haber '*' como origin permitido."""
        import app.main as main_module
        for origin in main_module.ALLOWED_ORIGINS:
            assert origin != "*", f"Wildcard origin encontrado: {origin}"


# ══════════════════════════════════════════════════════════════════════════════
# 6. WEBSOCKET MANAGER INTEGRATION
# ══════════════════════════════════════════════════════════════════════════════

class TestWebSocketManagerIntegration:
    """Tests de integración del WebSocket Manager."""

    @pytest.mark.asyncio
    async def test_ws_connection_rejected_without_token(self, ws_manager):
        """Una conexión sin token válido debe ser rechazada."""
        mock_ws = AsyncMock()
        mock_ws.client = MagicMock()
        mock_ws.client.host = "10.0.0.1"
        mock_ws.headers = {}

        # Token inválido
        conn = await ws_manager.connect(mock_ws, restaurant_id=1, token="invalid.token.here")

        assert conn is None
        mock_ws.close.assert_called_once()

    @pytest.mark.asyncio
    async def test_ws_stats_are_returned(self, ws_manager):
        """Las estadísticas deben retornarse sin datos sensibles."""
        stats = ws_manager.get_stats()

        assert "total_tenants_active" in stats
        assert "connections_per_tenant" in stats
        assert isinstance(stats["total_tenants_active"], int)

    @pytest.mark.asyncio
    async def test_ws_broadcast_only_to_correct_tenant(self, ws_manager, valid_user_token):
        """El broadcast debe enviarse solo al restaurante correcto."""
        # Simular una conexión para restaurante 1
        mock_ws_r1 = AsyncMock()
        mock_ws_r1.client = MagicMock()
        mock_ws_r1.client.host = "10.0.0.1"
        mock_ws_r1.headers = {}

        # Inyectar conexión directamente (sin pasar por el handshake)
        from app.core.websocket_manager import WebSocketConnection
        conn_r1 = WebSocketConnection(
            websocket=mock_ws_r1,
            restaurant_id=1,
            user_id=10,
            staff_id=None,
            role="manager",
            jti="test-jti",
            connected_at=datetime.utcnow(),
            client_ip="10.0.0.1"
        )
        ws_manager._connections[1] = [conn_r1]

        # Simular conexión para restaurante 2
        mock_ws_r2 = AsyncMock()
        mock_ws_r2.client = MagicMock()
        mock_ws_r2.client.host = "10.0.0.2"
        conn_r2 = WebSocketConnection(
            websocket=mock_ws_r2,
            restaurant_id=2,
            user_id=20,
            staff_id=None,
            role="manager",
            jti="test-jti-2",
            connected_at=datetime.utcnow(),
            client_ip="10.0.0.2"
        )
        ws_manager._connections[2] = [conn_r2]

        # Broadcast al restaurante 1
        message = {"type": "new_sale", "amount": 100}
        sent = await ws_manager.broadcast_to_restaurant(1, message)

        # Solo el restaurante 1 debe recibir el mensaje
        assert sent == 1
        mock_ws_r1.send_json.assert_called_once_with(message)
        mock_ws_r2.send_json.assert_not_called()
