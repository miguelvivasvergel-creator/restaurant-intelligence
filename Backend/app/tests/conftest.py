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

# Registrar TODOS los modelos en el registry de SQLAlchemy. Los tests que
# instancian un modelo suelto (p. ej. RefreshToken en test_security_suite)
# disparan la configuración de mappers, y las relaciones declaradas por string
# ('Sale', 'Expense', ...) fallan si el módulo de ese modelo nunca se importó.
# El engine es perezoso: importar modelos NO abre conexión a Oracle.
from app.models import (  # noqa: E402,F401
    user_model,
    restaurant_model,
    product_model,
    sale_model,
    customer_model,
    expense_model,
    staff_model,
    ingredient_model,
    refresh_token_model,
    revoked_token_model,
    delivery_service_model,
    audit_model,
)
