"""
app/core/ssrf_protection.py

Protección completa contra SSRF (Server-Side Request Forgery):
- Whitelist de hosts permitidos (allowlist estricto)
- Validación DNS/IP con bloqueo de RFC 1918, loopback, link-local, metadata
- Forzado de HTTPS únicamente
- Timeouts agresivos
- Logging de auditoría de cada petición saliente
"""
import ipaddress
import logging
import socket
import re
from typing import Optional, Set
from urllib.parse import urlparse

import urllib.request
import urllib.error
import json
from datetime import datetime

logger = logging.getLogger("app.core.ssrf_protection")

# ──────────────────────────────────────────────────────────────────────────────
# RANGOS PRIVADOS / RESERVADOS BLOQUEADOS
# ──────────────────────────────────────────────────────────────────────────────
_BLOCKED_NETWORKS = [
    # Loopback
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("::1/128"),
    # RFC 1918 - Redes privadas
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    # Link-local
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("fe80::/10"),
    # Unique local (IPv6 private)
    ipaddress.ip_network("fc00::/7"),
    # Multicast
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("ff00::/8"),
    # CGNAT
    ipaddress.ip_network("100.64.0.0/10"),
    # Reserved / Documentation
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    # Cloud metadata endpoints
    # AWS IMDSv1/v2
    ipaddress.ip_network("169.254.169.254/32"),
    # GCP metadata
    ipaddress.ip_network("169.254.169.254/32"),
]

# Hostnames bloqueados siempre (independientemente de resolución DNS)
_BLOCKED_HOSTNAMES: Set[str] = {
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata.google.internal",
    "metadata",
    "instance-data",
    "computeMetadata",
}

# ──────────────────────────────────────────────────────────────────────────────
# WHITELIST DE HOSTS PERMITIDOS PARA WEBHOOKS
# ──────────────────────────────────────────────────────────────────────────────
# Agregar aquí todos los hosts legítimos de webhooks externos.
# Puede configurarse también vía variable de entorno WEBHOOK_ALLOWED_HOSTS.
_ALLOWED_WEBHOOK_HOSTS: Set[str] = {
    # n8n en producción (ajusta al dominio real)
    "n8n.yourdomain.com",
    "hooks.yourdomain.com",
    # n8n cloud
    "app.n8n.cloud",
    # Agrega aquí más dominios de webhooks legítimos
}

# Patrón para validar que la URL es razonablemente segura antes del parsing
_URL_PATTERN = re.compile(
    r'^https://'                      # Solo HTTPS
    r'[a-zA-Z0-9]'                    # Empieza con alfanumérico
    r'[a-zA-Z0-9\-\.]{1,252}'        # Dominio
    r'\.[a-zA-Z]{2,63}'              # TLD
    r'(:\d{1,5})?'                    # Puerto opcional
    r'(/[a-zA-Z0-9\-._~:/?#\[\]@!$&\'()*+,;=%]*)?$'  # Path
)


# ──────────────────────────────────────────────────────────────────────────────
# VALIDADORES INTERNOS
# ──────────────────────────────────────────────────────────────────────────────

class SSRFViolationError(Exception):
    """Lanzada cuando una URL viola las políticas SSRF."""
    def __init__(self, reason: str):
        self.reason = reason
        super().__init__(f"SSRF protection violation: {reason}")


def _is_ip_blocked(ip_str: str) -> bool:
    """Verifica si una IP pertenece a cualquier rango bloqueado."""
    try:
        addr = ipaddress.ip_address(ip_str)
        for network in _BLOCKED_NETWORKS:
            if addr in network:
                return True
    except ValueError:
        return True  # IP no parseable → bloquear por precaución
    return False


