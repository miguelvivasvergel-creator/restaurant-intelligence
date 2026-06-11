from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Identity
from datetime import datetime
from app.db.session import Base


class AuditLog(Base):
    """
    Bitácora de auditoría anti-fraude por restaurante.

    Registra QUIÉN hizo QUÉ sobre las operaciones sensibles del negocio:
    cancelar ventas, abrir/cerrar caja, cambiar precios, cambiar de plan, etc.
    Es de solo-inserción: nunca se actualiza ni se borra desde la app.
    """
    __tablename__ = "audit_logs"

    id = Column(Integer, Identity(start=1), primary_key=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)

    # Actor: usuario (dueño/gerente/cajero), staff (PIN), sistema o público
    actor_type = Column(String(20), nullable=False, default="system")  # user | staff | system | public
    actor_id = Column(Integer, nullable=True)
    actor_name = Column(String(255), nullable=True)
    actor_role = Column(String(50), nullable=True)

    # Qué pasó y sobre qué entidad
    action = Column(String(50), nullable=False)      # ej. venta_cancelada, caja_abierta
    entity = Column(String(30), nullable=True)       # ej. venta, caja, producto
    entity_id = Column(Integer, nullable=True)
    detail = Column(String(1000), nullable=True)     # texto legible para el dueño

    created_at = Column(DateTime, default=datetime.utcnow, index=True)
