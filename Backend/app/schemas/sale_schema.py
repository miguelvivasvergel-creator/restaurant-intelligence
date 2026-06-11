from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional
from decimal import Decimal


# =========================
# RESTAURANTE BÁSICO
# =========================
class RestaurantBasicResponse(BaseModel):
    name: str
    logo_url: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    # Datos de facturación para la tirilla impresa
    legal_name: Optional[str] = None
    nit: Optional[str] = None
    tax_mode: Optional[str] = None
    tax_regime_label: Optional[str] = None
    tip_suggestion_pct: Optional[int] = None

    class Config:
        from_attributes = True


# =========================
# ITEMS DE LA VENTA
# =========================
class SaleItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    # Pizza builder: sabores seleccionados + ajuste de precio del cliente
    selected_options: Optional[str] = None  # JSON: {flavors, extras, slices}
    options_summary: Optional[str] = None  # Resumen de las opciones para el ticket
    # NOTA (C1): el backend IGNORA este valor y recalcula el precio del servidor.
    # Se mantiene por compatibilidad de payload; se valida > 0 por defensa en profundidad.
    custom_unit_price: Optional[float] = Field(default=None, gt=0)


# =========================
# PAGOS MÚLTIPLES — Módulo 4: Detalle completo de transacción
# =========================
class SalePaymentCreate(BaseModel):
    payment_method: str
    amount: float = Field(gt=0)

    # ── Tarjeta ──────────────────────────────────────────────────────────────
    card_last4: Optional[str] = Field(None, min_length=4, max_length=4,
                                      description="Últimos 4 dígitos del PAN (solo para tarjeta)")
    card_brand: Optional[str] = Field(None, description="Visa, Mastercard, Amex, Diners")
    card_type: Optional[str] = Field(None, pattern="^(credit|debit)$",
                                     description="credit | debit")
    bank_name: Optional[str] = Field(None, description="Bancolombia, Davivienda, BBVA…")
    auth_code: Optional[str] = Field(None, description="Código de autorización del datáfono")
    terminal_id: Optional[str] = Field(None, description="ID del terminal POS")

    # ── Transferencia / Nequi / DaviPlata ────────────────────────────────────
    transaction_ref: Optional[str] = Field(None, description="Referencia/confirmación de la transferencia")
    sender_phone: Optional[str] = Field(None, description="Teléfono que realizó el pago (Nequi, DaviPlata)")

    # ── Efectivo ─────────────────────────────────────────────────────────────
    cash_received: Optional[float] = Field(None, ge=0, description="Efectivo entregado por el cliente")
    cash_change: Optional[float] = Field(None, ge=0, description="Cambio devuelto (calculado automáticamente)")


class SalePaymentResponse(BaseModel):
    id: Optional[int] = None
    payment_method: str
    amount: float

    # ── Tarjeta ──────────────────────────────────────────────────────────────
    card_last4: Optional[str] = None
    card_brand: Optional[str] = None
    card_type: Optional[str] = None
    bank_name: Optional[str] = None
    auth_code: Optional[str] = None
    terminal_id: Optional[str] = None

    # ── Transferencia ─────────────────────────────────────────────────────────
    transaction_ref: Optional[str] = None
    sender_phone: Optional[str] = None

    # ── Efectivo ─────────────────────────────────────────────────────────────
    cash_received: Optional[float] = None
    cash_change: Optional[float] = None

    class Config:
        from_attributes = True


# =========================
# CREAR VENTA / ORDEN
# =========================
class SaleCreate(BaseModel):
    restaurant_id: int
    sale_type: str  # onsite / delivery / pickup

    # ahora puede venir vacío para permitir órdenes sin pago
    payment_method: Optional[str] = None
    payments: List[SalePaymentCreate] = Field(default_factory=list)

    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    delivery_address: Optional[str] = None
    payment_proof: Optional[str] = None
    delivery_fee: Optional[float] = Field(default=0.0, ge=0)
    notes: Optional[str] = None

    table_number: Optional[str] = None
    attendant_name: Optional[str] = None

    items: List[SaleItemCreate]
    staff_id: Optional[int] = None


# =========================
# AGREGAR PAGOS A ORDEN EXISTENTE
# =========================
class AddPaymentRequest(BaseModel):
    payments: List[SalePaymentCreate]


# =========================
# RESPUESTA DETALLE
# =========================
class SaleDetailResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    unit_price: float
    line_total: float
    # Módulo 1 — Snapshots de costo y margen al momento de la venta
    cost_price_snapshot: Optional[float] = None
    margin_pct_snapshot: Optional[float] = None
    # Pizza builder — opciones elegidas por el cliente
    selected_options: Optional[str] = None
    options_summary: Optional[str] = None

    class Config:
        from_attributes = True


# =========================
# RESPUESTA VENTA
# =========================
class SaleResponse(BaseModel):
    id: int
    restaurant_id: int
    user_id: Optional[int] = None
    cash_session_id: Optional[int] = None
    staff_id: Optional[int] = None

    invoice_number: str
    fiscal_number: Optional[str] = None
    sale_type: str
    payment_method: str
    status: str

    table_number: Optional[str] = None
    attendant_name: Optional[str] = None

    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    delivery_address: Optional[str] = None
    payment_proof: Optional[str] = None
    delivery_fee: float
    notes: Optional[str] = None

    subtotal: float
    total: float
    created_at: datetime

    payments: List[SalePaymentResponse] = Field(default_factory=list)
    details: List[SaleDetailResponse] = Field(default_factory=list)
    restaurant: Optional[RestaurantBasicResponse] = None

    class Config:
        from_attributes = True


# =========================
# CAJA
# =========================
class CashOpenCreate(BaseModel):
    restaurant_id: int
    opening_amount: float = Field(ge=0)
    notes: Optional[str] = None


class CashCloseCreate(BaseModel):
    closing_amount: float = Field(ge=0)
    notes: Optional[str] = None


class CashSessionResponse(BaseModel):
    id: int
    restaurant_id: int
    user_id: Optional[int] = None
    staff_id: Optional[int] = None
    opening_amount: float
    closing_amount: Optional[float] = None
    opened_at: datetime
    closed_at: Optional[datetime] = None
    status: str
    notes: Optional[str] = None

    class Config:
        from_attributes = True