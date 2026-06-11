import pytest
import hashlib
from datetime import datetime, timedelta
from unittest.mock import MagicMock, AsyncMock, patch
import jwt

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import (
    TokenExpiredException,
    InvalidTokenException,
    ReplayAttackException,
    TenantMismatchException,
    RateLimitExceededException
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    validate_tenant
)
from app.core.rate_limiter import limiter, RedisRateLimiter
from app.services.auth_service import AuthService, get_sha256_hash
from app.models.user_model import User
from app.models.staff_model import Staff
from app.models.refresh_token_model import RefreshToken
from app.models.revoked_token_model import RevokedToken

# ==========================================
# 1. PRUEBAS DE HARDENING JWT Y CONFUSIÓN DE ALGORITMOS
# ==========================================
def test_jwt_tampering_and_algorithm_confusion():
    """Verifica que el sistema rechace firmas falsificadas y ataques de confusión de algoritmos."""
    data = {"user_id": 1, "role": "admin"}
    token = create_access_token(data=data)
    
    # Intento 1: Manipular la firma del token (Tampering)
    parts = token.split(".")
    tampered_signature = "a" * len(parts[2])
    tampered_token = f"{parts[0]}.{parts[1]}.{tampered_signature}"
    
    with pytest.raises(InvalidTokenException):
        decode_token(tampered_token, expected_type="access")

    # Intento 2: Ataque del algoritmo 'none'
    none_header = {"alg": "none", "typ": "JWT"}
    payload = {
        "user_id": 1,
        "jti": "some-uuid",
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "iat": datetime.utcnow(),
        "exp": datetime.utcnow() + timedelta(minutes=15),
        "typ": "access"
    }
    # Codificar con None
    from jwt.exceptions import InvalidTokenError as JWTError
    try:
        none_token = jwt.encode(payload, "", algorithm="none")
        with pytest.raises(InvalidTokenException):
            decode_token(none_token, expected_type="access")
    except JWTError:
        # Algunas librerías bloquean la codificación de 'none' directamente
        pass


# ==========================================
# 2. PRUEBAS DE DETECCIÓN DE REPLAY ATTACK E INVALIDACIÓN FAMILIAR
# ==========================================
@pytest.mark.asyncio
async def test_replay_attack_detection_and_revocation():
    """
    Verifica que al intentar reutilizar un Refresh Token ya usado:
    - Se levante una excepción ReplayAttackException.
    - Se revoquen TODOS los tokens del mismo linaje familiar (session_id).
    """
    mock_db = MagicMock(spec=Session)
    
    # Generar un refresh token real para obtener un JTI y estructura correctos
    data = {"user_id": 1, "session_id": "test-session-uuid"}
    refresh_token = create_refresh_token(data=data)
    
    # Decodificar para extraer claims reales
    payload = decode_token(refresh_token, expected_type="refresh")
    jti_hash = get_sha256_hash(payload["jti"])
    
    # Crear un token simulado en BD que ya fue USADO
    db_token = RefreshToken(
        token_jti_hash=jti_hash,
        refresh_token_hash=get_sha256_hash(refresh_token),
        user_id=1,
        session_id="test-session-uuid",
        used=True,      # YA FUE USADO!
        revoked=False
    )
    
    # Configurar el mock de consulta (el servicio usa .with_for_update().all())
    mock_db.query.return_value.filter.return_value.with_for_update.return_value.all.return_value = [db_token]

    # Ejecutar rotación sobre el token usado
    with pytest.raises(ReplayAttackException):
        await AuthService.rotate_refresh_token(
            refresh_token_str=refresh_token,
            db=mock_db,
            ip_address="127.0.0.1",
            user_agent="Pytest-Client"
        )

    # Verificar que se ordenó revocar a toda la familia en Oracle.
    # Nota: las expresiones SQLAlchemy no soportan '==' booleano, por eso se
    # comparan con .compare() en vez de assert_any_call.
    mock_db.query.assert_any_call(RefreshToken)
    expected_filter = RefreshToken.session_id == "test-session-uuid"
    filter_calls = mock_db.query.return_value.filter.call_args_list
    assert any(
        len(c.args) == 1
        and hasattr(c.args[0], "compare")
        and c.args[0].compare(expected_filter)
        for c in filter_calls
    ), "No se filtró por session_id para revocar la familia de tokens"
    mock_db.query.return_value.filter.return_value.update.assert_called_with({"revoked": True})
    mock_db.commit.assert_called()


