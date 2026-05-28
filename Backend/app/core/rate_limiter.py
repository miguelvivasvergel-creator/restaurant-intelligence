import time
import logging
from typing import Optional, Tuple
import redis.asyncio as aioredis
from app.core.config import settings
from app.core.exceptions import RateLimitExceededException

logger = logging.getLogger("app.core.rate_limiter")

class RedisRateLimiter:
    def __init__(self):
        self.redis_url = settings.REDIS_URL
        self._redis: Optional[aioredis.Redis] = None
        self._failed_connection_logged = False

    async def get_redis(self) -> Optional[aioredis.Redis]:
        """Obtiene o inicializa el cliente de Redis asíncrono. Fail-safe ante caídas."""
        if self._redis is None:
            try:
                # Inicializar conexión con timeout corto para no penalizar la respuesta del cliente
                self._redis = aioredis.from_url(
                    self.redis_url,
                    socket_connect_timeout=2.0,
                    socket_timeout=2.0,
                    decode_responses=True
                )
                # Test connection
                await self._redis.ping()
                logger.info("Conexión con Redis establecida exitosamente para Rate Limiting.")
                self._failed_connection_logged = False
            except Exception as e:
                self._redis = None
                if not self._failed_connection_logged:
                    logger.critical(
                        f"¡REDIS DOWN! El backend de Redis no está disponible en '{self.redis_url}': {e}. "
                        "El sistema de Rate Limiting entra en modo DEGRADADO SEGURO (Fail-safe)."
                    )
                    self._failed_connection_logged = True
        return self._redis

    async def is_rate_limited(
        self,
        key_identifier: str,
        limit: int = 5,
        window_seconds: int = 60
    ) -> bool:
        """
        Determina si una petición supera el límite de tasa usando una Ventana Deslizante en Redis.
        Si Redis falla, la función retorna False (Fail-safe).
        """
        client = await self.get_redis()
        if client is None:
            return False  # Fail-safe mode active

        key = f"ratelimit:{key_identifier}"
        now = time.time()
        clear_before = now - window_seconds

        try:
            # Usar una transacción en Redis para consistencia y atomicidad
            async with client.pipeline(transaction=True) as pipe:
                # Eliminar marcas de tiempo fuera de la ventana deslizante actual
                pipe.zremrangebyscore(key, 0, clear_before)
                # Añadir la llamada actual
                pipe.zadd(key, {str(now): now})
                # Contar los elementos actuales en la ventana
                pipe.zcard(key)
                # Configurar expiración de la clave para que no acumule basura eterna en Redis
                pipe.expire(key, window_seconds + 10)
                
                _, _, count, _ = await pipe.execute()
                
            if count > limit:
                logger.warning(f"RATE_LIMIT: Clave '{key_identifier}' excedió el límite ({count}/{limit})")
                return True
            return False
        except Exception as e:
            logger.error(f"Error en Rate Limiter de Redis para '{key_identifier}': {e}. Fail-safe activado.")
            return False

    async def check_lockout(self, identifier: str) -> Tuple[bool, int]:
        """
        Verifica si un identificador (e.g. username, PIN, o IP) está en estado de bloqueo temporal.
        Retorna (is_locked, time_remaining).
        """
        client = await self.get_redis()
        if client is None:
            return False, 0

        lock_key = f"lockout:status:{identifier}"
        try:
            ttl = await client.ttl(lock_key)
            if ttl > 0:
                return True, ttl
            return False, 0
        except Exception as e:
            logger.error(f"Error al verificar lockout en Redis para '{identifier}': {e}. Fail-safe activado.")
            return False, 0

    async def increment_failures(
        self,
        identifier: str,
        max_attempts: int = 5,
        lockout_duration_seconds: int = 900
    ) -> Tuple[int, bool]:
        """
        Incrementa el contador de fallos de login para un identificador.
        Si alcanza el máximo de intentos, aplica un bloqueo temporal.
        Retorna (current_failures, locked_now).
        """
        client = await self.get_redis()
        if client is None:
            return 0, False

        fail_key = f"lockout:fails:{identifier}"
        lock_key = f"lockout:status:{identifier}"

        try:
            # Incrementar de forma atómica y setear TTL si es nuevo
            async with client.pipeline(transaction=True) as pipe:
                pipe.incr(fail_key)
                pipe.expire(fail_key, lockout_duration_seconds * 2)
                results = await pipe.execute()
                failures = results[0]

            if failures >= max_attempts:
                # Bloquear de inmediato
                await client.set(lock_key, "locked", ex=lockout_duration_seconds)
                # Limpiar contador
                await client.delete(fail_key)
                logger.warning(
                    f"ACCOUNT_LOCKOUT: '{identifier}' ha sido bloqueado temporalmente por "
                    f"{lockout_duration_seconds // 60} minutos tras {max_attempts} intentos fallidos."
                )
                return failures, True

            return failures, False
        except Exception as e:
            logger.error(f"Error al incrementar fallos en Redis para '{identifier}': {e}. Fail-safe activado.")
            return 0, False

    async def reset_failures(self, identifier: str):
        """Restablece los contadores de fallos y desbloquea el identificador."""
        client = await self.get_redis()
        if client is None:
            return

        fail_key = f"lockout:fails:{identifier}"
        lock_key = f"lockout:status:{identifier}"
        try:
            await client.delete(fail_key, lock_key)
        except Exception as e:
            logger.error(f"Error al reiniciar lockout/fallos en Redis para '{identifier}': {e}.")

# Instancia global del rate limiter para importación directa
limiter = RedisRateLimiter()
