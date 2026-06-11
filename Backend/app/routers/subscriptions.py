"""
app/routers/subscriptions.py

Suscripción SaaS del restaurante (planes Esencial / Pro / Multi-sede).

Estado actual: el cambio de plan es MANUAL (lo hace el dueño desde Ajustes).
Cuando se integre la pasarela de pagos (Wompi/MercadoPago), el webhook de pago
será quien mueva plan_status/plan_period_end; este router ya deja el modelo
de datos y el gating listos para eso.
"""
import logging
import os
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import plans
from app.core.feature_gate import get_subscription_state
from app.core.security import require_admin, require_employee, validate_tenant
from app.db.session import get_db
from app.models.restaurant_model import Restaurant
from app.services.audit_service import log_event, ACTION_PLAN_CHANGED

logger = logging.getLogger("app.routers.subscriptions")

router = APIRouter(prefix="/subscription", tags=["Subscription"])


class PlanChangeRequest(BaseModel):
    plan: str = Field(..., min_length=2, max_length=30)


@router.get("/plans")
def list_plans():
    """Catálogo público de planes (para la página de precios)."""
    return plans.public_catalog()


@router.get("/{restaurant_id}")
def get_subscription(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_employee),
    _tenant: int = Depends(validate_tenant),
):
    """Estado de la suscripción del restaurante: plan, vigencia y features.

    Lo consume el frontend (useFeature) para mostrar/ocultar módulos; la
    autoridad real sigue siendo el backend vía assert_feature.
    """
    return get_subscription_state(db, restaurant_id)


@router.post("/{restaurant_id}/change-plan")
def change_plan(
    restaurant_id: int,
    body: PlanChangeRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
    _tenant: int = Depends(validate_tenant),
):
    """Cambia el plan del restaurante (solo el dueño/admin del tenant)."""
    new_plan = body.plan.strip().lower()
    if new_plan not in plans.PLANS or not plans.PLANS[new_plan]["public"]:
        raise HTTPException(status_code=400, detail=f"Plan desconocido: '{body.plan}'")

    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurante no encontrado")

    old_plan = getattr(restaurant, "plan", None) or plans.DEFAULT_PLAN
    if old_plan == new_plan:
        return get_subscription_state(db, restaurant_id)

    restaurant.plan = new_plan
    # Hasta integrar la pasarela, el cambio manual deja la suscripción activa
    # sin fecha de corte (la pasarela pondrá plan_period_end en cada cobro).
    restaurant.plan_status = "active"
    restaurant.plan_period_end = None

    log_event(
        db,
        restaurant_id,
        ACTION_PLAN_CHANGED,
        actor=current_user,
        entity="restaurante",
        entity_id=restaurant_id,
        detail=f"Plan cambiado de '{old_plan}' a '{new_plan}'",
        commit=False,
    )
    db.commit()

    logger.info(f"SUBSCRIPTION: restaurante {restaurant_id} cambió de plan {old_plan} -> {new_plan}")
    return get_subscription_state(db, restaurant_id)


@router.post("/webhook/wompi")
async def wompi_webhook(request: Request, db: Session = Depends(get_db)):
    """Webhook de eventos de Wompi (pagos de suscripción).

    - Inerte sin WOMPI_EVENTS_SECRET configurado (responde 503).
    - Verifica el checksum firmado por Wompi antes de tocar la BD.
    - Solo procesa transacciones APPROVED cuya referencia siga el formato
      rivelis-sub-{restaurant_id}-{plan}; el resto se reconoce con 200 para
      que Wompi no reintente.
    """
    from app.services import billing_service

    events_secret = os.getenv("WOMPI_EVENTS_SECRET", "").strip()
    if not events_secret:
        return JSONResponse(
            status_code=503,
            content={"error": "Integración de pagos no configurada."},
        )

    try:
        event = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Cuerpo del evento inválido")

    if not billing_service.verify_wompi_signature(event, events_secret):
        logger.warning("BILLING: evento de Wompi con firma inválida — rechazado.")
        raise HTTPException(status_code=401, detail="Firma del evento inválida")

    transaction = ((event.get("data") or {}).get("transaction")) or {}
    status_tx = (transaction.get("status") or "").upper()
    reference = transaction.get("reference")

    if status_tx != "APPROVED":
        # DECLINED/VOIDED/ERROR: nada que activar; 200 para cortar reintentos.
        return {"received": True, "applied": False, "reason": f"status {status_tx or 'desconocido'}"}

    parsed = billing_service.parse_subscription_reference(reference)
    if not parsed:
        return {"received": True, "applied": False, "reason": "referencia ajena a suscripciones"}

    restaurant_id, plan_code = parsed
    applied = billing_service.apply_approved_payment(
        db, restaurant_id, plan_code, int(transaction.get("amount_in_cents") or 0)
    )
    return {"received": True, "applied": applied}
