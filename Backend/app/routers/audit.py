"""
app/routers/audit.py

Visor de auditoría anti-fraude. Solo admin/gerente del propio restaurante.
"""
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core import plans
from app.core.feature_gate import assert_feature
from app.core.security import require_manager, validate_tenant
from app.db.session import get_db
from app.models.audit_model import AuditLog
from app.core.business_time import normalize_range

router = APIRouter(prefix="/audit", tags=["Audit"])


@router.get("/{restaurant_id}")
def list_audit_events(
    restaurant_id: int,
    action: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager),
    _tenant: int = Depends(validate_tenant),
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    assert_feature(db, restaurant_id, plans.FEATURE_AUDIT)

    query = db.query(AuditLog).filter(AuditLog.restaurant_id == restaurant_id)
    if action:
        query = query.filter(AuditLog.action == action)
    if start_date:
        query = query.filter(AuditLog.created_at >= start_date)
    if end_date:
        query = query.filter(AuditLog.created_at < end_date)

    events = query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).all()

    return [
        {
            "id": e.id,
            "action": e.action,
            "entity": e.entity,
            "entity_id": e.entity_id,
            "detail": e.detail,
            "actor_type": e.actor_type,
            "actor_name": e.actor_name,
            "actor_role": e.actor_role,
            "created_at": e.created_at.isoformat() + "Z" if e.created_at else None,
        }
        for e in events
    ]
