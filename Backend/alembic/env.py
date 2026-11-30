from logging.config import fileConfig

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

# Import our config and Base
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.core.config import settings
from app.db.session import Base

# Import all models here so Alembic can discover them
import app.models.user_model
import app.models.restaurant_model
import app.models.staff_model
import app.models.product_model
import app.models.sale_model
import app.models.expense_model
import app.models.refresh_token_model
import app.models.revoked_token_model
import app.models.customer_model
import app.models.delivery_service_model
import app.models.ingredient_model
import app.models.audit_model

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# add your model's MetaData object here
# for 'autogenerate' support
target_metadata = Base.metadata

def get_url():
    # DATABASE_URL_DIRECT: conexión directa a Neon (host sin "-pooler").
    # Las migraciones usan DDL y advisory locks que no van bien a través de
    # PgBouncer en modo transacción. Si no está definida, se usa DATABASE_URL.
    return os.getenv("DATABASE_URL_DIRECT") or settings.DATABASE_URL

def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    configuration = config.get_section(config.config_ini_section)
    configuration["sqlalchemy.url"] = get_url()
    
    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
