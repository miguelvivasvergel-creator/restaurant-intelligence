import os
import oracledb
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from dotenv import load_dotenv

load_dotenv()

# Habilitar el modo 'thin' de oracledb.
# Modo thin = NO necesitas instalar Oracle Instant Client en tu PC.
# Si en el futuro necesitas características avanzadas de Oracle,
# puedes cambiar a thick mode. Por ahora, thin es suficiente y más simple.
# oracledb.init_oracle_client()  # Comentar esta línea si NO tienes Oracle Instant Client

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError(
        "[ERROR] La variable de entorno DATABASE_URL no está definida.\n"
        "Crea un archivo .env en la carpeta Backend con el formato:\n"
        "DATABASE_URL=oracle+oracledb://usuario:password@host:puerto/?service_name=nombre_servicio"
    )

engine = create_engine(
    DATABASE_URL,
    # pool_pre_ping verifica si la conexión está viva antes de usarla.
    # Esto evita errores silenciosos si el servidor de BD se reinicia.
    pool_pre_ping=True,
    # pool_size y max_overflow controlan cuántas conexiones simultáneas se mantienen.
    pool_size=5,
    max_overflow=10,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    """Generador de sesión de base de datos para inyección de dependencias en FastAPI."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
