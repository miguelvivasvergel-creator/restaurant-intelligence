"""
app/core/secure_logger.py

Sistema de logging estructurado y seguro:
- Formato JSON estructurado para análisis
- Filtros automáticos de datos sensibles (PII, tokens, passwords)
- Log de auditoría separado para eventos de seguridad
- Redacción de campos sensibles en todos los niveles
- Configuración centralizada de todos los loggers del proyecto
"""
import logging
import logging.handlers
import json
import re
import os
import sys
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set

# ──────────────────────────────────────────────────────────────────────────────
# CAMPOS Y PATRONES SENSIBLES
# ──────────────────────────────────────────────────────────────────────────────

# Nombres de campos cuyos valores deben redactarse
_SENSITIVE_FIELD_NAMES: Set[str] = {
    "password", "passwd", "pwd",
    "pin", "pin_hash",
    "token", "access_token", "refresh_token", "id_token",
    "secret", "secret_key", "api_key", "api_secret",
    "authorization", "auth_token", "bearer",
    "cookie", "session", "session_id",
    "credit_card", "card_number", "cvv", "ccv", "cvc",
    "ssn", "social_security", "passport_number",
    "private_key", "private_pem",
    "x_api_key", "x-api-key",
    "database_url", "db_url",
}

# Patrones regex que detectan valores sensibles en strings de log
_SENSITIVE_PATTERNS = [
    # JWT tokens (header.payload.signature)
    (re.compile(r'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}'), '[JWT_REDACTED]'),
    # Bearer tokens en headers
    (re.compile(r'Bearer\s+[A-Za-z0-9._~+/]+=*', re.IGNORECASE), 'Bearer [TOKEN_REDACTED]'),
    # Passwords en URLs de conexión (postgresql://user:pass@host)
    (re.compile(r'(://[^:]+:)[^@]+(@)', re.IGNORECASE), r'\1[PASS_REDACTED]\2'),
    # Tarjetas de crédito (grupos de 4 dígitos)
    (re.compile(r'\b(\d{4})[\s-]?\d{4}[\s-]?\d{4}[\s-]?(\d{4})\b'), r'\1 **** **** \2'),
    # Posibles API keys (strings largos de caracteres aleatorios)
    (re.compile(r'["\']?api[_-]?key["\']?\s*[:=]\s*["\']?([A-Za-z0-9_-]{20,})["\']?', re.IGNORECASE),
     r'api_key=[KEY_REDACTED]'),
]


def _redact_string(value: str) -> str:
    """Aplica todos los patrones de redacción a un string."""
    if not isinstance(value, str):
        return value
    for pattern, replacement in _SENSITIVE_PATTERNS:
        value = pattern.sub(replacement, value)
    return value


def _redact_dict(data: Dict[str, Any], depth: int = 0) -> Dict[str, Any]:
    """Redacta recursivamente todos los campos sensibles de un diccionario."""
    if depth > 5:  # Prevenir recursión infinita
        return data

    result = {}
    for key, value in data.items():
        if key.lower().replace("-", "_") in _SENSITIVE_FIELD_NAMES:
            result[key] = "[REDACTED]"
        elif isinstance(value, dict):
            result[key] = _redact_dict(value, depth + 1)
        elif isinstance(value, str):
            result[key] = _redact_string(value)
        elif isinstance(value, list):
            result[key] = [
                _redact_dict(item, depth + 1) if isinstance(item, dict)
                else _redact_string(item) if isinstance(item, str)
                else item
                for item in value
            ]
        else:
            result[key] = value
    return result


# ──────────────────────────────────────────────────────────────────────────────
# FILTRO DE DATOS SENSIBLES
# ──────────────────────────────────────────────────────────────────────────────

