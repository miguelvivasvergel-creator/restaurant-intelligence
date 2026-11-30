from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, DateTime, Identity
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base

class DeliveryService(Base):
    __tablename__ = "delivery_services"

    id = Column(Integer, Identity(start=1), primary_key=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    phone = Column(String(50), nullable=False)
    active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relación
    restaurant = relationship("Restaurant")
