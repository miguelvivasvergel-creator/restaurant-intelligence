import os
import logging
import sys
from typing import List
from pydantic import BaseModel, field_validator
from dotenv import load_dotenv

# Configurar logging local
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app.core.config")

# Cargar variables de entorno desde .env SIN pisar las reales: el entorno del
# proceso (Render, docker-compose, CI, TEST_DATABASE_URL) siempre gana sobre
# el archivo. Con override=True, un .env montado redirigía todo a Neon.
load_dotenv(override=False)

class Settings(BaseModel):
    DATABASE_URL: str
    REDIS_URL: str = "redis://localhost:6379/0"
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALLOWED_ORIGINS: List[str]
    JWT_ISSUER: str = "rivelis_auth_server"
    JWT_AUDIENCE: str = "rivelis_restaurant_clients"
    GEMINI_API_KEY: str = ""
    WHATSAPP_VERIFY_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_RESTAURANT_ID: int = 1
    WHATSAPP_APP_SECRET: str = ""
    FERNET_SECRET_KEY: str = ""
    N8N_WEBHOOK_DELIVERY_NOTIFY: str = ""

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_db_url(cls, v: str) -> str:
        if not v:
            raise ValueError("DATABASE_URL es obligatoria en las variables de entorno.")
        return v

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        if not v:
            raise ValueError("La variable de entorno SECRET_KEY es obligatoria y no puede estar vacía.")
        
        # Validar longitud y entropía (mínimo 64 bytes/caracteres)
        if len(v) < 64:
            raise ValueError(
                f"¡SECRET_KEY es demasiado débil! Longitud actual: {len(v)} caracteres. "
                "Para garantizar la seguridad criptográfica (HS256/384/512), "
                "debe contener al menos 64 bytes de entropía (64 caracteres o más)."
            )
        
        # Evitar claves por defecto obvias
        obvious_keys = {
            "rivelis_restaurant_secret_key_2025_muy_segura",
            "secret", "supersecret", "adminadmin", "password123", "secret_key"
        }
        if v.strip().lower() in obvious_keys:
            raise ValueError("SECRET_KEY no puede ser una clave por defecto u obvia de la aplicación.")
            
        return v

    @field_validator("ALGORITHM")
    @classmethod
    def validate_algorithm(cls, v: str) -> str:
        allowed = {"HS256", "HS384", "HS512"}
        if v not in allowed:
            raise ValueError(
                f"¡El algoritmo JWT '{v}' es inválido o inseguro! "
                "Solo se permiten: HS256, HS384 o HS512."
            )
        return v

# Cargar y parsear variables
try:
    origins_str = os.getenv("ALLOWED_ORIGINS", "")
    origins_list = [o.strip() for o in origins_str.split(",") if o.strip()]
    if not origins_list:
        origins_list = [
            "http://localhost:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173"
        ]

    settings = Settings(
        DATABASE_URL=os.getenv("DATABASE_URL", ""),
        REDIS_URL=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
        SECRET_KEY=os.getenv("SECRET_KEY", ""),
        ALGORITHM=os.getenv("ALGORITHM", "HS256"),
        ACCESS_TOKEN_EXPIRE_MINUTES=int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15")),
        REFRESH_TOKEN_EXPIRE_DAYS=int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7")),
        ALLOWED_ORIGINS=origins_list,
        JWT_ISSUER=os.getenv("JWT_ISSUER", "rivelis_auth_server"),
        JWT_AUDIENCE=os.getenv("JWT_AUDIENCE", "rivelis_restaurant_clients"),
        GEMINI_API_KEY=os.getenv("GEMINI_API_KEY", ""),
        WHATSAPP_VERIFY_TOKEN=os.getenv("WHATSAPP_VERIFY_TOKEN", ""),
        WHATSAPP_PHONE_NUMBER_ID=os.getenv("WHATSAPP_PHONE_NUMBER_ID", ""),
        WHATSAPP_ACCESS_TOKEN=os.getenv("WHATSAPP_ACCESS_TOKEN", ""),
        WHATSAPP_RESTAURANT_ID=int(os.getenv("WHATSAPP_RESTAURANT_ID", "1")),
        WHATSAPP_APP_SECRET=os.getenv("WHATSAPP_APP_SECRET", ""),
        FERNET_SECRET_KEY=os.getenv("FERNET_SECRET_KEY", ""),
        N8N_WEBHOOK_DELIVERY_NOTIFY=os.getenv("N8N_WEBHOOK_DELIVERY_NOTIFY", "")
    )
except Exception as e:
    logger.critical(f"FATAL: Error crítico de configuración de seguridad al iniciar: {e}")
    print(f"\n[ERROR CRÍTICO] La aplicación se negó a iniciar debido a políticas de seguridad:\n{e}\n", file=sys.stderr)
    sys.exit(1)
