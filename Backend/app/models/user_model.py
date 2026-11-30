from sqlalchemy import Column, Integer, String, ForeignKey, Identity, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    # M6: permite desactivar cuentas (dueño/gerente) sin borrarlas.
    active = Column(Boolean, nullable=False, default=True)

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=True, index=True)

    restaurant = relationship(
        "Restaurant",
        foreign_keys=[restaurant_id],
        back_populates="users"
    )

    owned_restaurants = relationship(
        "Restaurant",
        foreign_keys="Restaurant.owner_id",
        back_populates="owner"
    )

    sales = relationship("Sale", back_populates="user")
    cash_sessions = relationship("CashSession", back_populates="user")
    expenses = relationship("Expense", back_populates="user")
    # Plan SaaS del dueño (Módulo 2 — multi-restaurante)
    subscription = relationship(
        "RestaurantSubscription",
        back_populates="owner",
        uselist=False
    )