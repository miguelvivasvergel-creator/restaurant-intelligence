"""
app/services/billing_service.py

Procesamiento de pagos de suscripción vía Wompi (pasarela colombiana).

Diseño:
- Wompi notifica eventos a POST /subscription/webhook/wompi.
- La autenticidad se verifica con el checksum SHA-256 que Wompi firma con el
  "Events secret" del comercio (env WOMPI_EVENTS_SECRET). Sin ese secreto
  configurado, el webhook responde 503 y este módulo queda inerte.
- La referencia de pago la generamos nosotros al crear el link de pago con el
  formato `rivelis-sub-{restaurant_id}-{plan}`; al llegar APPROVED se activa
  el plan y se extiende plan_period_end 30 días (desde el fin vigente si la
  suscripción está al día, o desde hoy si ya venció).
- El monto pagado se valida contra el precio del plan (anti-manipulación:
  nadie activa Pro pagando $1).

Las funciones de verificación/parsing son PURAS para testearlas sin BD
(test_billing.py), igual que plans.py y pricing_engine.py.
"""
import hashlib
import hmac
import logging
import re
from datetime import datetime, timedelta
from typing import Optional, Tuple

from app.core import plans

logger = logging.getLogger("app.services.billing")

SUBSCRIPTION_PERIOD_DAYS = 30

# rivelis-sub-{restaurant_id}-{plan}[-sufijo opcional para unicidad]
_REFERENCE_RE = re.compile(r"^rivelis-sub-(\d+)-([a-z]+)(?:-[\w-]+)?$")


# ──────────────────────────────────────────────────────────────────────────────
# LÓGICA PURA
# ──────────────────────────────────────────────────────────────────────────────

def _dig(data: dict, dotted_path: str):
    """Resuelve 'transaction.status' dentro del dict data de Wompi."""
    node = data
    for part in dotted_path.split("."):
        if not isinstance(node, dict) or part not in node:
            return None
        node = node[part]
    return node


def verify_wompi_signature(event: dict, events_secret: str) -> bool:
    """Verifica el checksum de un evento de Wompi.

    checksum = SHA256( concat(valores de signature.properties en orden)
                       + timestamp + events_secret )
    """
    if not events_secret:
        return False
    try:
        signature = event.get("signature") or {}
        properties = signature.get("properties") or []
        received = (signature.get("checksum") or "").strip().lower()
        timestamp = event.get("timestamp")
        data = event.get("data") or {}

        if not properties or not received or timestamp is None:
            return False

        concatenated = ""
        for prop in properties:
            value = _dig(data, prop)
            if value is None:
                return False
            concatenated += str(value)

        computed = hashlib.sha256(
            f"{concatenated}{timestamp}{events_secret}".encode("utf-8")
        ).hexdigest()

        return hmac.compare_digest(computed, received)
    except Exception as e:
        logger.warning(f"BILLING: error verificando firma de Wompi: {e}")
        return False


def parse_subscription_reference(reference: Optional[str]) -> Optional[Tuple[int, str]]:
    """Extrae (restaurant_id, plan) de una referencia de pago propia.

    Devuelve None si la referencia no es de suscripción de Rivelis (p. ej.
    futuros pagos de pedidos online usarán otro prefijo).
    """
    if not reference:
        return None
    match = _REFERENCE_RE.match(reference.strip().lower())
    if not match:
        return None
    restaurant_id = int(match.group(1))
    plan_code = match.group(2)
    if plan_code not in plans.PLANS or not plans.PLANS[plan_code]["public"]:
        return None
    return restaurant_id, plan_code


def expected_amount_cents(plan_code: str) -> int:
    """Precio del plan en centavos de COP, como lo reporta Wompi."""
    return int(plans.get_plan(plan_code)["price_cop_month"]) * 100


def compute_new_period_end(
    current_period_end: Optional[datetime],
    now: Optional[datetime] = None,
    days: int = SUBSCRIPTION_PERIOD_DAYS,
) -> datetime:
    """Nuevo fin de periodo tras un pago.

    Si la suscripción sigue vigente, el pago EXTIENDE desde el fin actual
    (pagar antes de tiempo no regala días); si ya venció, arranca desde hoy.
    """
    now = now or datetime.utcnow()
    base = current_period_end if (current_period_end and current_period_end > now) else now
    return base + timedelta(days=days)


# ──────────────────────────────────────────────────────────────────────────────
# INTEGRACIÓN CON BD
# ──────────────────────────────────────────────────────────────────────────────

def apply_approved_payment(db, restaurant_id: int, plan_code: str, amount_in_cents: int) -> bool:
    """Activa/renueva la suscripción tras un pago APROBADO y verificado.

    Devuelve True si se aplicó. Valida monto contra el precio del plan.
    """
    from app.models.restaurant_model import Restaurant
    from app.services.audit_service import log_event

    expected = expected_amount_cents(plan_code)
    if int(amount_in_cents) < expected:
        logger.error(
            f"BILLING: pago insuficiente para plan '{plan_code}' del restaurante "
            f"{restaurant_id}: recibido {amount_in_cents} < esperado {expected}. Ignorado."
        )
        return False

    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        logger.error(f"BILLING: pago para restaurante inexistente {restaurant_id}. Ignorado.")
        return False

    old_plan = getattr(restaurant, "plan", None) or plans.DEFAULT_PLAN
    new_period_end = compute_new_period_end(getattr(restaurant, "plan_period_end", None))

    restaurant.plan = plan_code
    restaurant.plan_status = "active"
    restaurant.plan_period_end = new_period_end
    restaurant.trial_ends_at = None

    log_event(
        db, restaurant_id, "pago_suscripcion",
        entity="restaurante", entity_id=restaurant_id,
        detail=(
            f"Pago Wompi aprobado: plan '{plan_code}' "
            f"(antes '{old_plan}') | ${int(amount_in_cents) / 100:,.0f} COP | "
            f"vigente hasta {new_period_end:%Y-%m-%d}"
        ),
        commit=False,
    )
    db.commit()

    logger.info(
        f"BILLING: suscripción renovada — restaurante {restaurant_id}, plan {plan_code}, "
        f"hasta {new_period_end:%Y-%m-%d}"
    )
    return True
