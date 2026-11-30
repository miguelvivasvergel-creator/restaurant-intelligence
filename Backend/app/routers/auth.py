import logging
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Header, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.user_schema import UserCreate, UserResponse
from app.schemas.auth_schema import (
    TokenResponse,
    TokenRefreshRequest,
    LogoutResponse,
    RevokeRequest,
    StaffPinLoginRequest
)
from app.services.user_service import register_user
from app.services.auth_service import AuthService
from app.core.security import get_current_user, require_admin
from app.core.exceptions import (
    TokenExpiredException,
    InvalidTokenException,
    ReplayAttackException,
    RateLimitExceededException
)

logger = logging.getLogger("app.routers.auth")

router = APIRouter(prefix="/auth", tags=["Autenticación"])

# Frontend (Vercel) y API (Render) viven en sitios distintos: con SameSite=lax el
# navegador no manda la cookie de refresh en las peticiones del frontend y la
# sesión muere al expirar el access token. En producción va SameSite=None+Secure.
# COOKIE_SAMESITE permite forzarlo (p.ej. "lax" si ambos comparten dominio).
_COOKIE_SAMESITE = os.getenv(
    "COOKIE_SAMESITE",
    "none" if os.getenv("ENVIRONMENT", "development").lower() == "production" else "lax",
).lower()
if _COOKIE_SAMESITE not in ("lax", "strict", "none"):
    _COOKIE_SAMESITE = "lax"

# ==========================================
# REGISTRO DE USUARIO (DUEÑO)
# ==========================================
@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user: UserCreate, db: Session = Depends(get_db)):
    """
    Registra un nuevo usuario principal (dueño) y crea su restaurante asociado de forma transaccional.
    El password se hashea de forma segura antes de la inserción.
    """
    return register_user(user, db)


# ==========================================
# LOGIN USUARIOS (DUEÑO / GERENTE)
# ==========================================
@router.post("/login", response_model=TokenResponse)
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
    response: Response = None,
    x_device_id: Optional[str] = Header(None, alias="X-Device-ID")
):
    """
    Inicio de sesión seguro para usuarios administrativos usando OAuth2 Password Flow.
    Retorna Access Token y Refresh Token con rotación (RTR) y fingerprint de dispositivo.
    """
    ip_address = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Unknown")
    
    # Resolver proxy reverso (e.g. Nginx, Cloudflare) para IP real si existe
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        ip_address = forwarded_for.split(",")[0].strip()

    try:
        result = await AuthService.login_user(
            form_data=form_data,
            db=db,
            ip_address=ip_address,
            user_agent=user_agent,
            device_id=x_device_id
        )
        if response:
            response.set_cookie(
                key="refresh_token",
                value=result["refresh_token"],
                httponly=True,
                secure=True,
                samesite=_COOKIE_SAMESITE,
                max_age=7 * 24 * 60 * 60  # 7 days
            )
        return result
    except RateLimitExceededException as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))


# ==========================================
# LOGIN PERSONAL (STAFF VIA PIN BCRYPT)
# ==========================================
@router.post("/staff-login", response_model=TokenResponse)
async def staff_login(
    request: Request,
    login_data: StaffPinLoginRequest,
    db: Session = Depends(get_db),
    response: Response = None,
    x_device_id: Optional[str] = Header(None, alias="X-Device-ID")
):
    """
    Inicio de sesión seguro para empleados (meseros, cajeros, cocina) usando PIN de 4-10 dígitos.
    El PIN se compara con Bcrypt, implementando bloqueo temporal por IP y restaurant en Redis.
    """
    ip_address = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Unknown")
    
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        ip_address = forwarded_for.split(",")[0].strip()

    # Validar formato del PIN (solo dígitos)
    if not login_data.pin.isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El PIN debe contener únicamente caracteres numéricos."
        )

    try:
        result = await AuthService.login_staff(
            login_data=login_data,
            db=db,
            ip_address=ip_address,
            user_agent=user_agent,
            device_id=x_device_id
        )
        if response:
            response.set_cookie(
                key="staff_refresh_token",
                value=result["refresh_token"],
                httponly=True,
                secure=True,
                samesite=_COOKIE_SAMESITE,
                max_age=7 * 24 * 60 * 60
            )
        return result
    except RateLimitExceededException as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))


