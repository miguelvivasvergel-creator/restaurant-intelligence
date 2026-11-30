"""Columnas de fecha con hora en inventario: DATE -> TIMESTAMP

En Oracle, DATE guarda fecha Y hora; al migrar a Postgres quedaron como DATE
(solo fecha), así que el historial de movimientos, alertas y suscripciones
perdía la hora. Se convierten a TIMESTAMP (sin zona, igual que el resto del
esquema, que guarda UTC naive con datetime.utcnow).

`restaurant_subscription.billing_date` se deja como DATE: es un día de cobro.

Revision ID: b7d3e1f0a2c4
Revises: 963508c2a11e
Create Date: 2026-11-27
"""
from alembic import op
import sqlalchemy as sa


revision = "b7d3e1f0a2c4"
down_revision = "963508c2a11e"
branch_labels = None
depends_on = None


COLUMNAS = [
    ("ingredients", "last_updated", True),
    ("ingredients", "created_at", True),
    ("inventory_alerts", "resolved_at", True),
    ("inventory_alerts", "created_at", True),
    ("ingredient_movements", "created_at", True),
    ("restaurant_subscription", "created_at", True),
]


def upgrade() -> None:
    for tabla, columna, nullable in COLUMNAS:
        op.alter_column(
            tabla,
            columna,
            existing_type=sa.Date(),
            type_=sa.DateTime(),
            existing_nullable=nullable,
            postgresql_using=f"{columna}::timestamp",
        )


def downgrade() -> None:
    for tabla, columna, nullable in COLUMNAS:
        op.alter_column(
            tabla,
            columna,
            existing_type=sa.DateTime(),
            type_=sa.Date(),
            existing_nullable=nullable,
            postgresql_using=f"{columna}::date",
        )
