from pydantic import BaseModel, Field
from typing import Optional, Dict, Any

class TokenResponse(BaseModel):
    """Esquema de respuesta de autenticación exitosa (Access + Refresh Token)."""
    access_token: str = Field(..., description="JWT Access Token con validez corta.")
    refresh_token: str = Field(..., description="JWT Refresh Token persistente para rotación.")
    token_type: str = Field("bearer", description="Tipo de token.")
    expires_in: int = Field(900, description="Tiempo de validez en segundos del access token.")
    user: Optional[Dict[str, Any]] = Field(None, description="Datos descriptivos del usuario (si aplica).")
    staff: Optional[Dict[str, Any]] = Field(None, description="Datos descriptivos del staff (si aplica).")

class TokenRefreshRequest(BaseModel):
    """Esquema de solicitud de rotación de Refresh Token (RTR)."""
    refresh_token: Optional[str] = Field(None, description="Opcional. El Refresh Token ahora se lee desde la cookie HttpOnly.")
    is_staff: bool = Field(False, description="Si es True, lee la cookie staff_refresh_token.")

class LogoutResponse(BaseModel):
    """Esquema de confirmación de logout exitoso."""
    message: str = Field("Sesión finalizada y revocada con éxito.", description="Mensaje informativo.")

class RevokeRequest(BaseModel):
    """Esquema de solicitud de revocación manual de sesiones/dispositivos por administradores."""
    user_id: Optional[int] = Field(None, description="ID del usuario cuyas sesiones serán revocadas.")
    staff_id: Optional[int] = Field(None, description="ID del empleado de personal cuyas sesiones serán revocadas.")
    device_id: Optional[str] = Field(None, description="ID de dispositivo específico para revocar de forma selectiva.")
    revoke_all: bool = Field(False, description="Si es True, revoca todas las sesiones activas asociadas a la cuenta.")

class StaffPinLoginRequest(BaseModel):
    """Esquema compatible para login de personal por PIN, con validación de complejidad en Python."""
    restaurant_id: int = Field(..., description="ID del restaurante al que pertenece el personal.")
    pin: str = Field(..., description="PIN numérico de 4 a 10 dígitos.")

    class Config:
        json_schema_extra = {
            "example": {
                "restaurant_id": 1,
                "pin": "1234"
            }
        }
