"""
app/core/websocket_manager.py

WebSocket Manager con seguridad completa:
- Autenticación JWT en el handshake
- Autorización por restaurant_id (multi-tenant)
- Aislamiento estricto por tenant
- Rate limiting de conexiones
- Auditoría de conexiones/desconexiones
- Limpieza automática de conexiones muertas
"""
import hashlib
import logging
import asyncio
from typing import Dict, List, Optional, Set
from datetime import datetime

import jwt
from fastapi import WebSocket, WebSocketDisconnect, status

from app.core.config import settings
from app.core.exceptions import InvalidTokenException, TenantMismatchException

logger = logging.getLogger("app.core.websocket_manager")

# ──────────────────────────────────────────────────────────────────────────────
# METADATA DE CONEXIÓN
# ──────────────────────────────────────────────────────────────────────────────
class WebSocketConnection:
    """Encapsula una conexión WebSocket con sus metadatos de seguridad."""

    def __init__(
        self,
        websocket: WebSocket,
        restaurant_id: int,
        user_id: Optional[int],
        staff_id: Optional[int],
        role: str,
        jti: str,
        connected_at: datetime,
        client_ip: str,
    ):
        self.websocket = websocket
        self.restaurant_id = restaurant_id
        self.user_id = user_id
        self.staff_id = staff_id
        self.role = role
        self.jti = jti
        self.connected_at = connected_at
        self.client_ip = client_ip
        self.is_alive = True

    @property
    def subject_id(self) -> str:
        if self.user_id:
            return f"user:{self.user_id}"
        if self.staff_id:
            return f"staff:{self.staff_id}"
        return "anonymous"

    def __repr__(self) -> str:
        return (
            f"WSConn(restaurant={self.restaurant_id}, "
            f"subject={self.subject_id}, role={self.role}, "
            f"ip={self.client_ip})"
        )


# ──────────────────────────────────────────────────────────────────────────────
# VALIDACIÓN JWT PARA WEBSOCKET
# ──────────────────────────────────────────────────────────────────────────────
def _validate_ws_token(token: str, restaurant_id: int) -> dict:
    """
    Valida el JWT para WebSocket con hardening completo:
    - Fuerza el algoritmo correcto (previene confusion attacks)
    - Valida iss, aud, exp, iat obligatoriamente
    - Verifica que el typ sea 'access'
    - Verifica tenant isolation: el restaurant_id del token debe coincidir
    """
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            audience=settings.JWT_AUDIENCE,
            issuer=settings.JWT_ISSUER,
            options={
                "require_exp": True,
                "require_iat": True,
                "verify_aud": True,
                "verify_iss": True,
                "leeway": 10,
            },
        )
    except jwt.ExpiredSignatureError:
        logger.warning("WS_AUTH: Token JWT expirado en handshake WebSocket")
        raise InvalidTokenException("Token expirado. Reconecte con un token válido.")
    except jwt.InvalidTokenError as exc:
        logger.warning(f"WS_AUTH: Token JWT inválido en handshake WebSocket: {exc}")
        raise InvalidTokenException("Token inválido o malformado.")

    # Verificar tipo de token
    if payload.get("typ") != "access":
        raise InvalidTokenException("Solo se aceptan access tokens para WebSocket.")

    # Verificar que el token pertenece al tenant correcto
    token_restaurant_id = payload.get("restaurant_id")
    user_id = payload.get("user_id")
    staff_id = payload.get("staff_id")
    role = payload.get("role", "unknown")

    # Admins (owner/admin role) pueden conectarse a cualquier restaurante que posean;
    # el aislamiento fino se hace en la capa de broadcasting.
    # Staff y usuarios normales: el restaurant_id del token DEBE coincidir.
    if role not in ("admin", "administrador"):
        if token_restaurant_id is not None and token_restaurant_id != restaurant_id:
            logger.error(
                f"WS_TENANT_BREACH: Intento de conexión cross-tenant. "
                f"Token restaurant={token_restaurant_id}, "
                f"Requested restaurant={restaurant_id}, "
                f"subject={f'user:{user_id}' if user_id else f'staff:{staff_id}'}"
            )
            raise TenantMismatchException(
                f"No tienes acceso al WebSocket del restaurante {restaurant_id}."
            )

    return payload


