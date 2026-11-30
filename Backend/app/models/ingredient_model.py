"""
app/models/ingredient_model.py

Modelos SQLAlchemy para el sistema de inventario por ingredientes.
Tablas nuevas:
  - ingredients          → Catálogo de insumos del restaurante (kg, litros, unidades)
  - recipe_items         → Receta de cada plato: ingrediente + cantidad por porción
  - inventory_alerts     → Alertas automáticas de stock bajo (generadas por trigger Oracle)
  - ingredient_movements → Historial completo de movimientos (ventas, restocks, mermas)
  - restaurant_subscription → Plan SaaS del dueño (basic/pro/enterprise)
"""
from sqlalchemy import (
    Column, Integer, String, Float, Numeric, ForeignKey,
    DateTime, Date, Boolean, Text, Identity, CheckConstraint,
    UniqueConstraint, Index
)
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base


class Ingredient(Base):
    """
    Catálogo de ingredientes/insumos de un restaurante.
    El stock se maneja en unidades reales: kg, litros, unidades, etc.
    """
    __tablename__ = "ingredients"

    id            = Column(Integer, Identity(start=1), primary_key=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False)

    name          = Column(String(150), nullable=False)
    description   = Column(String(500), nullable=True)
    unit          = Column(String(20), nullable=False)   # kg, g, litros, ml, unidades, porciones, docena

    stock_qty     = Column(Numeric(12, 4), nullable=False, default=0)
    min_stock_qty = Column(Numeric(12, 4), nullable=False, default=0)
    cost_per_unit = Column(Numeric(12, 4), nullable=False, default=0)

    supplier_name  = Column(String(200), nullable=True)
    supplier_phone = Column(String(50),  nullable=True)

    track_inventory = Column(Boolean, nullable=False, default=True)
    active        = Column(Boolean, nullable=False, default=True)
    last_updated  = Column(DateTime, default=datetime.utcnow)
    created_at    = Column(DateTime, default=datetime.utcnow)

    # Constraints (duplicados de Oracle para validación en Python también)
    __table_args__ = (
        CheckConstraint("stock_qty >= 0",     name="chk_ing_stock_pos"),
        CheckConstraint("min_stock_qty >= 0", name="chk_ing_min_pos"),
        CheckConstraint("cost_per_unit >= 0", name="chk_ing_cost_pos"),
        UniqueConstraint("restaurant_id", "name", name="uq_ingredient_name"),
        Index("idx_ingredients_rest",  "restaurant_id", "active"),
        Index("idx_ingredients_stock", "restaurant_id", "stock_qty", "min_stock_qty"),
    )

    # Relationships
    restaurant  = relationship("Restaurant", back_populates="ingredients")
    recipe_items = relationship("RecipeItem", back_populates="ingredient",
                                cascade="all, delete-orphan")
    movements   = relationship("IngredientMovement", back_populates="ingredient")
    alerts      = relationship("InventoryAlert", back_populates="ingredient")


class RecipeItem(Base):
    """
    Receta de un plato: qué ingrediente necesita y en qué cantidad por porción.
    Ejemplo: Hamburguesa → 0.200 kg de carne de res.
    """
    __tablename__ = "recipe_items"

    id              = Column(Integer, Identity(start=1), primary_key=True)
    product_id      = Column(Integer, ForeignKey("products.id"), nullable=False)
    ingredient_id   = Column(Integer, ForeignKey("ingredients.id"), nullable=False)
    quantity_needed = Column(Numeric(12, 4), nullable=False)  # Por porción (1 plato)
    notes           = Column(String(200), nullable=True)

    __table_args__ = (
        CheckConstraint("quantity_needed > 0", name="chk_qty_needed"),
        UniqueConstraint("product_id", "ingredient_id", name="uq_recipe"),
        Index("idx_recipe_product",    "product_id"),
        Index("idx_recipe_ingredient", "ingredient_id"),
    )

    # Relationships
    product    = relationship("Product",     back_populates="recipe_items")
    ingredient = relationship("Ingredient",  back_populates="recipe_items")


class InventoryAlert(Base):
    """
    Alertas automáticas de stock bajo.
    Son generadas por el trigger Oracle TRG_ALERT_LOW_INGREDIENT_STOCK.
    También pueden crearse manualmente.
    """
    __tablename__ = "inventory_alerts"

    id              = Column(Integer, Identity(start=1), primary_key=True)
    restaurant_id   = Column(Integer, ForeignKey("restaurants.id"), nullable=False)
    ingredient_id   = Column(Integer, ForeignKey("ingredients.id"), nullable=True, index=True)
    ingredient_name = Column(String(150), nullable=False)
    current_qty     = Column(Numeric(12, 4), nullable=True)
    min_qty         = Column(Numeric(12, 4), nullable=True)
    alert_type      = Column(String(30), nullable=False)  # LOW_STOCK | OUT_OF_STOCK
    resolved        = Column(Boolean, nullable=False, default=False)
    resolved_at     = Column(DateTime, nullable=True)
    notes           = Column(String(500), nullable=True)
    created_at      = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("idx_inv_alerts_rest", "restaurant_id", "resolved", "created_at"),
    )

    restaurant = relationship("Restaurant", back_populates="inventory_alerts")
    ingredient = relationship("Ingredient", back_populates="alerts")


class IngredientMovement(Base):
    """
    Historial completo de movimientos de ingredientes.
    Registra: ventas (VENTA), recargas (RESTOCK), ajustes (AJUSTE),
    mermas (MERMA) y devoluciones por cancelación (DEVOLUCION).
    Permite trazabilidad total del inventario.
    """
    __tablename__ = "ingredient_movements"

    id            = Column(Integer, Identity(start=1), primary_key=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False)
    ingredient_id = Column(Integer, ForeignKey("ingredients.id"), nullable=False)
    sale_id       = Column(Integer, ForeignKey("sales.id"),       nullable=True)
    created_by    = Column(Integer, ForeignKey("users.id"),       nullable=True, index=True)

    movement_type  = Column(String(20), nullable=False)  # VENTA|RESTOCK|AJUSTE|MERMA|DEVOLUCION
    quantity_delta = Column(Numeric(12, 4), nullable=False)  # Negativo=salida, Positivo=entrada
    qty_before     = Column(Numeric(12, 4), nullable=False)
    qty_after      = Column(Numeric(12, 4), nullable=False)
    unit_cost      = Column(Numeric(12, 4), nullable=True)
    supplier_name  = Column(String(200), nullable=True)
    notes          = Column(String(500), nullable=True)
    created_at     = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("idx_ing_mov_rest", "restaurant_id", "created_at"),
        Index("idx_ing_mov_ing",  "ingredient_id", "created_at"),
        Index("idx_ing_mov_sale", "sale_id"),
    )

    restaurant = relationship("Restaurant", back_populates="ingredient_movements")
    ingredient = relationship("Ingredient", back_populates="movements")


class RestaurantSubscription(Base):
    """
    Plan de suscripción SaaS del dueño.
    Permite escalar: basic (1 local), pro (5 locales), enterprise (ilimitado).
    """
    __tablename__ = "restaurant_subscription"

    id            = Column(Integer, Identity(start=1), primary_key=True)
    owner_id      = Column(Integer, ForeignKey("users.id"), nullable=False)
    plan_type     = Column(String(20), nullable=False, default="basic")  # basic|pro|enterprise
    max_locations = Column(Integer, default=1)
    billing_date  = Column(Date, nullable=True)
    active        = Column(Boolean, default=True)
    created_at    = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("idx_sub_owner", "owner_id", "active"),
    )

    owner = relationship("User", back_populates="subscription")
