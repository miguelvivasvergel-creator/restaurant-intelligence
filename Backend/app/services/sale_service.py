from sqlalchemy.orm import Session, joinedload
from sqlalchemy import text
from datetime import datetime
from fastapi import HTTPException
import random
import string

from app.models.sale_model import Sale, SaleDetail, CashSession, SalePayment
from app.models.product_model import Product
from app.models.user_model import User
from app.schemas.sale_schema import SaleCreate, CashOpenCreate, CashCloseCreate, AddPaymentRequest
from app.core.websocket_manager import manager
from app.core.tenant_policy import assert_restaurant_access, assert_object_belongs_to_tenant


PAYMENT_METHOD_MAP = {
    "efectivo": "cash", "cash": "cash",
    "tarjeta": "card", "card": "card",
    "credito": "card", "débito": "card", "debito": "card",
    "transferencia": "transfer", "transfer": "transfer",
    "nequi": "nequi", "daviplata": "daviplata",
    "pending": "cash",
}

async def _broadcast_safe(restaurant_id: int, data: dict):
    """Broadcast WebSocket message safely."""
    try:
        await manager.broadcast_to_restaurant(restaurant_id, data)
    except Exception as e:
        print(f"Error broadcasting: {e}")


def _generate_invoice_number(restaurant_id: int):
    timestamp = datetime.now().strftime("%Y%m%d%H%M")
    random_str = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"INV-{restaurant_id}-{timestamp}-{random_str}"


def _compute_margin_pct(price: float, cost: float) -> float | None:
    """Calcula el margen % al momento de la venta para el snapshot."""
    if price and cost and float(price) > 0 and float(cost) > 0:
        return round(((float(price) - float(cost)) / float(price)) * 100, 2)
    return None


def _descontar_stock_ingredientes(db: Session, product_id: int, quantity: int, sale_id: int):
    """
    Intenta descontar ingredientes usando PRC_DESCONTAR_INGREDIENTES (Módulo 3).
    Si el plato no tiene receta o la función Oracle no está disponible,
    hace fallback al descuento directo de products.stock (backward compat).
    Retorna True si usó ingredientes, False si usó fallback.
    """
    try:
        # Verificar si el plato tiene receta registrada
        has_recipe = db.execute(
            text("SELECT COUNT(*) FROM recipe_items WHERE product_id = :pid"),
            {"pid": product_id}
        ).scalar()

        if has_recipe and int(has_recipe) > 0:
            # Verificar stock de ingredientes ANTES de descontar
            stock_ok = db.execute(
                text("SELECT FN_VERIFICAR_STOCK_INGREDIENTES(:pid, :qty) FROM DUAL"),
                {"pid": product_id, "qty": quantity}
            ).scalar()

            if stock_ok != 1:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock de ingredientes insuficiente para el producto {product_id}"
                )

            # Descontar ingredientes según la receta
            db.execute(
                text("BEGIN PRC_DESCONTAR_INGREDIENTES(:pid, :qty, :sid); END;"),
                {"pid": product_id, "qty": quantity, "sid": sale_id}
            )
            return True
        else:
            return False  # Sin receta: usar fallback a products.stock

    except HTTPException:
        raise
    except Exception as e:
        print(f"[WARN] PRC_DESCONTAR_INGREDIENTES no disponible, usando fallback: {e}")
        return False


def _devolver_stock_ingredientes(db: Session, product_id: int, quantity: int, sale_id: int):
    """
    Devuelve ingredientes al inventario cuando se cancela una venta.
    Usa PRC_DEVOLVER_INGREDIENTES si el plato tiene receta.
    """
    try:
        has_recipe = db.execute(
            text("SELECT COUNT(*) FROM recipe_items WHERE product_id = :pid"),
            {"pid": product_id}
        ).scalar()

        if has_recipe and int(has_recipe) > 0:
            db.execute(
                text("BEGIN PRC_DEVOLVER_INGREDIENTES(:pid, :qty, :sid); END;"),
                {"pid": product_id, "qty": quantity, "sid": sale_id}
            )
            return True
    except Exception as e:
        print(f"[WARN] PRC_DEVOLVER_INGREDIENTES no disponible: {e}")
    return False