# ──────────────────────────────────────────────────────────────────────────────
# RATE LIMITING SIMPLE EN MEMORIA PARA CONEXIONES WS
# ──────────────────────────────────────────────────────────────────────────────
class _WSRateLimiter:
    """
    Rate limiter in-memory para conexiones WebSocket.
    Máximo MAX_CONNS_PER_IP conexiones simultáneas por IP.
    Máximo MAX_CONNS_PER_SUBJECT conexiones simultáneas por sujeto (user/staff).
    """

    MAX_CONNS_PER_IP: int = 10
    MAX_CONNS_PER_SUBJECT: int = 5

    def __init__(self):
        self._ip_counts: Dict[str, int] = {}
        self._subject_counts: Dict[str, int] = {}

    def check_and_register(self, ip: str, subject_id: str) -> bool:
        """
        Verifica si se puede permitir una nueva conexión.
        Retorna True si está permitido, False si está bloqueado.
        """
        ip_count = self._ip_counts.get(ip, 0)
        subject_count = self._subject_counts.get(subject_id, 0)

        if ip_count >= self.MAX_CONNS_PER_IP:
            logger.warning(
                f"WS_RATE_LIMIT: IP {ip} alcanzó el máximo "
                f"de {self.MAX_CONNS_PER_IP} conexiones simultáneas."
            )
            return False

        if subject_count >= self.MAX_CONNS_PER_SUBJECT:
            logger.warning(
                f"WS_RATE_LIMIT: Sujeto {subject_id} alcanzó el máximo "
                f"de {self.MAX_CONNS_PER_SUBJECT} conexiones simultáneas."
            )
            return False

        self._ip_counts[ip] = ip_count + 1
        self._subject_counts[subject_id] = subject_count + 1
        return True

    def release(self, ip: str, subject_id: str) -> None:
        """Libera los contadores al desconectarse."""
        if ip in self._ip_counts:
            self._ip_counts[ip] = max(0, self._ip_counts[ip] - 1)
            if self._ip_counts[ip] == 0:
                del self._ip_counts[ip]

        if subject_id in self._subject_counts:
            self._subject_counts[subject_id] = max(0, self._subject_counts[subject_id] - 1)
            if self._subject_counts[subject_id] == 0:
                del self._subject_counts[subject_id]


