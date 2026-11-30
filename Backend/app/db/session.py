import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError(
        "[ERROR] La variable de entorno DATABASE_URL no está definida.\n"
        "Crea un archivo .env en la carpeta Backend con el formato:\n"
        "DATABASE_URL=postgresql+psycopg2://usuario:password@host:puerto/nombre_db"
    )

_connect_args = {}
if DATABASE_URL.startswith("postgresql"):
    # Keepalives TCP: Neon y los balanceadores cortan conexiones inactivas;
    # así el socket muerto se detecta en segundos y no a los ~2 h del SO.
    _connect_args = {
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 5,
        "connect_timeout": 10,
    }

engine = create_engine(
    DATABASE_URL,
    # pool_pre_ping verifica si la conexión está viva antes de usarla.
    # Evita errores silenciosos si el servidor de BD se reinicia.
    pool_pre_ping=True,
    # Conexiones máx. = (DB_POOL_SIZE + DB_MAX_OVERFLOW) x workers de Gunicorn.
    # Con 4 workers y 5+5 son 40, dentro del límite de Neon. En producción
    # DATABASE_URL debe apuntar al host "-pooler" de Neon (PgBouncer en modo
    # transacción); SET LOCAL lock_timeout es compatible con ese modo.
    pool_size=int(os.getenv("DB_POOL_SIZE", "5")),
    max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "5")),
    pool_recycle=300,    # Neon suspende el cómputo inactivo; reciclar seguido
    pool_timeout=30,     # espera máx. por una conexión libre antes de error
    connect_args=_connect_args,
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