class SensitiveDataFilter(logging.Filter):
    """
    Filtro de logging que redacta automáticamente datos sensibles
    en todos los mensajes de log antes de que sean emitidos.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        # Redactar el mensaje principal
        if isinstance(record.msg, str):
            record.msg = _redact_string(record.msg)
        elif isinstance(record.msg, dict):
            record.msg = _redact_dict(record.msg)

        # Redactar argumentos del mensaje
        if record.args:
            if isinstance(record.args, dict):
                record.args = _redact_dict(record.args)
            elif isinstance(record.args, tuple):
                record.args = tuple(
                    _redact_string(arg) if isinstance(arg, str)
                    else _redact_dict(arg) if isinstance(arg, dict)
                    else arg
                    for arg in record.args
                )

        return True  # Siempre permitir el log (solo redactamos, no filtramos)


# ──────────────────────────────────────────────────────────────────────────────
# FORMATTER JSON ESTRUCTURADO
# ──────────────────────────────────────────────────────────────────────────────

class JSONStructuredFormatter(logging.Formatter):
    """
    Formatea los logs como JSON estructurado con campos estándar:
    {
        "timestamp": "2025-01-01T00:00:00Z",
        "level": "INFO",
        "logger": "app.core.security",
        "message": "...",
        "module": "security",
        "function": "...",
        "line": 42,
        "extra": {...}
    }
    """

    def format(self, record: logging.LogRecord) -> str:
        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }

        # Incluir información de excepción si existe
        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)

        # Incluir campos extra (si el logger los proporciona)
        extra_fields = {}
        standard_fields = {
            "name", "msg", "args", "levelname", "levelno", "pathname",
            "filename", "module", "exc_info", "exc_text", "stack_info",
            "lineno", "funcName", "created", "msecs", "relativeCreated",
            "thread", "threadName", "processName", "process", "message",
            "taskName",
        }
        for key, value in record.__dict__.items():
            if key not in standard_fields and not key.startswith("_"):
                extra_fields[key] = value

        if extra_fields:
            log_entry["extra"] = extra_fields

        return json.dumps(log_entry, ensure_ascii=False, default=str)


# ──────────────────────────────────────────────────────────────────────────────
# CONFIGURACIÓN CENTRALIZADA DE LOGGING
# ──────────────────────────────────────────────────────────────────────────────

def configure_secure_logging(
    log_level: str = "INFO",
    log_to_file: bool = False,
    log_dir: str = "logs",
    app_name: str = "rivelis",
) -> None:
    """
    Configura el sistema de logging de toda la aplicación con:
    1. Filtro automático de datos sensibles en TODOS los loggers
    2. Formato JSON estructurado (configurable)
    3. Handler de consola siempre activo
    4. Handler de archivo rotativo opcional (para producción)
    5. Logger de auditoría de seguridad separado

    Debe llamarse UNA VEZ al inicio de la aplicación (en main.py).
    """
    numeric_level = getattr(logging, log_level.upper(), logging.INFO)

    # ── Handler de consola (siempre activo) ──────────────────────────────────
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(numeric_level)

    # En desarrollo, usar formato legible; en producción, JSON
    env = os.getenv("ENVIRONMENT", "development").lower()
    if env in ("production", "staging"):
        console_handler.setFormatter(JSONStructuredFormatter())
    else:
        console_handler.setFormatter(logging.Formatter(
            fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S"
        ))

    # Filtro de datos sensibles aplicado al handler
    sensitive_filter = SensitiveDataFilter()
    console_handler.addFilter(sensitive_filter)

    # ── Handler de archivo rotativo (producción) ─────────────────────────────
    file_handler: Optional[logging.Handler] = None
    audit_handler: Optional[logging.Handler] = None

    if log_to_file:
        os.makedirs(log_dir, exist_ok=True)

        # Log general rotativo (10MB, 5 backups)
        file_handler = logging.handlers.RotatingFileHandler(
            filename=os.path.join(log_dir, f"{app_name}.log"),
            maxBytes=10 * 1024 * 1024,
            backupCount=5,
            encoding="utf-8",
        )
        file_handler.setLevel(numeric_level)
        file_handler.setFormatter(JSONStructuredFormatter())
        file_handler.addFilter(sensitive_filter)

        # Log de auditoría de seguridad (solo eventos SECURITY_*)
        audit_handler = logging.handlers.RotatingFileHandler(
            filename=os.path.join(log_dir, f"{app_name}_security_audit.log"),
            maxBytes=50 * 1024 * 1024,
            backupCount=10,
            encoding="utf-8",
        )
        audit_handler.setLevel(logging.WARNING)
        audit_handler.setFormatter(JSONStructuredFormatter())
        audit_handler.addFilter(sensitive_filter)

    # ── Configurar root logger ────────────────────────────────────────────────
    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)

    # Limpiar handlers existentes (evitar duplicados si se llama más de una vez)
    root_logger.handlers.clear()
    root_logger.addHandler(console_handler)

    if file_handler:
        root_logger.addHandler(file_handler)

    # ── Logger de auditoría de seguridad ─────────────────────────────────────
    security_logger = logging.getLogger("security.audit")
    security_logger.setLevel(logging.WARNING)
    if audit_handler:
        security_logger.addHandler(audit_handler)
    security_logger.propagate = True  # También va al root logger

    # ── Silenciar loggers muy verbosos de librerías externas ─────────────────
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("passlib").setLevel(logging.ERROR)

    root_logger.info(
        f"Logging configurado | level={log_level} | env={env} | "
        f"file_logging={log_to_file} | sensitive_filter=ACTIVE"
    )


# ──────────────────────────────────────────────────────────────────────────────
# LOGGER DE AUDITORÍA ESPECIALIZADO
# ──────────────────────────────────────────────────────────────────────────────

class SecurityAuditLogger:
    """
    Logger de auditoría de seguridad para eventos críticos.
    Todos los métodos producen logs estructurados sin datos sensibles.
    """

    def __init__(self):
        self._logger = logging.getLogger("security.audit")

    def log_auth_success(self, subject_id: str, subject_type: str, ip: str, method: str) -> None:
        """Audita un login exitoso."""
        self._logger.info(
            f"AUTH_SUCCESS | subject_type={subject_type} subject_id={subject_id} "
            f"ip={ip} method={method}"
        )

    def log_auth_failure(self, identifier: str, ip: str, reason: str) -> None:
        """Audita un intento de login fallido."""
        self._logger.warning(
            f"AUTH_FAILURE | identifier_hash={self._hash_identifier(identifier)} "
            f"ip={ip} reason={reason}"
        )

    def log_tenant_breach_attempt(
        self,
        subject_id: str,
        requested_tenant: int,
        actual_tenant: int,
        action: str,
        ip: str = "unknown"
    ) -> None:
        """Audita un intento de acceso cross-tenant (IDOR)."""
        self._logger.error(
            f"TENANT_BREACH | subject_id={subject_id} "
            f"requested_tenant={requested_tenant} actual_tenant={actual_tenant} "
            f"action={action} ip={ip}"
        )

    def log_token_revoked(self, jti_hash: str, reason: str, subject_id: str) -> None:
        """Audita la revocación de un token."""
        self._logger.warning(
            f"TOKEN_REVOKED | jti_hash={jti_hash[:12]}... "
            f"subject_id={subject_id} reason={reason}"
        )

    def log_replay_attack(self, session_id: str, ip: str) -> None:
        """Audita la detección de un replay attack."""
        self._logger.critical(
            f"REPLAY_ATTACK_DETECTED | session_id={session_id[:8]}... ip={ip}"
        )

    def log_rate_limit_exceeded(self, identifier: str, ip: str, endpoint: str) -> None:
        """Audita un evento de rate limit excedido."""
        self._logger.warning(
            f"RATE_LIMIT_EXCEEDED | identifier_hash={self._hash_identifier(identifier)} "
            f"ip={ip} endpoint={endpoint}"
        )

    def log_ssrf_blocked(self, url_prefix: str, reason: str, context: str) -> None:
        """Audita un bloqueo SSRF."""
        self._logger.error(
            f"SSRF_BLOCKED | url_prefix={url_prefix[:50]} "
            f"reason={reason} context={context}"
        )

    def log_ws_auth_rejected(self, restaurant_id: int, ip: str, reason: str) -> None:
        """Audita un rechazo de conexión WebSocket."""
        self._logger.warning(
            f"WS_AUTH_REJECTED | restaurant_id={restaurant_id} ip={ip} reason={reason}"
        )

    @staticmethod
    def _hash_identifier(identifier: str) -> str:
        """Hash SHA-256 del identificador para logs sin exponer el dato real."""
        import hashlib
        return hashlib.sha256(identifier.encode()).hexdigest()[:16]


# Instancia global del audit logger
audit_log = SecurityAuditLogger()
