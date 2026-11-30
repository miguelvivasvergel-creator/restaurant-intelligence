import os
import hashlib
import uuid
import logging
from datetime import datetime, timedelta
from typing import Optional, List
import jwt
from jwt.exceptions import InvalidTokenError as JWTError, ExpiredSignatureError
from passlib.context import CryptContext

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import (
    TokenExpiredException,
    InvalidTokenException,
    TenantMismatchException
)
from app.db.session import get_db
from app.models.user_model import User
from app.models.staff_model import Staff
from app.models.restaurant_model import Restaurant
from app.models.revoked_token_model import RevokedToken

logger = logging.getLogger("app.core.security")

# Criptografía - Password y PIN hashing con Bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Definición del flujo OAuth2
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

# ==========================================
# CREADORES DE HASH Y VERIFICADORES
# ==========================================
def hash_password(password: str) -> str:
    """Genera un hash Bcrypt para contraseñas o PINs."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica una contraseña o PIN contra su hash Bcrypt."""
    return pwd_context.verify(plain_password, hashed_password)


# ==========================================
# GENERADORES DE TOKENS JWT
# ==========================================
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Genera un Access Token JWT de alta seguridad con claims estándar estrictos.
    """
    to_encode = data.copy()
    now = datetime.utcnow()
    
    # Expiración corta obligatoria (por defecto 15 minutos)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    
    # Asegurar un JTI único por token
    token_jti = str(uuid.uuid4())
    
    to_encode.update({
        "jti": token_jti,
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "iat": now,
        "exp": expire,
        "typ": "access"  # Restricción estricta de tipo
    })
    
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Genera un Refresh Token JWT persistente con claims de tracking de sesión y dispositivo.
    """
    to_encode = data.copy()
    now = datetime.utcnow()
    
    # Expiración larga (por defecto 7 días)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
        
    token_jti = str(uuid.uuid4())
    
    to_encode.update({
        "jti": token_jti,
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "iat": now,
        "exp": expire,
        "typ": "refresh"  # Restricción estricta de tipo
    })
    
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


# ==========================================
# DECODIFICACIÓN Y HARDENING DE CLAIMS
# ==========================================
def decode_token(token: str, expected_type: str = "access") -> dict:
    """
    Decodifica y valida un token JWT con políticas de hardening extremo:
    - Previene confusión de algoritmos forzando settings.ALGORITHM.
    - Rechaza el algoritmo 'none' de forma nativa.
    - Valida obligatoriamente iss, aud, exp, iat y el tipo personalizado typ.
    - Maneja clock skew seguro (leeway de 10 segundos).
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
                "leeway": 10  # Tolerancia máxima a desfases de reloj
            }
        )
        
        # Validación de tipo de token
        typ = payload.get("typ")
        if typ != expected_type:
            # El detalle va al log, no al cliente (no revelar los tipos de token).
            logger.warning(f"SECURITY: tipo de token inesperado (esperado={expected_type}, recibido={typ})")
            raise InvalidTokenException("Token inválido.")
            
        return payload
        
    except ExpiredSignatureError:
        logger.warning(f"Intento de acceso con token expirado de tipo {expected_type}")
        raise TokenExpiredException()
    except JWTError as e:
        logger.warning(f"Fallo en decodificación de JWT: {str(e)}")
        raise InvalidTokenException("Firma o formato del token es inválido")


# ==========================================
# INYECCIÓN DE DEPENDENCIAS DE FASTAPI
# ==========================================
def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    """
    Obtiene el usuario o miembro del personal (Staff) autenticado actualmente.
    Realiza validaciones rigurosas contra la base de datos y la blacklist.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales de acceso inválidas o sesión expirada.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        # Decodificación y validación estricta de claims
        payload = decode_token(token, expected_type="access")
        
        token_jti = payload.get("jti")
        user_id = payload.get("user_id")
        staff_id = payload.get("staff_id")
        
        if not token_jti:
            raise credentials_exception
            
        # 1. VALIDACIÓN CONTRA BLACKLIST PERSISTENTE (Oracle)
        # Calculamos el hash SHA-256 del JTI para buscar de forma segura e indexada
        jti_hash = hashlib.sha256(token_jti.encode()).hexdigest()
        is_revoked = db.query(RevokedToken).filter(RevokedToken.jti_hash == jti_hash).first()
        
        if is_revoked:
            logger.warning(f"SECURITY: Intento de uso de token revocado (Blacklisted JTI Hash: {jti_hash})")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sesión finalizada. Por favor inicie sesión nuevamente.",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        if user_id is None and staff_id is None:
            raise credentials_exception

    except TokenExpiredException as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    except InvalidTokenException as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    except JWTError:
        raise credentials_exception

    # 2. VALIDACIÓN DE USUARIO ACTIVO EN BASE DE DATOS (Evitar roles/status huérfanos)
    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            logger.warning(f"SECURITY: Usuario ID {user_id} en JWT no existe en la base de datos.")
            raise credentials_exception
        # M6: rechazar cuentas desactivadas (getattr por compatibilidad si la
        # columna aún no fue migrada en una BD muy antigua).
        if getattr(user, "active", True) is False:
            logger.warning(f"SECURITY: Usuario ID {user_id} está desactivado.")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cuenta de usuario desactivada."
            )
        return user
        
    if staff_id:
        staff = db.query(Staff).filter(Staff.id == staff_id).first()
        if staff is None:
            logger.warning(f"SECURITY: Empleado ID {staff_id} en JWT no existe.")
            raise credentials_exception
        if not staff.active:
            logger.warning(f"SECURITY: Empleado ID {staff_id} está inactivo.")
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cuenta de personal inactiva.")
        return staff

    raise credentials_exception


