from sqlalchemy import Column, Integer, ForeignKey, DateTime, Float, String, Text, Identity
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff.id"), nullable=True, index=True)

    category = Column(String(50), nullable=False)  # Nomina, Insumos, Servicios, Renta, Otros
    amount = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    
    date = Column(DateTime, default=datetime.utcnow, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    restaurant = relationship("Restaurant", back_populates="expenses")
    user = relationship("User", back_populates="expenses")
    staff = relationship("Staff", back_populates="expenses")
