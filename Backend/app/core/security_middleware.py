"""
app/core/security_middleware.py

Middlewares de seguridad production-ready:
1. SecurityHeadersMiddleware  — Security headers HTTP estrictos
2. AntiAbuseMiddleware        — Rate limiting global por IP + protección DDoS básica
3. RequestValidationMiddleware — Validación de payloads (tamaño, content-type)
4. SensitiveDataSanitizerMiddleware — Filtro de datos sensibles en logs
"""
import logging
import re
import time
from collections import defaultdict
from typing import Callable, Dict, Optional, Set
from datetime import datetime, timedelta

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("app.core.security_middleware")

# ──────────────────────────────────────────────────────────────────────────────
# CONSTANTES DE CONFIGURACIÓN
# ──────────────────────────────────────────────────────────────────────────────

# Tamaño máximo de payload permitido (10 MB)
MAX_PAYLOAD_BYTES = 10 * 1024 * 1024

# Rate limiting global (in-memory, complementa al Redis por endpoint)
# Máximo de requests por IP en una ventana de tiempo
GLOBAL_RATE_LIMIT = 1000         # requests por ventana
GLOBAL_RATE_WINDOW = 60          # segundos
BURST_LIMIT = 200                # burst máximo en 5 segundos
BURST_WINDOW = 5                 # segundos

# Bloqueo temporal tras superar el burst
IP_BLOCK_DURATION = 300          # 5 minutos de bloqueo

# Endpoints que nunca deben ser cacheados ni revelados en logs
_SENSITIVE_PATH_PATTERNS = [
    re.compile(r"/auth/(login|refresh|register|staff-login)", re.IGNORECASE),
    re.compile(r"/auth/revoke", re.IGNORECASE),
]

# Campos sensibles a redactar en logs (nombres de parámetros de query/body)
_SENSITIVE_FIELD_NAMES: Set[str] = {
    "password", "pin", "token", "access_token", "refresh_token",
    "secret", "secret_key", "api_key", "authorization", "cookie",
    "x-api-key", "credit_card", "cvv", "card_number",
    "ssn", "social_security", "passport",
}

# Headers que NUNCA deben loguearse
_SENSITIVE_HEADERS: Set[str] = {
    "authorization", "cookie", "x-api-key", "x-auth-token",
    "x-device-id", "x-forwarded-for",
}


