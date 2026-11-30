from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Boolean, Identity
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base

class Staff(Base):
    __tablename__ = "staff"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)
    
    name = Column(String(150), nullable=False)
    role = Column(String(50), nullable=False)  # Mesero, Cajero, Cocina, Domicilio
    pin_hash = Column(String(255), nullable=False)  # Hash Bcrypt del PIN personal de 4-10 dígitos
    
    salary = Column(Float, nullable=False, default=0)
    salary_type = Column(String(20), nullable=False, default="diario")  # diario, mensual
    
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    restaurant = relationship("Restaurant", back_populates="staff_members")
    sales = relationship("Sale", back_populates="staff")
    cash_sessions = relationship("CashSession", back_populates="staff")
    expenses = relationship("Expense", back_populates="staff")
    shifts = relationship("StaffShift", back_populates="staff", cascade="all, delete-orphan")


class StaffShift(Base):
    __tablename__ = "staff_shifts"

    id = Column(Integer, Identity(start=1), primary_key=True)
    staff_id = Column(Integer, ForeignKey("staff.id"), nullable=False, index=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)
    
    start_time = Column(DateTime, nullable=False, default=datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    
    total_hours = Column(Float, nullable=True)
    amount_earned = Column(Float, nullable=True)
    is_paid = Column(Boolean, default=False)
    
    staff = relationship("Staff", back_populates="shifts")

