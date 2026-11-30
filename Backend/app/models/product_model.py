from sqlalchemy import Column, Integer, String, Float, Numeric, ForeignKey, DateTime, Boolean, Identity, CheckConstraint, Text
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

    # Costo de producción por porción — Módulo 1 (Margen de ganancia)
    # Si tiene receta en recipe_items, se auto-sincroniza via TRG_SYNC_PRODUCT_COST
    # Si no tiene receta, se ingresa manualmente
    cost_price = Column(
        Numeric(12, 4),
        nullable=False,
        default=0.0,
        comment="Costo de producción estimado por porción"
    )

    # stock y min_stock ELIMINADOS — el inventario se controla
    # a nivel de ingredientes (tabla ingredients + recipe_items).
    # El stock disponible de un plato se calcula dinámicamente:
    #   porciones posibles = MIN(ingrediente.stock_qty / receta.quantity_needed)
    active = Column(Boolean, nullable=False, default=True)
    last_updated = Column(DateTime, default=datetime.utcnow)
    # Constructor de Pizzas — JSON config almacenado como CLOB en Oracle
    # Si es None, el producto se comporta como siempre (hamburguesas, bebidas, etc.)
    modifiers_config = Column(Text, nullable=True)

    # Factor de escala geométrica para ingredientes (Ej. Mediana=1.0, Mega=2.04)
    scale_factor = Column(Numeric(12, 4), nullable=False, default=1.0)

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False, index=True)

    restaurant = relationship("Restaurant", back_populates="products")
    sale_details = relationship("SaleDetail", back_populates="product")
    # Receta del plato: lista de ingredientes y cantidades por porción
    recipe_items = relationship(
        "RecipeItem",
        back_populates="product",
        cascade="all, delete-orphan"
    )