# ==========================================
# 3. PRUEBAS DE SEGURIDAD MULTI-TENANT (IDOR PREVENTION)
# ==========================================
def test_multi_tenant_isolation_idor():
    """
    Verifica que la inyección de dependencia 'validate_tenant' detenga
    categóricamente accesos cruzados ilegítimos (IDOR) entre restaurantes.
    """
    mock_db = MagicMock(spec=Session)
    
    # Caso A: Staff del restaurante 1 intenta acceder al restaurante 2
    staff_member = Staff(id=1, restaurant_id=1, name="Mesero A", role="Mesero", active=True)
    
    with pytest.raises(TenantMismatchException):
        validate_tenant(restaurant_id=2, current_user=staff_member, db=mock_db)

    # Caso B: Usuario (no admin) asignado al restaurante 1 intenta acceder al restaurante 2
    regular_user = User(id=2, username="gerente1", role="manager", restaurant_id=1)
    
    with pytest.raises(TenantMismatchException):
        validate_tenant(restaurant_id=2, current_user=regular_user, db=mock_db)

    # Caso C: Dueño (admin) del restaurante 1 intenta acceder al restaurante 2 que NO es suyo
    admin_owner = User(id=3, username="owner1", role="admin", restaurant_id=1)
    
    # Mockear consulta para comprobar propiedad del restaurante solicitado en BD (retorna None)
    mock_db.query.return_value.filter.return_value.first.return_value = None
    
    with pytest.raises(TenantMismatchException):
        validate_tenant(restaurant_id=2, current_user=admin_owner, db=mock_db)


# ==========================================
# 4. PRUEBAS DE FAILOVER DE REDIS (FAIL-SAFE)
# ==========================================
@pytest.mark.asyncio
async def test_redis_failover_failsafe():
    """
    Verifica que si la instancia de Redis no está disponible:
    - El rate limiter entra en modo degradado seguro (fail-safe).
    - Retorna False (no bloquea al usuario) y permite el flujo normal.
    """
    # Crear un rate limiter y forzar que la conexión a Redis devuelva None (caída simulada)
    limiter_instance = RedisRateLimiter()
    limiter_instance._redis = None  # Simula caída o incapacidad de conectar
    
    # Mockear get_redis para retornar None directamente sin lanzar excepciones internas
    with patch.object(limiter_instance, "get_redis", return_value=None):
        # 1. Comprobar rate limit (debe retornar False y no bloquear)
        is_limited = await limiter_instance.is_rate_limited("ip:127.0.0.1")
        assert is_limited is False
        
        # 2. Comprobar lockout (debe retornar False)
        locked, _ = await limiter_instance.check_lockout("user@test.com")
        assert locked is False


# ==========================================
# 5. PRUEBAS DE LOCKOUT (BLOQUEO DE CUENTAS)
# ==========================================
@pytest.mark.asyncio
async def test_account_lockout_flow():
    """
    Valida el flujo completo de bloqueo:
    - Múltiples intentos incrementan fallos.
    - Superar el límite activa el estado de bloqueo en Redis.
    """
    mock_redis = AsyncMock()
    limiter_instance = RedisRateLimiter()
    limiter_instance._redis = mock_redis

    # Mockear pipeline: en redis.asyncio, pipeline() es una llamada SÍNCRONA que
    # devuelve un async context manager; incr/expire encolan en sincrónico y
    # solo execute() es awaitable. El mock debe replicar exactamente esa forma.
    mock_pipe = MagicMock()
    mock_pipe.execute = AsyncMock(return_value=[5, True])  # incr llega a 5 (límite)

    pipeline_cm = MagicMock()
    pipeline_cm.__aenter__ = AsyncMock(return_value=mock_pipe)
    pipeline_cm.__aexit__ = AsyncMock(return_value=False)
    mock_redis.pipeline = MagicMock(return_value=pipeline_cm)

    with patch.object(limiter_instance, "get_redis", return_value=mock_redis):
        failures, locked_now = await limiter_instance.increment_failures("test-user", max_attempts=5)
        assert failures == 5
        assert locked_now is True
        
        # Verificar que se grabó la clave de bloqueo en Redis
        mock_redis.set.assert_called_once()
        assert "lockout:status:test-user" in mock_redis.set.call_args[0][0]


