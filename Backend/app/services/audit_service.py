"""
app/services/audit_service.py

Registro de eventos de auditoría anti-fraude.

Regla de oro: la auditoría NUNCA debe romper la operación principal. Todo
log_event está envuelto en try/except; si Oracle falla, la venta/caja sigue
su curso y solo queda un warning en el log de aplicación.

Uso:
    from app.services.audit_service import log_event

    # Dentro de una transacción aún abierta (se persiste con el commit del caller):
    log_event(db, sale.restaurant_id, "venta_cancelada", actor=current_user,
              entity="venta", entity_id=sale.id, detail="...", commit=False)

    # Después de una operación ya confirmada (hace su propio commit):
    log_event(db, restaurant_id, "caja_abierta", actor=current_user, detail="...")
"""
import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_model import AuditLog

logger = logging.getLogger("app.services.audit")

# Acciones conocidas (referencia; no es un enum cerrado a propósito)
ACTION_SALE_CANCELLED = "venta_cancelada"
ACTION_CASH_OPENED = "caja_abierta"
ACTION_CASH_CLOSED = "caja_cerrada"
ACTION_PRICE_CHANGED = "precio_modificado"
ACTION_PRODUCT_DELETED = "producto_eliminado"
ACTION_PLAN_CHANGED = "plan_cambiado"


def describe_actor(current_user) -> dict:
    """Normaliza el actor (User, Staff o None) a campos planos de auditoría."""
    if current_user is None:
        return {"actor_type": "system", "actor_id": None, "actor_name": None, "actor_role": None}

    # Staff (login por PIN) tiene pin_hash; User tiene username.
    if hasattr(current_user, "pin_hash"):
        return {
            "actor_type": "staff",
            "actor_id": getattr(current_user, "id", None),
            "actor_name": getattr(current_user, "name", None),
            "actor_role": getattr(current_user, "role", None),
        }
    return {
        "actor_type": "user",
        "actor_id": getattr(current_user, "id", None),
        "actor_name": getattr(current_user, "username", None) or getattr(current_user, "name", None),
        "actor_role": getattr(current_user, "role", None),
    }


def log_event(
    db: Session,
    restaurant_id: int,
    action: str,
    *,
    actor=None,
    entity: Optional[str] = None,
    entity_id: Optional[int] = None,
    detail: Optional[str] = None,
    commit: bool = True,
) -> None:
    """Inserta un evento de auditoría sin propagar errores jamás.

    commit=False: el evento queda en la sesión y se persiste (o revierte)
    junto con la transacción del caller — usar cuando el evento debe ser
    atómico con la operación que audita.
    """
    try:
        entry = AuditLog(
            restaurant_id=restaurant_id,
            action=action,
            entity=entity,
            entity_id=entity_id,
            # VARCHAR(1000): truncar defensivamente para no reventar el insert
            detail=(detail or "")[:1000] or None,
            **describe_actor(actor),
        )
        if commit:
            db.add(entry)
            db.commit()
        else:
            # SAVEPOINT: si el INSERT de auditoría falla, solo se revierte el
            # savepoint y la transacción del caller sigue viva (en Postgres un
            # error sin savepoint aborta TODA la transacción). Si el caller
            # luego hace rollback, el evento se revierte con ella.
            with db.begin_nested():
                db.add(entry)
                db.flush()
    except Exception as e:
        logger.warning(f"AUDIT: no se pudo registrar evento '{action}' (rest {restaurant_id}): {e}")
        if commit:
            try:
                db.rollback()
            except Exception:
                pass