# ==========================================
# ROTACIÓN DE TOKENS (REFRESH TOKEN ROTATION)
# ==========================================
@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    request: Request,
    data: TokenRefreshRequest,
    db: Session = Depends(get_db),
    response: Response = None,
    x_device_id: Optional[str] = Header(None, alias="X-Device-ID")
):
    """
    Rotación asíncrona de Refresh Token (RTR) segura ante concurrencia.
    Invalida el Refresh Token anterior y genera un nuevo par de tokens Access/Refresh.
    """
    ip_address = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Unknown")
    
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        ip_address = forwarded_for.split(",")[0].strip()

    cookie_name = "staff_refresh_token" if data.is_staff else "refresh_token"
    token_to_refresh = data.refresh_token or request.cookies.get(cookie_name)
    if not token_to_refresh:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No se encontró un Refresh Token válido en la petición."
        )

    try:
        result = await AuthService.rotate_refresh_token(
            refresh_token_str=token_to_refresh,
            db=db,
            ip_address=ip_address,
            user_agent=user_agent,
            device_id=x_device_id
        )
        if response:
            response.set_cookie(
                key=cookie_name,
                value=result["refresh_token"],
                httponly=True,
                secure=True,
                samesite=_COOKIE_SAMESITE,
                max_age=7 * 24 * 60 * 60
            )
        return result
    except (TokenExpiredException, InvalidTokenException) as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    except ReplayAttackException as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ==========================================
# LOGOUT REAL (BLACKLISTING DE ACCESS TOKEN)
# ==========================================
@router.post("/logout", response_model=LogoutResponse)
async def logout(
    request: Request,
    db: Session = Depends(get_db),
    response: Response = None,
    current_user = Depends(get_current_user)
):
    """
    Invalida de inmediato el Access Token actual metiéndolo en la lista negra
    y revoca el Refresh Token de la sesión de forma transaccional.
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cabecera Authorization Bearer requerida."
        )
        
    access_token = auth_header.split(" ")[1]
    
    success = AuthService.logout_user(access_token, db)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="No se pudo procesar el cierre de sesión de forma segura."
        )
        
    if response:
        for name in ("refresh_token", "staff_refresh_token"):
            response.delete_cookie(name, httponly=True, secure=True, samesite=_COOKIE_SAMESITE)
        
    return {"message": "Sesión finalizada y revocada con éxito."}


# ==========================================
# REVOCACIÓN ADMINISTRATIVA AVANZADA
# ==========================================
@router.post("/revoke", status_code=status.HTTP_200_OK)
def revoke_sessions(
    data: RevokeRequest,
    db: Session = Depends(get_db),
    admin_user = Depends(require_admin)
):
    """
    Endpoint administrativo. Permite revocar todas las sesiones o un dispositivo específico
    de cualquier usuario o miembro de staff. Requiere privilegios de Admin.
    """
    if not data.user_id and not data.staff_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debe proporcionar 'user_id' o 'staff_id' para revocar."
        )

    # Caso 1: Revocación selectiva de dispositivo
    if data.device_id:
        revoked = AuthService.revoke_device_session(
            db=db,
            device_id=data.device_id,
            user_id=data.user_id,
            staff_id=data.staff_id
        )
        if not revoked:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No se encontró ninguna sesión activa para ese dispositivo."
            )
        return {"message": f"Sesión del dispositivo '{data.device_id}' revocada con éxito."}

    # Caso 2: Revocación completa (toda la cuenta)
    else:
        count = AuthService.revoke_all_sessions(
            db=db,
            user_id=data.user_id,
            staff_id=data.staff_id
        )
        return {"message": f"Se han invalidado todas las sesiones activas ({count} en total) de la cuenta."}


# ==========================================
# PERFIL DEL SUJETO ACTUAL (ME)
# ==========================================
@router.get("/me", response_model=UserResponse)
def read_current_user(current_user = Depends(get_current_user)):
    """
    Devuelve los detalles validados del usuario o staff autenticado que realiza la llamada.
    """
    # Para mantener compatibilidad con el esquema UserResponse, convertimos a dict si es necesario
    return current_user