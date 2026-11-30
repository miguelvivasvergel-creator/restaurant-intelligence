from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, Identity, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False)
    phone = Column(String(50))
    address = Column(String(255))
    logo_url = Column(String(500), nullable=True)
    waiter_pin = Column(String(10), nullable=True, default="1234")
    transfer_instructions = Column(String(1000), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    active = Column(Boolean, default=True)
    whatsapp_phone_number_id = Column(String(100), nullable=True)
    whatsapp_access_token = Column(String(500), nullable=True)
    
    # Customización / Marca Blanca
    primary_color = Column(String(20), nullable=True, default="#FF5733")
    gallery_urls = Column(String(2000), nullable=True) # JSON list of URLs
    # Sistema de personalización visual (Apariencia): JSON con colores, fuentes,
    # radio, escala y densidad. Ver Frontend/src/theme. Null = valores por defecto.
    theme_config = Column(Text, nullable=True)

    # Configuración del bot de WhatsApp (ver app/core/bot_config.py): JSON con
    # domicilio (modo/tarifas/hora pico), tiempo de entrega, moneda y saludo.
    # Null = valores por defecto, para no alterar el comportamiento existente.
    bot_config = Column(Text, nullable=True)

    # Suscripción SaaS (ver app/core/plans.py). 'fundador' = acceso completo,
    # default de las cuentas existentes para que el gating no rompa nada.
    plan = Column(String(30), nullable=True, default="fundador")
    plan_status = Column(String(20), nullable=True, default="active")
    trial_ends_at = Column(DateTime, nullable=True)
    plan_period_end = Column(DateTime, nullable=True)

    # Datos de facturación (documento equivalente POS — ver app/core/fiscal.py).
    # Todo opcional: sin configurar, la tirilla imprime solo el total.
    legal_name = Column(String(255), nullable=True)        # razón social
    nit = Column(String(50), nullable=True)
    tax_mode = Column(String(10), nullable=True, default="none")   # none | inc8 | iva19
    tax_regime_label = Column(String(255), nullable=True)  # leyenda: "No responsable de IVA"
    tip_suggestion_pct = Column(Integer, nullable=True, default=10)  # 0 = no sugerir
    invoice_prefix = Column(String(10), nullable=True, default="POS")
    # Consecutivo fiscal por restaurante (se incrementa bajo FOR UPDATE)
    next_fiscal_number = Column(Integer, nullable=True, default=1)
    
    @property
    def has_whatsapp_token(self) -> bool:
        return bool(self.whatsapp_access_token)

    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    owner = relationship(
        "User",
        foreign_keys=[owner_id],
        back_populates="owned_restaurants"
    )

    users = relationship(
        "User",
        foreign_keys="User.restaurant_id",
        back_populates="restaurant"
    )

    products = relationship("Product", back_populates="restaurant")
    sales = relationship("Sale", back_populates="restaurant")
    cash_sessions = relationship("CashSession", back_populates="restaurant")
    customers = relationship("Customer", back_populates="restaurant")
    staff_members = relationship("Staff", back_populates="restaurant", cascade="all, delete-orphan")
    expenses = relationship("Expense", back_populates="restaurant")
    # Módulo 3 — Inventario por ingredientes
    ingredients = relationship("Ingredient", back_populates="restaurant")
    inventory_alerts = relationship("InventoryAlert", back_populates="restaurant")
    ingredient_movements = relationship("IngredientMovement", back_populates="restaurant")