# ==========================================
# VALIDACIÓN MULTI-TENANT Y PROTECCIÓN IDOR
# ==========================================
def validate_tenant(
    restaurant_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> int:
    """
    Dependency para rutas multi-tenant. Realiza validación cruzada con la base de datos
    para asegurar el aislamiento estricto de los datos entre diferentes restaurantes.
    Previene de forma absoluta ataques IDOR y escaladas de privilegios cruzadas.
    """
    # 1. Si es miembro de Staff, está atado al restaurant_id asignado en su registro
    if isinstance(current_user, Staff):
        if current_user.restaurant_id != restaurant_id:
            logger.error(
                f"TENANT_BREACH: Staff '{current_user.name}' (Restaurant {current_user.restaurant_id}) "
                f"intentó acceder de forma ilegítima al restaurante ID {restaurant_id}."
            )
            raise TenantMismatchException()
            
    # 2. Si es un Usuario Principal (Dueño / Admin / Gerente)
    elif isinstance(current_user, User):
        # El administrador puede gestionar múltiples restaurantes si es el propietario
        if current_user.role == "admin":
            # Verificar si es el dueño directo del restaurante solicitado
            restaurant = db.query(Restaurant).filter(
                Restaurant.id == restaurant_id,
                Restaurant.owner_id == current_user.id
            ).first()
            
            # Si no es dueño y su restaurante predeterminado tampoco coincide, denegar
            if not restaurant and current_user.restaurant_id != restaurant_id:
                logger.error(
                    f"TENANT_BREACH: Admin '{current_user.username}' intentó acceder a restaurante "
                    f"no asociado ({restaurant_id})."
                )
                raise TenantMismatchException()
        else:
            # Los gerentes u otros roles de usuario están limitados a su restaurant_id asignado
            if current_user.restaurant_id != restaurant_id:
                logger.error(
                    f"TENANT_BREACH: Usuario '{current_user.username}' (Restaurant {current_user.restaurant_id}) "
                    f"intentó acceder de forma ilegítima al restaurante ID {restaurant_id}."
                )
                raise TenantMismatchException()
                
    return restaurant_id


# ==========================================
# CONTROL DE PERMISOS Y ROLES COMPATIBLE
# ==========================================
def require_role(roles: List[str]):
    """
    Validador de roles con jerarquía centralizada.

    Usa una ÚNICA fuente de verdad (`tenant_policy.ROLE_HIERARCHY`) para resolver
    qué puede hacer cada rol, incluyendo herencia: un gerente hereda cajero/mesero/
    cocina/domicilio; un administrador lo hereda todo. La normalización español↔inglés
    también vive en `tenant_policy`, evitando mapas duplicados que se desincronizan.

    El sujeto pasa si CUALQUIERA de sus roles efectivos (según la jerarquía) está
    dentro de los roles permitidos por el endpoint.
    """
    # Import local para evitar cualquier ciclo de importación en el arranque.
    from app.core.tenant_policy import normalize_role, ROLE_HIERARCHY

    required_set = set(roles)

    def role_checker(current_user = Depends(get_current_user)):
        raw_role = current_user.role if current_user.role else ""
        normalized_role = normalize_role(raw_role)

        # El administrador general siempre tiene acceso a todas las operaciones.
        if normalized_role == "admin":
            return current_user

        # Roles efectivos del sujeto (él mismo + lo que hereda hacia abajo).
        effective_roles = ROLE_HIERARCHY.get(normalized_role, {normalized_role})

        if effective_roles.isdisjoint(required_set):
            logger.warning(
                f"AUTH_DENIED: Usuario '{getattr(current_user, 'username', getattr(current_user, 'name', ''))}' "
                f"con rol '{normalized_role}' intentó ejecutar acción que requiere: {roles}."
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No tiene permisos suficientes para esta acción. Permiso requerido: {roles}."
            )
        return current_user
    return role_checker


# ==========================================
# HELPERS PREDEFINIDOS PARA DEPENDENCIAS
# ==========================================
def require_admin(user = Depends(require_role(["admin"]))):
    return user


def require_manager(user = Depends(require_role(["admin", "manager"]))):
    return user


def require_employee(user = Depends(require_role(["admin", "manager", "employee", "cashier", "waiter", "kitchen", "delivery"]))):
    return user


def require_cashier(user = Depends(require_role(["admin", "manager", "cashier"]))):
    return user


def require_sales_staff(user = Depends(require_role(["admin", "manager", "cashier", "waiter"]))):
    """
    Personal de atención al cliente / "front of house": admin, gerente, cajero y mesero.
    Excluye explícitamente cocina y domicilio, que NO deben tocar datos de clientes,
    cobros ni creación de ventas. Usar en endpoints con PII o dinero.
    """
    return user