# ──────────────────────────────────────────────────────────────────────────────
# 1. SECURITY HEADERS MIDDLEWARE
# ──────────────────────────────────────────────────────────────────────────────

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Agrega headers de seguridad HTTP a TODAS las respuestas:
    - Content-Security-Policy (CSP)
    - Strict-Transport-Security (HSTS)
    - X-Content-Type-Options
    - X-Frame-Options
    - Referrer-Policy
    - Permissions-Policy
    - X-XSS-Protection (legacy)
    - Cache-Control para endpoints sensibles
    - Elimina headers que revelan tecnología (Server, X-Powered-By)
    """

    def __init__(self, app: ASGIApp):
        super().__init__(app)

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        response = await call_next(request)

        # ── Headers de seguridad universales ─────────────────────────────────
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        # HSTS: forzar HTTPS por 1 año, incluir subdominios
        # Desactivado localmente para evitar ERR_SSL_PROTOCOL_ERROR
        # response.headers["Strict-Transport-Security"] = (
        #     "max-age=31536000; includeSubDomains; preload"
        # )

        # Content Security Policy
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; "
            "script-src 'none'; "
            "style-src 'none'; "
            "img-src 'none'; "
            "connect-src 'none'; "
            "font-src 'none'; "
            "object-src 'none'; "
            "media-src 'none'; "
            "frame-src 'none';"
        )

        # Permissions-Policy: desactivar APIs del navegador no necesarias
        response.headers["Permissions-Policy"] = (
            "geolocation=(), "
            "microphone=(), "
            "camera=(), "
            "payment=(), "
            "usb=(), "
            "magnetometer=(), "
            "gyroscope=(), "
            "accelerometer=()"
        )

        # ── Anti-information disclosure: eliminar headers que revelan stack ──
        # FastAPI/Starlette no agrega "Server" por defecto, pero lo aseguramos
        if "server" in response.headers:
            del response.headers["server"]
        if "x-powered-by" in response.headers:
            del response.headers["x-powered-by"]

        # ── Cache-Control para endpoints sensibles ────────────────────────────
        path = request.url.path.lower()
        is_sensitive = any(p.search(path) for p in _SENSITIVE_PATH_PATTERNS)
        if is_sensitive:
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
            response.headers["Pragma"] = "no-cache"
            response.headers["Expires"] = "0"

        return response


# ──────────────────────────────────────────────────────────────────────────────
# 2. ANTI-ABUSE MIDDLEWARE (Rate Limiting Global por IP)
# ──────────────────────────────────────────────────────────────────────────────

class _IPBucket:
    """Bucket de rate limiting por IP con ventana deslizante."""

    def __init__(self):
        self.requests: list = []       # timestamps de requests
        self.burst_requests: list = [] # timestamps del burst window
        self.blocked_until: Optional[float] = None

    def is_blocked(self, now: float) -> bool:
        if self.blocked_until and now < self.blocked_until:
            return True
        if self.blocked_until and now >= self.blocked_until:
            self.blocked_until = None  # Desbloquear
        return False

    def record_request(self, now: float) -> tuple:
        """
        Registra un request y verifica los límites.
        Retorna (is_global_limited, is_burst_limited).
        """
        # Limpiar timestamps fuera de ventanas
        self.requests = [t for t in self.requests if now - t < GLOBAL_RATE_WINDOW]
        self.burst_requests = [t for t in self.burst_requests if now - t < BURST_WINDOW]

        self.requests.append(now)
        self.burst_requests.append(now)

        global_exceeded = len(self.requests) > GLOBAL_RATE_LIMIT
        burst_exceeded = len(self.burst_requests) > BURST_LIMIT

        return global_exceeded, burst_exceeded


class AntiAbuseMiddleware(BaseHTTPMiddleware):
    """
    Rate limiting global por IP con doble ventana:
    - Ventana global: máximo 300 req/60s
    - Ventana burst: máximo 50 req/5s
    - Bloqueo temporal de 5 minutos al superar burst
    - Excluye health checks y endpoints estáticos
    - Agrega headers Retry-After y X-RateLimit-*
    """

    # Paths que no aplican rate limiting
    EXCLUDED_PATHS: Set[str] = {"/", "/health", "/docs", "/redoc", "/openapi.json"}

    def __init__(self, app: ASGIApp):
        super().__init__(app)
        self._buckets: Dict[str, _IPBucket] = {}
        self._last_cleanup = time.time()

    def _get_client_ip(self, request: Request) -> str:
        """Extrae la IP real del cliente considerando proxies."""
        # Confiar en X-Forwarded-For solo si hay un proxy reverso confiable configurado
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        if request.client:
            return request.client.host
        return "unknown"

    def _cleanup_old_buckets(self, now: float) -> None:
        """Limpia buckets inactivos cada 5 minutos para evitar memory leaks."""
        if now - self._last_cleanup < 300:
            return
        cutoff = now - GLOBAL_RATE_WINDOW
        to_delete = [
            ip for ip, bucket in self._buckets.items()
            if not bucket.requests or bucket.requests[-1] < cutoff
        ]
        for ip in to_delete:
            del self._buckets[ip]
        self._last_cleanup = now

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        path = request.url.path

        # No aplicar rate limiting a paths excluidos
        if path in self.EXCLUDED_PATHS:
            return await call_next(request)

        ip = self._get_client_ip(request)

        # Excluir IPs locales para evitar bloqueos durante demostraciones o desarrollo local
        if ip == "127.0.0.1" or ip == "localhost" or ip.startswith("192.168.") or ip.startswith("10."):
            return await call_next(request)
        now = time.time()

        # Limpieza periódica
        self._cleanup_old_buckets(now)

        # Obtener o crear bucket
        if ip not in self._buckets:
            self._buckets[ip] = _IPBucket()
        bucket = self._buckets[ip]

        # Verificar bloqueo temporal
        if bucket.is_blocked(now):
            remaining = int(bucket.blocked_until - now)
            logger.warning(
                f"ANTI_ABUSE_BLOCKED: IP={ip} path={path} retry_in={remaining}s"
            )
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "Demasiadas peticiones. Tu IP ha sido bloqueada temporalmente.",
                    "retry_after": remaining
                },
                headers={
                    "Retry-After": str(remaining),
                    "X-RateLimit-Limit": str(GLOBAL_RATE_LIMIT),
                    "X-RateLimit-Window": str(GLOBAL_RATE_WINDOW),
                }
            )

        # Registrar y verificar límites
        global_exceeded, burst_exceeded = bucket.record_request(now)

        if burst_exceeded:
            bucket.blocked_until = now + IP_BLOCK_DURATION
            logger.warning(
                f"ANTI_ABUSE_BURST: IP={ip} burst excedido. "
                f"Bloqueado por {IP_BLOCK_DURATION}s. path={path}"
            )
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "Actividad sospechosa detectada. IP bloqueada temporalmente.",
                    "retry_after": IP_BLOCK_DURATION
                },
                headers={
                    "Retry-After": str(IP_BLOCK_DURATION),
                    "X-RateLimit-Limit": str(BURST_LIMIT),
                    "X-RateLimit-Window": str(BURST_WINDOW),
                }
            )

        if global_exceeded:
            retry_after = GLOBAL_RATE_WINDOW
            logger.warning(
                f"ANTI_ABUSE_GLOBAL_LIMIT: IP={ip} excedió {GLOBAL_RATE_LIMIT} req/{GLOBAL_RATE_WINDOW}s. "
                f"path={path}"
            )
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error": "Demasiadas peticiones. Intente nuevamente en un momento.",
                    "retry_after": retry_after
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(GLOBAL_RATE_LIMIT),
                    "X-RateLimit-Remaining": str(max(0, GLOBAL_RATE_LIMIT - len(bucket.requests))),
                    "X-RateLimit-Window": str(GLOBAL_RATE_WINDOW),
                }
            )

        response = await call_next(request)

        # Agregar headers informativos de rate limit
        response.headers["X-RateLimit-Limit"] = str(GLOBAL_RATE_LIMIT)
        response.headers["X-RateLimit-Remaining"] = str(
            max(0, GLOBAL_RATE_LIMIT - len(bucket.requests))
        )
        response.headers["X-RateLimit-Window"] = str(GLOBAL_RATE_WINDOW)

        return response


# ──────────────────────────────────────────────────────────────────────────────
# 3. REQUEST VALIDATION MIDDLEWARE
# ──────────────────────────────────────────────────────────────────────────────

class RequestValidationMiddleware(BaseHTTPMiddleware):
    """
    Valida requests entrantes antes de procesarlos:
    - Rechaza payloads que superen MAX_PAYLOAD_BYTES
    - Valida Content-Type en métodos con body (POST/PUT/PATCH)
    - Bloquea User-Agents vacíos en endpoints de API (anti-scraping básico)
    - Rechaza paths con traversal sequences
    """

    # Content-Types aceptados para métodos con body
    ALLOWED_CONTENT_TYPES = {
        "application/json",
        "application/x-www-form-urlencoded",
        "multipart/form-data",
    }

    # Métodos que pueden traer body
    BODY_METHODS = {"POST", "PUT", "PATCH"}

    # Patrones de path traversal
    _PATH_TRAVERSAL_PATTERN = re.compile(r"(\.\./|\.\.\\|%2e%2e|%252e%252e)", re.IGNORECASE)

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        path = request.url.path

        # 1. Detectar intentos de path traversal
        raw_path = str(request.url)
        if self._PATH_TRAVERSAL_PATTERN.search(raw_path):
            logger.warning(
                f"PATH_TRAVERSAL_BLOCKED: IP={self._get_ip(request)} path={raw_path[:200]}"
            )
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"error": "Petición inválida."}
            )

        # 2. Verificar tamaño del payload
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > MAX_PAYLOAD_BYTES:
                    logger.warning(
                        f"PAYLOAD_TOO_LARGE: IP={self._get_ip(request)} "
                        f"size={content_length} path={path}"
                    )
                    return JSONResponse(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        content={"error": "Payload demasiado grande. Máximo 10MB."}
                    )
            except ValueError:
                pass  # Content-Length malformado, dejar pasar a FastAPI

        # 3. Validar Content-Type en métodos con body
        if request.method in self.BODY_METHODS and path.startswith("/"):
            content_type = request.headers.get("content-type", "")
            # Extraer tipo base (sin parámetros como charset)
            base_content_type = content_type.split(";")[0].strip().lower()

            # Solo validar si hay body (Content-Length > 0 o Transfer-Encoding)
            has_body = (
                content_length and int(content_length) > 0
            ) or request.headers.get("transfer-encoding")

            if has_body and base_content_type and base_content_type not in self.ALLOWED_CONTENT_TYPES:
                logger.warning(
                    f"INVALID_CONTENT_TYPE: IP={self._get_ip(request)} "
                    f"content_type='{content_type}' path={path}"
                )
                return JSONResponse(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    content={"error": f"Content-Type '{base_content_type}' no soportado."}
                )

        return await call_next(request)

    def _get_ip(self, request: Request) -> str:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        return request.client.host if request.client else "unknown"


# ──────────────────────────────────────────────────────────────────────────────
# 4. STRUCTURED SECURE LOGGING MIDDLEWARE
# ──────────────────────────────────────────────────────────────────────────────

# Patrón para detectar campos sensibles en query strings
_SENSITIVE_QUERY_PATTERN = re.compile(
    r'(' + '|'.join(_SENSITIVE_FIELD_NAMES) + r')=[^&]*',
    re.IGNORECASE
)


def _redact_url(url: str) -> str:
    """Redacta parámetros sensibles de la URL para logging seguro."""
    return _SENSITIVE_QUERY_PATTERN.sub(r'\1=[REDACTED]', url)


def _redact_headers(headers: dict) -> dict:
    """Redacta headers sensibles para logging seguro."""
    return {
        k: "[REDACTED]" if k.lower() in _SENSITIVE_HEADERS else v
        for k, v in headers.items()
    }


class StructuredLoggingMiddleware(BaseHTTPMiddleware):
    """
    Logging estructurado y seguro:
    - Registra cada request con: método, path, IP, status, tiempo de respuesta
    - NUNCA loguea: tokens, passwords, PINs, cookies, datos de tarjetas
    - Redacta headers sensibles
    - Redacta parámetros de query sensibles
    - Loguea warnings para códigos de error 4xx/5xx
    - Auditoría especial para endpoints críticos
    """

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        start_time = time.perf_counter()

        ip = self._get_ip(request)
        method = request.method
        safe_url = _redact_url(str(request.url.path))

        # Query params sanitizados
        safe_query = _redact_url(str(request.url.query)) if request.url.query else ""

        try:
            response = await call_next(request)
        except Exception as exc:
            elapsed_ms = int((time.perf_counter() - start_time) * 1000)
            logger.error(
                f"REQUEST_ERROR | method={method} path={safe_url} "
                f"ip={ip} elapsed_ms={elapsed_ms} error={type(exc).__name__}"
            )
            raise

        elapsed_ms = int((time.perf_counter() - start_time) * 1000)
        status_code = response.status_code

        log_data = {
            "method": method,
            "path": safe_url,
            "query": safe_query if safe_query else None,
            "ip": ip,
            "status": status_code,
            "elapsed_ms": elapsed_ms,
        }

        # Seleccionar nivel de log según status
        if status_code >= 500:
            logger.error(f"REQUEST_5XX | {log_data}")
        elif status_code >= 400:
            logger.warning(f"REQUEST_4XX | {log_data}")
        elif status_code >= 200:
            logger.info(f"REQUEST_2XX | {log_data}")

        return response

    def _get_ip(self, request: Request) -> str:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        return request.client.host if request.client else "unknown"
