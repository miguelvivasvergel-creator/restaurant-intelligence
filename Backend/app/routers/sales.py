from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from app.services.sales_analytics_service import (
    sales_summary_service,
    top_products_service,
    daily_sales_service,
    dashboard_service
)
from app.services.sale_service import (
    create_sale_service,
    open_cash_session_service,
    get_current_cash_session_service,
    close_cash_session_service,
    get_sales_service,
    update_sale_status_service,
    add_product_to_sale_service,
    add_payment_to_sale_service
)
from app.db.session import get_db
from app.models.user_model import User
from app.models.sale_model import Sale
from app.schemas.sale_schema import (
    SaleCreate,
    SaleResponse,
    CashOpenCreate,
    CashCloseCreate,
    CashSessionResponse,
    AddPaymentRequest
)
from app.core.security import require_employee, require_cashier, require_sales_staff
from app.core.business_time import normalize_range

router = APIRouter(prefix="/sales", tags=["Sales"])


# =========================
# CAJA
# =========================
@router.post("/cash/open", response_model=CashSessionResponse)
def open_cash_session(
    cash_data: CashOpenCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    return open_cash_session_service(db, cash_data, current_user)


@router.get("/cash/current", response_model=Optional[CashSessionResponse])
def get_current_cash_session(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    return get_current_cash_session_service(db, restaurant_id, current_user)


@router.post("/cash/{cash_session_id}/close")
def close_cash_session(
    cash_session_id: int,
    close_data: CashCloseCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    session_data = close_cash_session_service(db, cash_session_id, close_data, current_user)

    # Disparar Webhook a n8n en segundo plano
    from app.core.webhooks import trigger_cash_close_webhook
    from app.schemas.sale_schema import CashSessionResponse
    from fastapi.encoders import jsonable_encoder
    
    # Serializar correctamente el modelo SQLAlchemy
    response_data = CashSessionResponse.model_validate(session_data).model_dump()
    trigger_cash_close_webhook(background_tasks, jsonable_encoder(response_data))

    return session_data


# =========================
# CREAR VENTA / ORDEN
# =========================
@router.post("", response_model=SaleResponse)
async def create_sale(
    sale: SaleCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    # Modo solo-lectura: una suscripción vencida/suspendida puede consultar
    # todo pero no registrar ventas (402). No-op para suscripciones activas.
    from app.core import plans
    from app.core.feature_gate import assert_feature
    assert_feature(db, sale.restaurant_id, plans.FEATURE_POS)

    return await create_sale_service(db, sale, current_user)


# =========================
# LISTAR VENTAS / ÓRDENES
# =========================
@router.get("")
def get_sales(
    restaurant_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    sale_type: Optional[str] = None,
    payment_method: Optional[str] = None,
    status: Optional[str] = None,
    cash_session_id: Optional[int] = None,
    customer_phone: Optional[str] = None,
    staff_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    sales = get_sales_service(
        db=db,
        restaurant_id=restaurant_id,
        current_user=current_user,
        start_date=start_date,
        end_date=end_date,
        sale_type=sale_type,
        payment_method=payment_method,
        status=status,
        cash_session_id=cash_session_id,
        customer_phone=customer_phone,
        staff_id=staff_id
    )

    return [
        {
            "id": sale.id,
            "restaurant_id": sale.restaurant_id,
            "user_id": sale.user_id,
            "cash_session_id": sale.cash_session_id,
            "invoice_number": sale.invoice_number,
            "fiscal_number": getattr(sale, "fiscal_number", None),

            "sale_type": sale.sale_type,
            "payment_method": sale.payment_method,
            "status": sale.status,

            "table_number": sale.table_number,
            "attendant_name": sale.attendant_name,
            "staff_id": sale.staff_id,
            "delivery_service_id": sale.delivery_service_id,

            "customer_name": sale.customer_name,
            "customer_phone": sale.customer_phone,
            "delivery_address": sale.delivery_address,
            "payment_proof": sale.payment_proof,
            "notes": sale.notes,

            "subtotal": float(sale.subtotal),
            "delivery_fee": float(sale.delivery_fee) if sale.delivery_fee else 0.0,
            "total": float(sale.total),
            "created_at": sale.created_at.isoformat() + "Z",

            "payments": [
                {
                    "payment_method": payment.payment_method,
                    "amount": float(payment.amount)
                }
                for payment in sale.payments
            ],

            "details": [
                {
                    "id": detail.id,
                    "product_id": detail.product_id,
                    "product_name": detail.product_name,
                    "quantity": detail.quantity,
                    "unit_price": float(detail.unit_price),
                    "line_total": float(detail.line_total),
                    "selected_options": detail.selected_options,
                    "options_summary": detail.options_summary
                }
                for detail in sale.details
            ]
        }
        for sale in sales
    ]


@router.post("/public", response_model=SaleResponse)
async def create_public_sale(
    sale: SaleCreate,
    db: Session = Depends(get_db)
):
    from app.models.restaurant_model import Restaurant

    # 1. Verificar que el restaurante existe y está activo
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == sale.restaurant_id,
        Restaurant.active == True
    ).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurante no encontrado o inactivo")

    # Gating por plan: los pedidos online del menú público son feature de pago.
    # Las cuentas existentes (plan 'fundador') la tienen incluida.
    from app.core import plans
    from app.core.feature_gate import assert_feature
    assert_feature(db, sale.restaurant_id, plans.FEATURE_ONLINE_ORDERS)

    # 2. Buscar un usuario para asignar la venta pública
    #    Primero el owner, luego cualquier admin, luego cualquier usuario
    proxy_user = None

    if restaurant.owner:
        proxy_user = restaurant.owner

    if not proxy_user:
        proxy_user = db.query(User).filter(
            User.restaurant_id == sale.restaurant_id,
            User.role.in_(["admin", "administrador"])
        ).first()

    if not proxy_user:
        proxy_user = db.query(User).filter(
            User.restaurant_id == sale.restaurant_id
        ).first()

    if not proxy_user:
        raise HTTPException(
            status_code=500,
            detail="El restaurante no tiene usuarios configurados para procesar ventas públicas."
        )

    # 3. Crear la venta saltando el tenant check (ya validamos el restaurante arriba)
    return await create_sale_service(db, sale, proxy_user, skip_tenant_check=True)


@router.get("/public/status/{invoice_number}")
def get_public_order_status(
    invoice_number: str,
    db: Session = Depends(get_db)
):
    sale = db.query(Sale).filter(Sale.invoice_number == invoice_number).first()
    if not sale:
        raise HTTPException(status_code=404, detail="Order not found")
    return {
        "status": sale.status, 
        "invoice_number": sale.invoice_number,
        "sale_type": sale.sale_type
    }


# =========================
# CAMBIAR ESTADO
# =========================
@router.put("/{sale_id}/status")
async def update_sale_status(
    sale_id: int,
    status: str,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    sale = await update_sale_status_service(
        db=db,
        sale_id=sale_id,
        status=status,
        current_user=current_user
    )

    return {
        "message": "Estado actualizado correctamente",
        "sale_id": sale.id,
        "new_status": sale.status
    }


# =========================
# DESPACHAR PEDIDO (DOMICILIO)
# =========================
@router.post("/{sale_id}/dispatch")
async def dispatch_sale(
    sale_id: int,
    staff_id: Optional[int] = None,
    delivery_service_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    from app.services.sale_service import dispatch_sale_service
    sale = await dispatch_sale_service(
        db=db,
        sale_id=sale_id,
        staff_id=staff_id,
        delivery_service_id=delivery_service_id,
        current_user=current_user
    )
    return {
        "message": "Pedido despachado correctamente",
        "sale_id": sale.id,
        "staff_id": sale.staff_id,
        "delivery_service_id": sale.delivery_service_id,
        "status": sale.status
    }


# =========================
# AGREGAR PRODUCTO A ORDEN
# =========================
@router.post("/{sale_id}/add-product")
def add_product_to_sale(
    sale_id: int,
    product_id: int,
    quantity: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    sale = add_product_to_sale_service(
        db=db,
        sale_id=sale_id,
        product_id=product_id,
        quantity=quantity,
        current_user=current_user
    )

    total_paid = sum(float(payment.amount) for payment in sale.payments)
    balance = float(sale.total) - total_paid

    return {
        "message": "Producto agregado correctamente",
        "sale_id": sale.id,
        "subtotal": float(sale.subtotal),
        "total": float(sale.total),
        "paid": float(total_paid),
        "balance": float(balance),
        "details": [
            {
                "id": detail.id,
                "product_id": detail.product_id,
                "product_name": detail.product_name,
                "quantity": detail.quantity,
                "unit_price": float(detail.unit_price),
                "line_total": float(detail.line_total)
            }
            for detail in sale.details
        ]
    }


# =========================
# AGREGAR PAGOS A ORDEN
# =========================
@router.post("/{sale_id}/add-payment")
def add_payment_to_sale(
    sale_id: int,
    data: AddPaymentRequest,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    sale = add_payment_to_sale_service(
        db=db,
        sale_id=sale_id,
        payments_data=data,
        current_user=current_user
    )

    total_paid = sum(float(payment.amount) for payment in sale.payments)
    balance = float(sale.total) - total_paid

    return {
        "message": "Pago registrado correctamente",
        "sale_id": sale.id,
        "total": float(sale.total),
        "paid": float(total_paid),
        "balance": float(balance)
    }


# =========================
# ANALÍTICA
# =========================
# M1: los reportes financieros se restringen a gerente/admin/cajero.
# Meseros y cocina NO deben ver la facturación del negocio.
@router.get("/summary")
def sales_summary(
    restaurant_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    return sales_summary_service(db, restaurant_id, current_user, start_date, end_date)


@router.get("/top-products")
def top_products(
    restaurant_id: int,
    limit: int = 5,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    return top_products_service(db, restaurant_id, current_user, limit)


@router.get("/daily")
def daily_sales(
    restaurant_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    return daily_sales_service(db, restaurant_id, current_user, start_date, end_date)


@router.get("/dashboard")
def dashboard(
    restaurant_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    limit: int = 5,
    db: Session = Depends(get_db),
    current_user = Depends(require_cashier)
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    return dashboard_service(
        db,
        restaurant_id,
        current_user,
        start_date,
        end_date,
        limit
    )