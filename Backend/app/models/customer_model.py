from sqlalchemy import Column, Integer, String, DateTime, Float, ForeignKey, Identity
from sqlalchemy.orm import relationship
from datetime import datetime

from app.db.session import Base


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)

    name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)

    # Estadísticas calculadas/almacenadas para rendimiento
    total_orders = Column(Integer, default=0, nullable=False)
    total_spent = Column(Float, default=0.0, nullable=False)
    last_visit = Column(DateTime, nullable=True)

    # "Nuevo" / "Frecuente" / "VIP"
    status = Column(String(20), nullable=False, default="Nuevo")

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    restaurant = relationship("Restaurant", back_populates="customers")