async def create_sale_service(
    db: Session,
    sale_data: SaleCreate,
    current_user=None,
    skip_tenant_check: bool = False
) -> Sale:
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    if not skip_tenant_check:
        assert_restaurant_access(db, sale_data.restaurant_id, current_user, "crear venta")

    if not sale_data.items or len(sale_data.items) == 0:
        raise HTTPException(status_code=400, detail="La venta debe tener al menos un producto")

    # Buscar sesión de caja abierta
    cash_session = db.query(CashSession).filter(
        CashSession.restaurant_id == sale_data.restaurant_id,
        CashSession.status == "open"
    ).first()

    if sale_data.sale_type == "Dine-in" and sale_data.table_number:
        occupied = db.query(Sale).filter(
            Sale.restaurant_id == sale_data.restaurant_id,
            Sale.table_number == sale_data.table_number,
            Sale.status.in_(["creada", "confirmada", "preparando", "lista"])
        ).first()
        if occupied:
            waiter_name = occupied.attendant_name or "otro mesero"
            raise HTTPException(
                status_code=400,
                detail=f"La mesa {sale_data.table_number} ya está siendo atendida por {waiter_name}"
            )

    subtotal = 0
    detail_rows = []

    # ── PESSIMISTIC LOCKING Y PREVENCIÓN DE DEADLOCKS ────────────────────────
    # Ordenar los items por product_id para garantizar un orden de bloqueo determinista
    sorted_items = sorted(sale_data.items, key=lambda x: x.product_id)

    for item in sorted_items:
        # Bloquear fila de producto de manera pesimista (FOR UPDATE)
        _products = db.query(Product).filter(
            Product.id == item.product_id,
            Product.restaurant_id == sale_data.restaurant_id,
            Product.active == True
        ).with_for_update().all()
        product = _products[0] if _products else None

        if not product:
            raise HTTPException(
                status_code=404,
                detail=f"Producto {item.product_id} no encontrado en este restaurante"
            )

        # ── VERIFICACIÓN DE STOCK (Módulo 3: primero ingredientes, luego producto) ──
        # FN_VERIFICAR_STOCK_INGREDIENTES: retorna 1=OK, 0=Sin stock
        # Es backward-compatible: retorna 1 si el plato no tiene receta
        try:
            stock_check = db.execute(
                text("SELECT FN_VERIFICAR_STOCK_INGREDIENTES(:p_product_id, :p_cantidad) FROM DUAL"),
                {"p_product_id": item.product_id, "p_cantidad": item.quantity},
            ).scalar()
        except Exception:
            # Fallback si la función Oracle no existe todavía
            stock_check = 1 if product.stock >= item.quantity else 0

        if stock_check != 1:
            raise HTTPException(
                status_code=400,
                detail=f"Stock insuficiente para {product.name}"
            )

        # ── SNAPSHOT DE COSTO Y MARGEN (Módulo 1) ────────────────────────────
        # Intentar obtener el costo real por receta; si no, usar cost_price manual
        try:
            real_cost = db.execute(
                text("SELECT FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
                {"pid": item.product_id}
            ).scalar()
            effective_cost = float(real_cost) if real_cost else float(product.cost_price or 0)
        except Exception:
            effective_cost = float(product.cost_price or 0)

        margin_pct_snap = _compute_margin_pct(product.price, effective_cost)

        line_total = product.price * item.quantity
        subtotal += line_total
        detail_rows.append({
            "product_id": product.id,
            "product_name": product.name,
            "quantity": item.quantity,
            "unit_price": product.price,
            "line_total": line_total,
            "cost_price_snapshot": effective_cost,
            "margin_pct_snapshot": margin_pct_snap,
            # Bandera interna: ¿usamos ingredientes para este item?
            "_use_ingredients": False,   # se determina después del flush
        })

    total = subtotal

    # Validar staff_id pertenece a este restaurante (evitar IDOR cross-tenant)
    attendant_name = sale_data.attendant_name
    if sale_data.staff_id:
        from app.models.staff_model import Staff
        staff_member = db.query(Staff).filter(
            Staff.id == sale_data.staff_id,
            Staff.restaurant_id == sale_data.restaurant_id,
            Staff.active == True
        ).first()
        if staff_member:
            attendant_name = staff_member.name
        else:
            raise HTTPException(
                status_code=400,
                detail="El staff_id indicado no pertenece a este restaurante o está inactivo."
            )

    new_sale = Sale(
        restaurant_id=sale_data.restaurant_id,
        user_id=current_user.id if current_user and not hasattr(current_user, "pin_hash") else None,
        cash_session_id=cash_session.id if cash_session else None,
        staff_id=sale_data.staff_id or (current_user.id if current_user and hasattr(current_user, "pin_hash") else None),
        invoice_number=_generate_invoice_number(sale_data.restaurant_id),
        sale_type=sale_data.sale_type,
        payment_method=sale_data.payments[0].payment_method if sale_data.payments else "pending",
        status="creada",
        stock_discounted=True,
        table_number=sale_data.table_number,
        attendant_name=attendant_name,
        customer_name=sale_data.customer_name,
        customer_phone=sale_data.customer_phone,
        delivery_address=sale_data.delivery_address,
        notes=sale_data.notes,
        subtotal=subtotal,
        total=total
    )

    # Normalizar payment_method al valor exacto que acepta el CHECK constraint de Oracle
    raw_pm = new_sale.payment_method.lower().strip() if new_sale.payment_method else "cash"
    new_sale.payment_method = PAYMENT_METHOD_MAP.get(raw_pm, raw_pm)

    db.add(new_sale)
    db.flush()  # Obtener new_sale.id sin commit

    # ── CREAR DETALLES + DESCONTAR STOCK ─────────────────────────────────────
    for row in detail_rows:
        detail = SaleDetail(
            sale_id=new_sale.id,
            product_id=row["product_id"],
            product_name=row["product_name"],
            quantity=row["quantity"],
            unit_price=row["unit_price"],
            line_total=row["line_total"],
            cost_price_snapshot=row["cost_price_snapshot"],
            margin_pct_snapshot=row["margin_pct_snapshot"],
        )
        db.add(detail)

        # ── Módulo 3: Descuento de ingredientes (REEMPLAZA PRC_AJUSTAR_STOCK) ──
        used_ingredients = _descontar_stock_ingredientes(
            db, row["product_id"], row["quantity"], new_sale.id
        )

        if not used_ingredients:
            # Fallback legacy: descontar directamente de products.stock
            # (para productos sin receta de ingredientes)
            _prods = db.query(Product).filter(
                Product.id == row["product_id"]
            ).with_for_update().all()
            if _prods:
                _prods[0].stock = max(0, _prods[0].stock - row["quantity"])

    # ── CREAR PAGOS con detalle completo (Módulo 4) ───────────────────────────
    for p in sale_data.payments:
        raw_pm_pay = p.payment_method.lower().strip()
        normalized_pm = PAYMENT_METHOD_MAP.get(raw_pm_pay, raw_pm_pay)

        payment = SalePayment(
            sale_id=new_sale.id,
            payment_method=normalized_pm,
            amount=p.amount,
            # Tarjeta
            card_last4=p.card_last4,
            card_brand=p.card_brand,
            card_type=p.card_type,
            bank_name=p.bank_name,
            auth_code=p.auth_code,
            terminal_id=p.terminal_id,
            # Transferencia
            transaction_ref=p.transaction_ref,
            sender_phone=p.sender_phone,
            # Efectivo
            cash_received=p.cash_received,
            cash_change=p.cash_change,
        )
        db.add(payment)

    db.commit()
    db.refresh(new_sale)

    await _broadcast_safe(sale_data.restaurant_id, {"type": "SALE_CREATED", "sale_id": new_sale.id})

    return new_sale


def open_cash_session_service(db: Session, data: CashOpenCreate, current_user):
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    assert_restaurant_access(db, data.restaurant_id, current_user, "abrir caja")

    # Ejecutar procedimiento Oracle para abrir caja
    try:
        db.execute(
            text("BEGIN PRC_ABRIR_CAJA(:p_restaurant_id, :p_opening_amount, :p_session_id); END;"),
            {
                "p_restaurant_id": data.restaurant_id,
                "p_opening_amount": data.opening_amount,
                "p_session_id": 0,
            },
        )
    except Exception:
        # Fallback: crear sesión directamente si el proc no está disponible
        new_session = CashSession(
            restaurant_id=data.restaurant_id,
            user_id=current_user.id if not hasattr(current_user, "pin_hash") else None,
            opening_amount=data.opening_amount,
            notes=data.notes,
            status="open"
        )
        db.add(new_session)
        db.commit()
        db.refresh(new_session)
        return new_session

    new_session = db.query(CashSession).filter(
        CashSession.restaurant_id == data.restaurant_id
    ).order_by(CashSession.id.desc()).first()
    return new_session


def close_cash_session_service(db: Session, cash_session_id: int, data: CashCloseCreate, current_user):
    session = db.query(CashSession).filter(
        CashSession.id == cash_session_id,
        CashSession.status == "open"
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="No hay caja abierta con ese ID")

    # ── AUTORIZACIÓN OBJECT-LEVEL ────────────────────────────────────────────
    assert_object_belongs_to_tenant(session, current_user, db, "sesión de caja")

    db.execute(
        text("BEGIN PRC_CERRAR_CAJA(:p_session_id, :p_closing_amount); END;"),
        {
            "p_session_id": cash_session_id,
            "p_closing_amount": data.closing_amount,
        },
    )
    db.refresh(session)
    return session


def get_current_cash_session_service(db: Session, restaurant_id: int, current_user):
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    assert_restaurant_access(db, restaurant_id, current_user, "consultar caja")

    return db.query(CashSession).filter(
        CashSession.restaurant_id == restaurant_id,
        CashSession.status == "open"
    ).first()


def get_sales_service(
    db: Session,
    restaurant_id: int,
    current_user,
    start_date=None,
    end_date=None,
    sale_type=None,
    payment_method=None,
    status=None,
    cash_session_id=None,
    customer_phone=None
):
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    assert_restaurant_access(db, restaurant_id, current_user, "listar ventas")

    query = db.query(Sale).options(
        joinedload(Sale.details),
        joinedload(Sale.payments)
    ).filter(Sale.restaurant_id == restaurant_id)

    if start_date:
        query = query.filter(Sale.created_at >= start_date)
    if end_date:
        query = query.filter(Sale.created_at <= end_date)
    if sale_type:
        query = query.filter(Sale.sale_type == sale_type)
    if payment_method:
        query = query.filter(Sale.payment_method == payment_method)
    if status:
        query = query.filter(Sale.status == status)
    if cash_session_id:
        query = query.filter(Sale.cash_session_id == cash_session_id)
    if customer_phone:
        query = query.filter(Sale.customer_phone == customer_phone)
    return query.order_by(Sale.created_at.desc()).all()


async def update_sale_status_service(db: Session, sale_id: int, status: str, current_user):
    # ── PESSIMISTIC LOCKING EN SALE ──────────────────────────────────────────
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    # ── AUTORIZACIÓN OBJECT-LEVEL ────────────────────────────────────────────
    assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    # ── STATE MACHINE ────────────────────────────────────────────────────────
    valid_transitions = {
        "creada": ["confirmada", "cancelada"],
        "confirmada": ["preparando", "lista", "cancelada"],
        "preparando": ["lista", "cancelada"],
        "lista": ["entregada", "cancelada"],
        "entregada": [],
        "cancelada": []
    }

    if status not in valid_transitions.get(sale.status, []):
        raise HTTPException(
            status_code=400,
            detail=f"Transición inválida: no se puede pasar de '{sale.status}' a '{status}'."
        )

    # ── CANCELACIÓN: devolver stock ───────────────────────────────────────────
    if status == "cancelada" and sale.stock_discounted:
        sorted_details = sorted(sale.details, key=lambda d: d.product_id)
        for detail in sorted_details:
            # Módulo 3: intentar devolver ingredientes primero
            devuelto = _devolver_stock_ingredientes(
                db, detail.product_id, detail.quantity, sale.id
            )
            if not devuelto:
                # Fallback legacy: devolver a products.stock
                _prods = db.query(Product).filter(
                    Product.id == detail.product_id,
                    Product.restaurant_id == sale.restaurant_id
                ).with_for_update().all()
                prod = _prods[0] if _prods else None
                if prod:
                    prod.stock += detail.quantity
        sale.stock_discounted = False

    elif status == "confirmada" and not sale.stock_discounted:
        sorted_details = sorted(sale.details, key=lambda d: d.product_id)
        for detail in sorted_details:
            _prods = db.query(Product).filter(
                Product.id == detail.product_id,
                Product.restaurant_id == sale.restaurant_id
            ).with_for_update().all()
            prod = _prods[0] if _prods else None
            if prod:
                if prod.stock < detail.quantity:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Stock insuficiente para {prod.name}"
                    )
                prod.stock -= detail.quantity
        sale.stock_discounted = True

    sale.status = status
    db.commit()

    await _broadcast_safe(sale.restaurant_id, {
        "type": "SALE_UPDATED",
        "sale_id": sale.id,
        "status": sale.status,
        "staff_id": sale.staff_id,
        "invoice_number": sale.invoice_number,
        "table_number": sale.table_number,
        "customer_name": sale.customer_name
    })

    return sale


