from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Boolean, Identity
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento
    name = Column(String(150), nullable=False)
    description = Column(String(250), nullable=True)
    price = Column(Float, nullable=False)
    category = Column(String(100), nullable=True)
    image_url = Column(String(500), nullable=True)

    stock = Column(Integer, nullable=False, default=0)
    min_stock = Column(Integer, nullable=False, default=5)
    active = Column(Boolean, nullable=False, default=True)
    last_updated = Column(DateTime, default=datetime.utcnow)

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False)

    restaurant = relationship("Restaurant", back_populates="products")
    sale_details = relationship("SaleDetail", back_populates="product")