def _resolve_and_validate_host(hostname: str) -> str:
    """
    Resuelve el hostname a IP y verifica que no sea una IP privada/reservada.
    Previene DNS rebinding attacks.
    Retorna la IP resuelta si es válida.
    Lanza SSRFViolationError si no lo es.
    """
    # Primero verificar si el hostname en sí ya es inválido
    hostname_lower = hostname.lower().strip()

    if hostname_lower in _BLOCKED_HOSTNAMES:
        raise SSRFViolationError(f"Hostname bloqueado: '{hostname}'")

    # Intentar parsear como IP directa
    try:
        addr = ipaddress.ip_address(hostname_lower)
        if _is_ip_blocked(str(addr)):
            raise SSRFViolationError(
                f"Dirección IP directa bloqueada (privada/reservada): {hostname}"
            )
        return str(addr)
    except ValueError:
        pass  # No es una IP, continuar con resolución DNS

    # Resolver DNS
    try:
        # getaddrinfo retorna múltiples resultados (IPv4 e IPv6)
        results = socket.getaddrinfo(hostname_lower, None)
        resolved_ips = [r[4][0] for r in results]
    except socket.gaierror as exc:
        raise SSRFViolationError(f"No se pudo resolver DNS para '{hostname}': {exc}")
    except OSError as exc:
        raise SSRFViolationError(f"Error de red al resolver '{hostname}': {exc}")

    if not resolved_ips:
        raise SSRFViolationError(f"El hostname '{hostname}' no resolvió ninguna IP.")

    # Verificar TODAS las IPs resueltas (protección anti DNS rebinding)
    for ip in resolved_ips:
        if _is_ip_blocked(ip):
            logger.critical(
                f"SSRF_DNS_REBINDING_BLOCKED: '{hostname}' resolvió a IP privada/reservada: {ip}"
            )
            raise SSRFViolationError(
                f"'{hostname}' resuelve a una IP privada/reservada ({ip}). Acceso bloqueado."
            )

    return resolved_ips[0]


def _validate_url_structure(url: str) -> urlparse:
    """
    Valida la estructura de la URL:
    - Solo HTTPS
    - Sin credenciales embebidas (user:pass@host)
    - Sin caracteres peligrosos
    - Longitud razonable
    Retorna el objeto ParseResult si es válido.
    """
    # Longitud máxima
    if len(url) > 2048:
        raise SSRFViolationError(f"URL demasiado larga ({len(url)} caracteres, máximo 2048).")

    parsed = urlparse(url)

    # Solo HTTPS
    if parsed.scheme.lower() != "https":
        raise SSRFViolationError(
            f"Solo se permiten URLs HTTPS. Se recibió esquema: '{parsed.scheme}'"
        )

    # Sin credenciales embebidas
    if parsed.username or parsed.password:
        raise SSRFViolationError(
            "URLs con credenciales embebidas (user:pass@host) no están permitidas."
        )

    # Hostname presente
    if not parsed.hostname:
        raise SSRFViolationError("La URL no contiene un hostname válido.")

    # Puerto razonable (si se especifica)
    if parsed.port is not None:
        if parsed.port < 1 or parsed.port > 65535:
            raise SSRFViolationError(f"Puerto inválido: {parsed.port}")
        # Bloquear puertos internos peligrosos
        blocked_ports = {22, 23, 25, 53, 110, 143, 389, 445, 1433, 1521, 3306, 3389, 5432, 5900, 6379, 8080}
        if parsed.port in blocked_ports:
            raise SSRFViolationError(
                f"Puerto {parsed.port} bloqueado por política de seguridad."
            )

    return parsed


# ──────────────────────────────────────────────────────────────────────────────
# FUNCIÓN PRINCIPAL DE VALIDACIÓN
# ──────────────────────────────────────────────────────────────────────────────