def add_product_to_sale_service(db: Session, sale_id: int, product_id: int, quantity: int, current_user):
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    if sale.status in ["cancelada", "entregada"]:
        raise HTTPException(status_code=400, detail=f"No se puede modificar una venta {sale.status}")

    _products = db.query(Product).filter(
        Product.id == product_id,
        Product.restaurant_id == sale.restaurant_id,
        Product.active == True
    ).with_for_update().all()
    product = _products[0] if _products else None
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado en este restaurante")

    if product.stock < quantity:
        raise HTTPException(
            status_code=400,
            detail=f"Stock insuficiente para {product.name} (Stock actual: {product.stock})"
        )

    # Snapshot de costo al momento de agregar el producto
    effective_cost = float(product.cost_price or 0)
    margin_pct_snap = _compute_margin_pct(product.price, effective_cost)

    detail = SaleDetail(
        sale_id=sale.id,
        product_id=product.id,
        product_name=product.name,
        quantity=quantity,
        unit_price=product.price,
        line_total=product.price * quantity,
        cost_price_snapshot=effective_cost,
        margin_pct_snapshot=margin_pct_snap,
    )
    db.add(detail)
    product.stock -= quantity
    sale.subtotal += detail.line_total
    sale.total += detail.line_total
    db.commit()
    db.refresh(sale)
    return sale


def add_payment_to_sale_service(db: Session, sale_id: int, payments_data: AddPaymentRequest, current_user):
    sale = db.query(Sale).filter(Sale.id == sale_id).first()
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    current_paid = sum(p.amount for p in sale.payments)
    new_payments_total = sum(p.amount for p in payments_data.payments)

    if round(current_paid + new_payments_total, 2) > round(float(sale.total), 2):
        raise HTTPException(status_code=400, detail="El monto de pago excede el total de la orden")

    for p in payments_data.payments:
        normalized_pm = PAYMENT_METHOD_MAP.get(p.payment_method.lower().strip(), p.payment_method)
        payment = SalePayment(
            sale_id=sale.id,
            payment_method=normalized_pm,
            amount=p.amount,
            # Módulo 4: campos de detalle de transacción
            card_last4=p.card_last4,
            card_brand=p.card_brand,
            card_type=p.card_type,
            bank_name=p.bank_name,
            auth_code=p.auth_code,
            terminal_id=p.terminal_id,
            transaction_ref=p.transaction_ref,
            sender_phone=p.sender_phone,
            cash_received=p.cash_received,
            cash_change=p.cash_change,
        )
        db.add(payment)
    db.commit()
    db.refresh(sale)
    return sale