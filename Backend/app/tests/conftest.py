"""
conftest.py — configuración compartida de pytest.

Fija variables de entorno ANTES de importar los módulos de la app, para que los
tests de lógica pura (precios, roles, normalización) se puedan importar sin una
base de datos real. El engine de SQLAlchemy es perezoso: crearlo no conecta.
"""
import os

# Solo como fallback: si ya hay un .env real, no se sobrescribe.
os.environ.setdefault(
    "DATABASE_URL",
    "oracle+oracledb://user:pass@localhost:1521/?service_name=XE",
)
os.environ.setdefault("SECRET_KEY", "0" * 64)  # 64 chars: pasa la validación de config
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:3000")
os.environ.setdefault("ENVIRONMENT", "test")