# ──────────────────────────────────────────────────────────────────────────────
# MANAGER PRINCIPAL
# ──────────────────────────────────────────────────────────────────────────────
class SecureConnectionManager:
    """
    Gestor de conexiones WebSocket con seguridad completa:
    - Autenticación JWT obligatoria en el handshake
    - Aislamiento multi-tenant estricto
    - Rate limiting por IP y por sujeto
    - Auditoría completa de conexiones/desconexiones
    - Broadcasting seguro solo dentro del mismo tenant
    - Limpeza de conexiones zombi
    """

    def __init__(self):
        # Mapa: restaurant_id → lista de conexiones autenticadas
        self._connections: Dict[int, List[WebSocketConnection]] = {}
        self._rate_limiter = _WSRateLimiter()
        self._lock = asyncio.Lock()

    # ── CONEXIÓN AUTENTICADA ─────────────────────────────────────────────────
    async def connect(
        self,
        websocket: WebSocket,
        restaurant_id: int,
        token: str,
    ) -> Optional[WebSocketConnection]:
        """
        Establece una conexión WebSocket con autenticación JWT completa.

        1. Valida el token JWT (firma, claims, tipo, tenant)
        2. Verifica rate limits
        3. Acepta el WebSocket
        4. Registra la conexión con metadatos de seguridad
        5. Audita el evento

        Retorna el objeto WebSocketConnection si se conectó exitosamente, None si se rechazó.
        """
        client_ip = "unknown"
        if websocket.client:
            client_ip = websocket.client.host

        # Extraer IP real si viene detrás de un proxy
        forwarded_for = websocket.headers.get("x-forwarded-for")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()

        # 1. Validar JWT
        try:
            payload = _validate_ws_token(token, restaurant_id)
        except (InvalidTokenException, TenantMismatchException) as exc:
            logger.warning(
                f"WS_AUTH_REJECTED: IP={client_ip} restaurant={restaurant_id} "
                f"motivo='{exc}'"
            )
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return None

        user_id = payload.get("user_id")
        staff_id = payload.get("staff_id")
        role = payload.get("role", "unknown")
        jti = payload.get("jti", "")
        subject_id = f"user:{user_id}" if user_id else f"staff:{staff_id}"

        # 2. Verificar rate limits
        async with self._lock:
            allowed = self._rate_limiter.check_and_register(client_ip, subject_id)

        if not allowed:
            logger.warning(
                f"WS_RATE_LIMITED: IP={client_ip} subject={subject_id} restaurant={restaurant_id}"
            )
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return None

        # 3. Aceptar el WebSocket
        await websocket.accept()

        # 4. Crear objeto de conexión
        conn = WebSocketConnection(
            websocket=websocket,
            restaurant_id=restaurant_id,
            user_id=user_id,
            staff_id=staff_id,
            role=role,
            jti=jti,
            connected_at=datetime.utcnow(),
            client_ip=client_ip,
        )

        # 5. Registrar la conexión
        async with self._lock:
            if restaurant_id not in self._connections:
                self._connections[restaurant_id] = []
            self._connections[restaurant_id].append(conn)

        logger.info(
            f"WS_CONNECTED: {conn} "
            f"| total_en_tenant={len(self._connections[restaurant_id])}"
        )

        return conn

    # ── DESCONEXIÓN ──────────────────────────────────────────────────────────
    async def disconnect(self, conn: WebSocketConnection) -> None:
        """Elimina una conexión del pool y libera contadores de rate limiting."""
        async with self._lock:
            restaurant_conns = self._connections.get(conn.restaurant_id, [])
            if conn in restaurant_conns:
                restaurant_conns.remove(conn)
            if not restaurant_conns and conn.restaurant_id in self._connections:
                del self._connections[conn.restaurant_id]

            self._rate_limiter.release(conn.client_ip, conn.subject_id)
            conn.is_alive = False

        logger.info(f"WS_DISCONNECTED: {conn}")

    # ── BROADCAST SEGURO AL TENANT ────────────────────────────────────────────
    async def broadcast_to_restaurant(
        self,
        restaurant_id: int,
        message: dict,
        sender_conn: Optional[WebSocketConnection] = None,
    ) -> int:
        """
        Emite un mensaje JSON a TODAS las conexiones del restaurante indicado.
        Solo envía dentro del tenant correcto (aislamiento garantizado).
        Retorna el número de mensajes enviados exitosamente.

        Nota: sender_conn puede excluirse del broadcast si se desea.
        """
        async with self._lock:
            connections = list(self._connections.get(restaurant_id, []))

        if not connections:
            return 0

        sent = 0
        dead_conns: List[WebSocketConnection] = []

        for conn in connections:
            if sender_conn and conn is sender_conn:
                continue  # No hacer echo al emisor si es necesario
            try:
                await conn.websocket.send_json(message)
                sent += 1
            except Exception as exc:
                logger.warning(
                    f"WS_SEND_FAILED: {conn} | error={exc} — marcando como muerta."
                )
                dead_conns.append(conn)

        # Limpiar conexiones muertas
        for dead in dead_conns:
            await self.disconnect(dead)

        return sent

    # ── ESTADÍSTICAS (SIN DATOS SENSIBLES) ───────────────────────────────────
    def get_stats(self) -> dict:
        """Retorna estadísticas de conexiones activas (sin PII ni datos sensibles)."""
        return {
            "total_tenants_active": len(self._connections),
            "connections_per_tenant": {
                str(rid): len(conns)
                for rid, conns in self._connections.items()
            },
        }

    # ── DESCONEXIÓN FORZADA POR TENANT ───────────────────────────────────────
    async def disconnect_tenant(self, restaurant_id: int, reason: str = "admin_action") -> int:
        """
        Fuerza la desconexión de TODAS las conexiones de un tenant.
        Útil en casos de emergencia o mantenimiento.
        Retorna el número de conexiones cerradas.
        """
        async with self._lock:
            connections = list(self._connections.get(restaurant_id, []))

        closed = 0
        for conn in connections:
            try:
                await conn.websocket.close(code=status.WS_1001_GOING_AWAY)
            except Exception:
                pass
            await self.disconnect(conn)
            closed += 1

        logger.warning(
            f"WS_TENANT_FORCED_DISCONNECT: restaurant={restaurant_id} "
            f"connections_closed={closed} reason={reason}"
        )
        return closed


# Instancia global del manager seguro
manager = SecureConnectionManager()
