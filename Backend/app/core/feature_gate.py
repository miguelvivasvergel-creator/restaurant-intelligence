"""
app/core/feature_gate.py

Integración HTTP/BD del catálogo de planes (app/core/plans.py).

Uso en routers/servicios:

    from app.core.feature_gate import assert_feature
    from app.core import plans

    assert_feature(db, restaurant_id, plans.FEATURE_AUDIT)

Errores:
- 402 PAYMENT REQUIRED  → suscripción vencida/suspendida (modo solo-lectura).
- 403 + code FEATURE_NOT_IN_PLAN → el plan actual no incluye la feature.

Nota: las cuentas sin plan asignado caen al plan 'fundador' (acceso completo),
por lo que activar este gating NO afecta a ningún restaurante existente.
"""
import logging

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core import plans
from app.models.restaurant_model import Restaurant

logger = logging.getLogger("app.core.feature_gate")


def get_subscription_state(db: Session, restaurant_id: int) -> dict:
    """Lee el restaurante y devuelve el estado de suscripción calculado."""
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurante no encontrado")

    # getattr defensivo: BDs aún no migradas no tienen estas columnas mapeadas.
    return plans.subscription_state(
        plan_code=getattr(restaurant, "plan", None),
        plan_status=getattr(restaurant, "plan_status", None),
        trial_ends_at=getattr(restaurant, "trial_ends_at", None),
        plan_period_end=getattr(restaurant, "plan_period_end", None),
    )


def assert_feature(db: Session, restaurant_id: int, feature: str) -> None:
    """Lanza HTTPException si el restaurante no puede usar la feature."""
    state = get_subscription_state(db, restaurant_id)

    if state["read_only"]:
        logger.warning(
            f"PLAN_GATE: restaurante {restaurant_id} con suscripción inactiva "
            f"(plan={state['plan']}, status={state['status']}) intentó usar '{feature}'."
        )
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                "La suscripción de este restaurante está vencida o suspendida. "
                "El sistema queda en modo solo-lectura hasta regularizar el pago."
            ),
        )

    if feature not in state["features"]:
        logger.info(
            f"PLAN_GATE: restaurante {restaurant_id} (plan={state['plan']}) "
            f"sin acceso a la feature '{feature}'."
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Tu plan actual ({state['plan_name']}) no incluye esta función. "
                f"Actualiza tu plan para activarla."
            ),
        )
