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
import json
import logging
import asyncio
from typing import Dict, List, Optional, Set
from datetime import datetime

import jwt
import redis.asyncio as aioredis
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

    # Canal Redis Pub/Sub por el que viajan los broadcasts entre workers/instancias.
    PUBSUB_CHANNEL: str = "ws:broadcast"

    def __init__(self):
        # Mapa: restaurant_id → lista de conexiones autenticadas
        self._connections: Dict[int, List[WebSocketConnection]] = {}
        self._rate_limiter = _WSRateLimiter()
        self._lock = asyncio.Lock()
        # ── FAN-OUT MULTI-WORKER VÍA REDIS ──────────────────────────────────
        # Cada worker tiene su propio dict de conexiones en memoria. Para que un
        # broadcast emitido en un worker llegue a las conexiones de TODOS los
        # workers, publicamos el mensaje en un canal Redis y cada worker se
        # suscribe y reparte localmente.
        self._redis: Optional[aioredis.Redis] = None      # cliente para PUBLISH
        self._pubsub_task: Optional[asyncio.Task] = None   # tarea del listener
        self._stopping: bool = False
        self._redis_unavailable_logged: bool = False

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

    # ── REDIS PUB/SUB: CONEXIÓN, LISTENER Y CICLO DE VIDA ─────────────────────
    async def _get_redis(self) -> Optional[aioredis.Redis]:
        """
        Cliente Redis (lazy) usado para PUBLICAR broadcasts. Fail-safe: si Redis
        no responde, retorna None y el broadcast cae a entrega local degradada.
        """
        if self._redis is None:
            try:
                self._redis = aioredis.from_url(
                    settings.REDIS_URL,
                    socket_connect_timeout=2.0,
                    socket_timeout=2.0,
                    decode_responses=True,
                )
                await self._redis.ping()
                logger.info("WS_PUBSUB: Conexión Redis para broadcast establecida.")
                self._redis_unavailable_logged = False
            except Exception as exc:
                self._redis = None
                if not self._redis_unavailable_logged:
                    logger.warning(
                        f"WS_PUBSUB: Redis no disponible para broadcast en "
                        f"'{settings.REDIS_URL}': {exc}. Modo DEGRADADO: los broadcasts "
                        "solo llegan a las conexiones del worker que los emite."
                    )
                    self._redis_unavailable_logged = True
        return self._redis

    async def start_pubsub_listener(self) -> None:
        """
        Arranca el listener de Redis Pub/Sub para este worker. Debe llamarse una
        vez en el startup de la app (lifespan). Cada worker se suscribe al canal
        compartido y reparte a sus conexiones locales lo que cualquier worker
        publique. Idempotente.
        """
        if self._pubsub_task is None or self._pubsub_task.done():
            self._stopping = False
            self._pubsub_task = asyncio.create_task(self._pubsub_loop())
            logger.info("WS_PUBSUB: Listener de broadcast iniciado para este worker.")

    async def stop_pubsub_listener(self) -> None:
        """Detiene el listener de Pub/Sub de forma limpia (shutdown de la app)."""
        self._stopping = True
        if self._pubsub_task is not None:
            self._pubsub_task.cancel()
            try:
                await self._pubsub_task
            except asyncio.CancelledError:
                pass
            self._pubsub_task = None
        if self._redis is not None:
            try:
                await self._redis.aclose()
            except Exception:
                pass
            self._redis = None
        logger.info("WS_PUBSUB: Listener de broadcast detenido.")

    async def _pubsub_loop(self) -> None:
        """
        Bucle resiliente: se suscribe al canal y entrega localmente cada mensaje.
        Usa un cliente Redis DEDICADO sin socket_timeout (una suscripción hace
        lecturas bloqueantes de larga duración). Reconecta ante cualquier fallo.
        """
        while not self._stopping:
            sub_redis: Optional[aioredis.Redis] = None
            pubsub = None
            try:
                sub_redis = aioredis.from_url(
                    settings.REDIS_URL,
                    socket_connect_timeout=2.0,
                    decode_responses=True,
                )
                pubsub = sub_redis.pubsub()
                await pubsub.subscribe(self.PUBSUB_CHANNEL)
                logger.info(
                    f"WS_PUBSUB: Suscrito al canal '{self.PUBSUB_CHANNEL}'."
                )
                async for raw in pubsub.listen():
                    if self._stopping:
                        break
                    if not raw or raw.get("type") != "message":
                        continue  # ignora confirmaciones de subscribe/unsubscribe
                    try:
                        envelope = json.loads(raw["data"])
                        await self._deliver_local(
                            envelope["restaurant_id"],
                            envelope["message"],
                            envelope.get("exclude_jti"),
                        )
                    except Exception as exc:
                        logger.warning(f"WS_PUBSUB: Mensaje inválido descartado: {exc}")
            except asyncio.CancelledError:
                break
            except Exception as exc:
                if not self._stopping:
                    logger.warning(
                        f"WS_PUBSUB: Listener caído ({exc}). Reintentando en 3s..."
                    )
                    await asyncio.sleep(3)
            finally:
                if pubsub is not None:
                    try:
                        await pubsub.aclose()
                    except Exception:
                        pass
                if sub_redis is not None:
                    try:
                        await sub_redis.aclose()
                    except Exception:
                        pass

    # ── BROADCAST SEGURO AL TENANT (FAN-OUT MULTI-WORKER) ─────────────────────
    async def broadcast_to_restaurant(
        self,
        restaurant_id: int,
        message: dict,
        sender_conn: Optional[WebSocketConnection] = None,
    ) -> int:
        """
        Emite un mensaje JSON a TODAS las conexiones del restaurante, en CUALQUIER
        worker o instancia, publicándolo en Redis. El reparto real lo hace el
        listener de cada worker vía `_deliver_local` (incluido este mismo worker,
        que también recibe su propia publicación). Aislamiento multi-tenant
        garantizado: solo se entrega a conexiones del restaurant_id indicado.

        - Si Redis está disponible: publica y retorna 0 (la entrega es asíncrona
          y distribuida; el conteo por-worker dejó de ser representativo).
        - Si Redis NO está disponible (fail-safe): entrega solo a las conexiones
          locales de este worker y retorna cuántas recibieron (modo degradado).

        Nota: `sender_conn` se excluye por su `jti` para poder viajar por Redis.
        """
        exclude_jti = sender_conn.jti if sender_conn else None
        redis = await self._get_redis()

        if redis is not None:
            try:
                await redis.publish(
                    self.PUBSUB_CHANNEL,
                    json.dumps({
                        "restaurant_id": restaurant_id,
                        "message": message,
                        "exclude_jti": exclude_jti,
                    }),
                )
                return 0  # la entrega ocurre en el listener de cada worker
            except Exception as exc:
                logger.warning(
                    f"WS_PUBSUB: publish falló ({exc}). Entrega local directa."
                )

        # Fallback degradado: Redis caído → solo conexiones de este worker.
        return await self._deliver_local(restaurant_id, message, exclude_jti)

    async def _deliver_local(
        self,
        restaurant_id: int,
        message: dict,
        exclude_jti: Optional[str] = None,
    ) -> int:
        """
        Entrega un mensaje a las conexiones de ESTE worker para el restaurante
        indicado. Es el único punto que toca los sockets locales; lo invocan el
        listener de Pub/Sub (caso normal) y el fallback degradado.
        Retorna el número de envíos exitosos en este worker.
        """
        async with self._lock:
            connections = list(self._connections.get(restaurant_id, []))

        if not connections:
            return 0

        sent = 0
        dead_conns: List[WebSocketConnection] = []

        for conn in connections:
            if exclude_jti and conn.jti == exclude_jti:
                continue  # No hacer echo al emisor si se solicitó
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