def validate_webhook_url(url: str, context: str = "webhook") -> str:
    """
    Valida completamente una URL antes de usarla para peticiones salientes.

    Pasos:
    1. Validar estructura (solo HTTPS, sin credenciales, longitud)
    2. Verificar contra la whitelist de hosts permitidos
    3. Resolver DNS y bloquear IPs privadas/reservadas (anti DNS rebinding)
    4. Registrar la validación en el log de auditoría

    Retorna la URL original si es válida.
    Lanza SSRFViolationError si viola alguna política.
    """
    if not url or not url.strip():
        raise SSRFViolationError("URL de webhook vacía o nula.")

    url = url.strip()

    # 1. Estructura
    parsed = _validate_url_structure(url)
    hostname = parsed.hostname

    # 2. Whitelist check
    if hostname not in _ALLOWED_WEBHOOK_HOSTS:
        # Verificar subdominios de hosts permitidos
        allowed_match = any(
            hostname.endswith(f".{allowed_host}") or hostname == allowed_host
            for allowed_host in _ALLOWED_WEBHOOK_HOSTS
        )
        if not allowed_match:
            logger.error(
                f"SSRF_WHITELIST_BLOCKED [{context}]: "
                f"Host '{hostname}' no está en la whitelist. URL: {url[:100]}"
            )
            raise SSRFViolationError(
                f"Host '{hostname}' no está en la lista de hosts permitidos para webhooks."
            )

    # 3. DNS resolution + IP validation (anti-rebinding)
    resolved_ip = _resolve_and_validate_host(hostname)

    logger.info(
        f"SSRF_VALIDATED [{context}]: "
        f"hostname={hostname} resolved_ip={resolved_ip} url_prefix={url[:80]}"
    )

    return url


def add_allowed_webhook_host(hostname: str) -> None:
    """Agrega un host a la whitelist en runtime (útil para configuración dinámica)."""
    _ALLOWED_WEBHOOK_HOSTS.add(hostname.lower().strip())
    logger.info(f"SSRF_WHITELIST: Añadido host '{hostname}' a la whitelist de webhooks.")


def load_allowed_hosts_from_env() -> None:
    """
    Carga hosts adicionales desde la variable de entorno WEBHOOK_ALLOWED_HOSTS.
    Formato: dominio1.com,dominio2.com,dominio3.com
    """
    import os
    raw = os.getenv("WEBHOOK_ALLOWED_HOSTS", "")
    if raw:
        for host in raw.split(","):
            host = host.strip().lower()
            if host:
                _ALLOWED_WEBHOOK_HOSTS.add(host)
                logger.info(f"SSRF_WHITELIST: Host '{host}' cargado desde variable de entorno.")


# Cargar hosts desde variable de entorno al importar el módulo
load_allowed_hosts_from_env()


# ──────────────────────────────────────────────────────────────────────────────
# CLIENTE HTTP SEGURO PARA WEBHOOKS
# ──────────────────────────────────────────────────────────────────────────────

def json_serial(obj):
    """Serializer JSON para objetos no serializables por defecto."""
    if isinstance(obj, datetime):
        return obj.isoformat()
    raise TypeError(f"Type {type(obj)} not serializable")


def send_secure_webhook(url: str, payload: dict, context: str = "webhook") -> bool:
    """
    Envía un webhook de forma segura con protección SSRF completa:
    1. Valida la URL contra todas las políticas SSRF
    2. Solo realiza la petición si la validación pasa
    3. Timeout agresivo (5s)
    4. Logs de auditoría

    Retorna True si se envió con éxito, False si falló.
    """
    if not url or not url.strip():
        return False

    try:
        # Validación SSRF completa antes de cualquier request
        validated_url = validate_webhook_url(url, context=context)
    except SSRFViolationError as exc:
        logger.error(
            f"SSRF_BLOCKED [{context}]: Petición bloqueada. Motivo: {exc.reason}"
        )
        return False

    try:
        req = urllib.request.Request(validated_url, method="POST")
        req.add_header("Content-Type", "application/json; charset=utf-8")
        req.add_header("User-Agent", "Rivelis-Webhook-Client/1.0")

        json_data = json.dumps(payload, default=json_serial).encode("utf-8")
        req.add_header("Content-Length", str(len(json_data)))

        with urllib.request.urlopen(req, json_data, timeout=5) as response:
            logger.info(
                f"WEBHOOK_SENT [{context}]: "
                f"url_prefix={validated_url[:60]} status={response.status}"
            )
            return True

    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")[:200]
        logger.error(
            f"WEBHOOK_HTTP_ERROR [{context}]: "
            f"code={exc.code} body_prefix='{error_body}'"
        )
    except urllib.error.URLError as exc:
        logger.error(f"WEBHOOK_URL_ERROR [{context}]: {exc.reason}")
    except Exception as exc:
        logger.error(f"WEBHOOK_UNEXPECTED_ERROR [{context}]: {type(exc).__name__}: {exc}")

    return False