# ==========================================
# 6. PRUEBAS DE BLACKLIST DE TOKENS (LOGOUT REAL)
# ==========================================
def test_token_blacklist_validation():
    """Verifica que el middleware de autenticación rechace Access Tokens revocados."""
    mock_db = MagicMock(spec=Session)
    
    # Generar un access token válido
    data = {"user_id": 5, "username": "cajero1", "role": "cajero", "restaurant_id": 1}
    token = create_access_token(data=data)
    
    payload = decode_token(token, expected_type="access")
    jti_hash = get_sha256_hash(payload["jti"])
    
    # Simular que la base de datos encuentra el JTI en la tabla de revocados (lista negra)
    mock_revoked_entry = RevokedToken(jti_hash=jti_hash, reason="logout")
    mock_db.query.return_value.filter.return_value.first.side_effect = [
        mock_revoked_entry,  # Primera llamada: comprobar blacklist
        None                # Segunda llamada: comprobar usuario (no debería llegar aquí)
    ]
    
    # Intentar obtener el usuario actual (debe levantar HTTP 401 debido a que está en la blacklist)
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(token=token, db=mock_db)
        
    assert exc_info.value.status_code == 401
    assert "finalizada" in exc_info.value.detail or "revocado" in exc_info.value.detail.lower()


# ==========================================
# 7. PRUEBAS DE CONCURRENCIA Y CONTROL DE CARRERAS (RACE CONDITIONS)
# ==========================================
@pytest.mark.asyncio
async def test_concurrent_rotation_safety():
    """
    Prueba que simula la contención por concurrencia en la rotación:
    - Asegura que el locking de Oracle (.with_for_update()) se active en la consulta.
    """
    mock_db = MagicMock(spec=Session)
    
    data = {"user_id": 1, "session_id": "concurrent-uuid"}
    refresh_token = create_refresh_token(data=data)
    payload = decode_token(refresh_token, expected_type="refresh")
    jti_hash = get_sha256_hash(payload["jti"])
    
    db_token = RefreshToken(
        token_jti_hash=jti_hash,
        refresh_token_hash=get_sha256_hash(refresh_token),
        user_id=1,
        session_id="concurrent-uuid",
        used=False,
        revoked=False,
        restaurant_id=1
    )
    
    # Asegurar que se llame con locking de fila bloqueante (.with_for_update).
    # El servicio usa .all() tras el lock, y luego consulta el User para armar
    # el nuevo access token; ambos caminos deben devolver objetos reales para
    # que jwt.encode no reciba MagicMocks.
    query_chain = mock_db.query.return_value.filter.return_value.with_for_update.return_value
    query_chain.all.return_value = [db_token]
    mock_db.query.return_value.filter.return_value.first.return_value = User(
        id=1, username="owner1", role="admin", restaurant_id=1
    )

    # Ejecutar la rotación en el servicio
    response = await AuthService.rotate_refresh_token(
        refresh_token_str=refresh_token,
        db=mock_db,
        ip_address="127.0.0.1",
        user_agent="Concurrent-Client"
    )
    
    # Validar que se invocó with_for_update() para bloquear la fila en Oracle
    mock_db.query.return_value.filter.return_value.with_for_update.assert_called_once()
    assert response["access_token"] is not None
    assert response["refresh_token"] is not None
