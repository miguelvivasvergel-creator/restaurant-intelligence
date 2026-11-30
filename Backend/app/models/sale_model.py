from sqlalchemy import Column, Integer, ForeignKey, DateTime, Float, Numeric, String, Text, Index, Boolean, Identity
from sqlalchemy.orm import relationship
from datetime import datetime

from app.db.session import Base


# =========================
# CAJA
# =========================
class CashSession(Base):
    __tablename__ = "cash_sessions"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff.id"), nullable=True, index=True)

    opening_amount = Column(Float, nullable=False, default=0)
    closing_amount = Column(Float, nullable=True)

    opened_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    closed_at = Column(DateTime, nullable=True)

    status = Column(String(20), nullable=False, default="open")  # open / closed
    notes = Column(Text, nullable=True)

    restaurant = relationship("Restaurant", back_populates="cash_sessions")
    user = relationship("User", back_populates="cash_sessions")
    staff = relationship("Staff", back_populates="cash_sessions")
    sales = relationship("Sale", back_populates="cash_session")


# =========================
# VENTA / ORDEN
# =========================
class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento

    restaurant_id = Column(Integer, ForeignKey("restaurants.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    cash_session_id = Column(Integer, ForeignKey("cash_sessions.id"), nullable=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff.id"), nullable=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True, index=True)
    delivery_service_id = Column(Integer, ForeignKey("delivery_services.id"), nullable=True, index=True)

    invoice_number = Column(String(50), unique=True, nullable=False, index=True)
    # Consecutivo fiscal DIAN (ej. POS-00001234), asignado al crear la venta.
    # invoice_number queda como referencia interna del pedido.
    fiscal_number = Column(String(30), nullable=True)

    sale_type = Column(String(20), nullable=False, default="onsite")  # onsite / delivery / pickup

    # compatibilidad con filtros actuales
    payment_method = Column(String(20), nullable=False, default="cash")

    # flujo de la orden
    status = Column(String(20), nullable=False, default="creada")
    # creada / confirmada / preparando / lista / entregada / cancelada

    # control de inventario
    stock_discounted = Column(Boolean, nullable=False, default=False)

    # extras tipo restaurante
    table_number = Column(String(10), nullable=True)
    attendant_name = Column(String(100), nullable=True)

    customer_name = Column(String(150), nullable=True)
    customer_phone = Column(String(50), nullable=True)
    delivery_address = Column(String(255), nullable=True)
    payment_proof = Column(String(500), nullable=True)
    delivery_fee = Column(Float, default=0.0, nullable=False)
    notes = Column(Text, nullable=True)

    subtotal = Column(Float, nullable=False, default=0)
    total = Column(Float, nullable=False, default=0)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    restaurant = relationship("Restaurant", back_populates="sales")
    user = relationship("User", back_populates="sales")
    cash_session = relationship("CashSession", back_populates="sales")
    staff = relationship("Staff", back_populates="sales")
    customer = relationship("Customer")
    delivery_service = relationship("DeliveryService")

    details = relationship(
        "SaleDetail",
        back_populates="sale",
        cascade="all, delete-orphan"
    )

    payments = relationship(
        "SalePayment",
        back_populates="sale",
        cascade="all, delete-orphan"
    )


# =========================
# DETALLE DE PRODUCTOS
# =========================
class SaleDetail(Base):
    __tablename__ = "sale_details"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento

    sale_id = Column(Integer, ForeignKey("sales.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False, index=True)

    product_name = Column(String(150), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Float, nullable=False)
    line_total = Column(Float, nullable=False)

    # ── Snapshots históricos (Módulo 1 — Margen de ganancia) ─────────────────
    # Inmutables: aunque cost_price del producto cambie mañana, el historial
    # de hoy debe reflejar el margen real al momento de la venta.
    cost_price_snapshot = Column(
        Numeric(12, 4),
        nullable=True,
        default=0,
        comment="Costo de producción al momento de la venta (inmutable)"
    )
    margin_pct_snapshot = Column(
        Numeric(6, 2),
        nullable=True,
        comment="Margen % al momento de la venta (inmutable)"
    )

    selected_options = Column(Text, nullable=True, comment="JSON de la configuración de la pizza armable")
    options_summary = Column(String(500), nullable=True, comment="Resumen de texto para mostrar en el ticket")

    sale = relationship("Sale", back_populates="details")
    product = relationship("Product", back_populates="sale_details")


# =========================
# PAGOS MÚLTIPLES
# =========================
class SalePayment(Base):
    __tablename__ = "sale_payments"

    id = Column(Integer, Identity(start=1), primary_key=True)  # Oracle requiere Identity para autoincremento

    sale_id = Column(Integer, ForeignKey("sales.id"), nullable=False, index=True)
    payment_method = Column(String(20), nullable=False)  # cash / card / transfer / nequi / daviplata
    amount = Column(Numeric(12, 2), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # ── TARJETA (credit/debit card) ──────────────────────────────────────────
    # Módulo 4: Detalle completo de transacción para contabilidad y reconciliación
    card_last4 = Column(String(4), nullable=True,
                        comment="Últimos 4 dígitos del PAN — NUNCA guardar número completo (PCI-DSS)")
    card_brand = Column(String(30), nullable=True,
                        comment="Visa | Mastercard | Amex | Diners")
    card_type = Column(String(10), nullable=True,
                       comment="credit | debit")
    bank_name = Column(String(100), nullable=True,
                       comment="Bancolombia, Davivienda, BBVA, Nequi (banco emisor)")
    auth_code = Column(String(50), nullable=True,
                       comment="Código de autorización del datáfono — clave para reconciliación bancaria")
    terminal_id = Column(String(50), nullable=True,
                         comment="ID del datáfono / POS terminal")

    # ── TRANSFERENCIA / NEQUI / DAVIPLATA ────────────────────────────────────
    transaction_ref = Column(String(100), nullable=True,
                             comment="Número de referencia/confirmación de la transferencia")
    sender_phone = Column(String(20), nullable=True,
                          comment="Número de celular que envió el pago (Nequi, DaviPlata)")

    # ── EFECTIVO ─────────────────────────────────────────────────────────────
    cash_received = Column(Numeric(12, 2), nullable=True,
                           comment="Cuánto entregó el cliente físicamente")
    cash_change = Column(Numeric(12, 2), nullable=True,
                         comment="Cambio devuelto — calculado por TRG_VALIDATE_PAYMENT_DETAIL")

    sale = relationship("Sale", back_populates="payments")


# =========================
# ÍNDICES
# =========================
Index("idx_sales_restaurant_date", Sale.restaurant_id, Sale.created_at)
Index("idx_cash_sessions_restaurant_status", CashSession.restaurant_id, CashSession.status)
Index(
    "idx_unique_open_session",
    CashSession.restaurant_id,
    unique=True,
    postgresql_where=(CashSession.status == 'open')
)