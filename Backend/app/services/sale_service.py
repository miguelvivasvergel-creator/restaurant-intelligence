from sqlalchemy.orm import Session, joinedload
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException
from typing import Optional
from starlette.concurrency import run_in_threadpool
import asyncio
import json
import logging
import random
import string

logger = logging.getLogger("app.services.sale_service")

from app.models.sale_model import Sale, SaleDetail, CashSession, SalePayment
from app.models.restaurant_model import Restaurant
from app.models.product_model import Product
from app.models.ingredient_model import Ingredient, RecipeItem, IngredientMovement
from app.models.customer_model import Customer
from app.models.user_model import User
from app.schemas.sale_schema import SaleCreate, CashOpenCreate, CashCloseCreate, AddPaymentRequest
from app.core.websocket_manager import manager
from app.core.tenant_policy import assert_restaurant_access, assert_object_belongs_to_tenant
# Motor de precios de productos configurables (Pilar 1 — universalidad). El cálculo
# vive en `pricing_engine` para testearlo aislado y reutilizarlo. Se conserva el
# nombre histórico `_compute_configurable_product_price` como alias porque es la
# API que consumen los tests de regresión y el resto de este servicio.
# SEGURIDAD (C1): jamás se confía en el precio enviado por el cliente; el motor lo
# reconstruye desde `modifiers_config` (servidor) + `selected_options`. Devuelve
# None si el producto no es configurable -> el llamador usa product.price.
from app.services.pricing_engine import compute_configurable_price as _compute_configurable_product_price
# Auditoría anti-fraude: registra quién canceló ventas y abrió/cerró caja.
# log_event jamás propaga errores (la operación principal nunca se rompe).
from app.services.audit_service import (
    log_event,
    ACTION_SALE_CANCELLED,
    ACTION_CASH_OPENED,
    ACTION_CASH_CLOSED,
)
from app.core.fiscal import format_fiscal_number
from app.services.inventory_service import registrar_alertas_stock, resolver_alertas_si_repuesto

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
        logger.warning(f"Error broadcasting a restaurante {restaurant_id}: {e}")



def _build_payments(sale_id: int, payments: list, saldo_pendiente: float) -> list:
    """
    Construye y valida los SalePayment de una venta (antes TRG_VALIDATE_PAYMENT_DETAIL).

    - Normaliza el método (efectivo→cash, tarjeta→card, ...).
    - Efectivo: si el monto supera el saldo (la cajera digitó lo que le
      entregaron), se registra como pagado solo el saldo y el resto queda en
      cash_received / cash_change. Así ingresos y arqueo de caja no se inflan.
    - Otros métodos: un pago mayor al saldo se rechaza (no hay "cambio" en
      una tarjeta o transferencia).
    - Limpia datos: last4 solo dígitos, marca en Title Case, teléfono solo
      dígitos (Nequi/DaviPlata), referencia de transferencia en mayúsculas.
    """
    import re

    TOL = 0.01
    restante = round(float(saldo_pendiente), 2)
    result = []

    for p in payments:
        raw = (p.payment_method or "").lower().strip()
        method = PAYMENT_METHOD_MAP.get(raw, raw)
        amount = round(float(p.amount), 2)
        cash_received = p.cash_received
        cash_change = p.cash_change

        if amount > restante + TOL:
            if method != "cash":
                raise HTTPException(
                    status_code=400,
                    detail=f"El pago con {method} (${amount:,.0f}) excede el saldo pendiente (${restante:,.0f}).",
                )
            cash_received = cash_received if cash_received is not None else amount
            amount = restante

        if amount <= 0:
            continue  # la venta ya quedó cubierta; no se registra un pago en cero

        if method == "cash":
            if cash_received is not None and float(cash_received) + TOL < amount:
                raise HTTPException(
                    status_code=400,
                    detail=f"El efectivo recibido (${float(cash_received):,.0f}) es menor al monto cobrado (${amount:,.0f}).",
                )
            if cash_received is not None:
                cash_change = round(float(cash_received) - amount, 2)

        card_last4 = p.card_last4
        if card_last4 is not None and not re.fullmatch(r"\d{4}", card_last4):
            raise HTTPException(status_code=400, detail="card_last4 debe ser exactamente 4 dígitos.")

        sender_phone = re.sub(r"\D", "", p.sender_phone) if p.sender_phone else p.sender_phone
        transaction_ref = p.transaction_ref.strip().upper() if p.transaction_ref else p.transaction_ref

        result.append(SalePayment(
            sale_id=sale_id,
            payment_method=method,
            amount=amount,
            card_last4=card_last4,
            card_brand=p.card_brand.strip().title() if p.card_brand else p.card_brand,
            card_type=p.card_type.strip().lower() if p.card_type else p.card_type,
            bank_name=p.bank_name,
            auth_code=p.auth_code,
            terminal_id=p.terminal_id,
            transaction_ref=transaction_ref,
            sender_phone=sender_phone,
            cash_received=cash_received,
            cash_change=cash_change,
        ))
        restante = round(restante - amount, 2)

    return result


def _generate_invoice_number(restaurant_id: int):
    timestamp = datetime.now().strftime("%Y%m%d%H%M")
    random_str = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"INV-{restaurant_id}-{timestamp}-{random_str}"


def _compute_margin_pct(price: float, cost: float) -> float | None:
    """Calcula el margen % al momento de la venta para el snapshot."""
    if price and cost and float(price) > 0 and float(cost) > 0:
        return round(((float(price) - float(cost)) / float(price)) * 100, 2)
    return None


_QTY_STEP = Decimal("0.0001")  # misma escala que Numeric(12, 4) en ingredientes


def _qty(value) -> Decimal:
    """Cuantiza una cantidad de inventario a 4 decimales (una sola vez)."""
    return Decimal(str(value)).quantize(_QTY_STEP, rounding=ROUND_HALF_UP)


def _plan_pizza(selected_options, modifiers_config, scale_factor) -> Optional[list]:
    """
    Interpreta las opciones de una pizza armable SIN tocar la BD.

    Devuelve una lista de (product_id, factor) donde factor es la porción de
    la receta de ese producto que consume UNA pizza:
      - sabor:     slice_count / total_slices * scale_factor
      - adicional: 1
    Devuelve None si la línea no es una pizza armable o si el JSON es
    inválido; en ese caso el llamador descuenta la receta base del producto.
    Es una función pura a propósito: si falla, no deja nada a medias.
    """
    if not selected_options or not modifiers_config:
        return None
    try:
        opts = json.loads(selected_options) if isinstance(selected_options, str) else selected_options
        cfg = json.loads(modifiers_config) if isinstance(modifiers_config, str) else modifiers_config
        if not isinstance(opts, dict) or not isinstance(cfg, dict):
            return None

        slice_assignments = opts.get("slice_assignments") or {}
        extras_assignments = opts.get("extras_assignments") or {}
        if not slice_assignments and not extras_assignments:
            return None

        total_slices = Decimal(str(cfg.get("slice_count", 8)))
        if total_slices <= 0:
            raise ValueError("slice_count debe ser mayor a 0")
        scale = Decimal(str(scale_factor or 1))

        plan = []
        for info in slice_assignments.values():
            flavor_id = info.get("product_id")
            slices = Decimal(str(info.get("slice_count", 0)))
            if flavor_id and slices > 0:
                plan.append((int(flavor_id), slices / total_slices * scale))
        # Extras solos también son pizza: nunca se suma la receta base.
        for info in extras_assignments.values():
            extra_id = info.get("product_id")
            if extra_id:
                plan.append((int(extra_id), Decimal(1)))
        return plan
    except (ValueError, TypeError, AttributeError, ArithmeticError) as e:
        logger.warning(f"Opciones de pizza inválidas; se usa la receta base: {e}")
        return None


def _descontar_stock_ingredientes(db: Session, detail_rows: list, sale_id: int, restaurant_id: int):
    """
    Descuenta ingredientes del inventario de forma consolidada.

    - Todo lo que viene del cliente (sabores y adicionales de la pizza) se
      valida contra `restaurant_id`: un restaurante nunca descuenta inventario
      de otro.
    - Productos y recetas se cargan en lote (sin N+1 bajo bloqueo).
    - Los ingredientes se bloquean UNA vez, por ID ascendente (mismo orden que
      la reversión y el restock) para no generar deadlocks.
    - Cada cantidad se cuantiza una sola vez y el mismo valor va al stock y al
      movimiento, así la cancelación devuelve exactamente lo descontado.
    No hace commit.
    """
    product_ids = {row["product_id"] for row in detail_rows}
    products = {
        p.id: p for p in db.query(Product).filter(
            Product.id.in_(product_ids),
            Product.restaurant_id == restaurant_id,
        ).all()
    }

    # 1. Qué recetas consume cada línea: [(product_id, factor_por_unidad)]
    lineas = []
    for row in detail_rows:
        product = products.get(row["product_id"])
        if product is None:
            raise HTTPException(
                status_code=404,
                detail=f"Producto {row['product_id']} no encontrado en este restaurante",
            )
        plan = _plan_pizza(row.get("selected_options"), product.modifiers_config, product.scale_factor)
        lineas.append((product.id, Decimal(row["quantity"]), plan))

    # 2. Sabores/adicionales: deben ser productos de ESTE restaurante.
    componentes = {pid for _, _, plan in lineas if plan for pid, _ in plan}
    if componentes:
        validos = {
            pid for (pid,) in db.query(Product.id).filter(
                Product.id.in_(componentes),
                Product.restaurant_id == restaurant_id,
            ).all()
        }
        ajenos = componentes - validos
        if ajenos:
            raise HTTPException(
                status_code=400,
                detail=f"Sabores o adicionales no válidos para este restaurante: {sorted(ajenos)}",
            )

    # 3. Recetas en lote.
    receta_ids = componentes | {pid for pid, _, plan in lineas if plan is None}
    recetas: dict[int, list] = {}
    for ri in db.query(RecipeItem).filter(RecipeItem.product_id.in_(receta_ids)).all():
        recetas.setdefault(ri.product_id, []).append(ri)

    ingredient_reqs: dict[int, Decimal] = {}

    def _sumar(pid: int, factor: Decimal) -> None:
        for ri in recetas.get(pid, []):
            qty = Decimal(ri.quantity_needed) * factor
            ingredient_reqs[ri.ingredient_id] = ingredient_reqs.get(ri.ingredient_id, Decimal(0)) + qty

    for product_id, quantity, plan in lineas:
        if plan is None:
            if not recetas.get(product_id):
                raise HTTPException(
                    status_code=400,
                    detail=f"El producto {product_id} no tiene receta configurada. "
                           "Todos los productos deben tener receta para poder venderse."
                )
            _sumar(product_id, quantity)
        else:
            for comp_id, factor in plan:
                _sumar(comp_id, factor * quantity)

    if not ingredient_reqs:
        return

    # 4. Bloqueo único y ordenado de ingredientes de ESTE restaurante.
    sorted_ids = sorted(ingredient_reqs)
    ing_map = {
        ing.id: ing for ing in db.query(Ingredient).filter(
            Ingredient.id.in_(sorted_ids),
            Ingredient.restaurant_id == restaurant_id,
            Ingredient.active == True,  # noqa: E712
        ).order_by(Ingredient.id).with_for_update().all()
    }

    now = datetime.utcnow()
    movements = []
    for ing_id in sorted_ids:
        ingredient = ing_map.get(ing_id)
        if not ingredient:
            raise HTTPException(status_code=400, detail=f"Ingrediente ID {ing_id} no encontrado o inactivo")

        if not ingredient.track_inventory:
            continue

        qty_needed = _qty(ingredient_reqs[ing_id])
        if qty_needed <= 0:
            continue
        qty_before = Decimal(ingredient.stock_qty or 0)
        qty_after = qty_before - qty_needed

        if qty_after < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Ingrediente '{ingredient.name}' insuficiente. "
                       f"Disponible: {qty_before:f} {ingredient.unit}, "
                       f"Necesario: {qty_needed:f} {ingredient.unit}"
            )

        ingredient.stock_qty = qty_after
        ingredient.last_updated = now
        registrar_alertas_stock(db, ingredient, float(qty_before), float(qty_after))

        movements.append(
            IngredientMovement(
                restaurant_id=restaurant_id,
                ingredient_id=ingredient.id,
                sale_id=sale_id,
                movement_type='VENTA',
                quantity_delta=-qty_needed,
                qty_before=qty_before,
                qty_after=qty_after,
                unit_cost=ingredient.cost_per_unit,
                notes="Descuento venta consolidada"
            )
        )

    db.add_all(movements)


def _revertir_stock_venta(db: Session, sale: Sale, is_merma: bool = False) -> None:
    """
    Revierte el inventario de una venta cancelada usando el libro de
    movimientos (ingredient_movements) como única fuente de verdad.

    Por qué así y no recalculando recetas: lo que se devuelve es EXACTAMENTE
    lo que se descontó (pizzas por fracción, extras, scale_factor, productos
    agregados después con add_product...). Si la receta cambió entre la venta
    y la cancelación, el resultado sigue siendo correcto.

    - is_merma=False → DEVOLUCION: el stock vuelve al inventario.
    - is_merma=True  → MERMA: el insumo ya se usó en cocina; el stock NO
      vuelve. Se deja un movimiento con delta 0 y la cantidad perdida en la
      nota, para que el reporte de mermas la vea.

    Bloquea los ingredientes por ID ascendente (mismo orden que el descuento)
    para no generar deadlocks con ventas concurrentes. No hace commit.
    """
    from sqlalchemy import func

    rows = db.query(
        IngredientMovement.ingredient_id,
        func.sum(IngredientMovement.quantity_delta),
    ).filter(
        IngredientMovement.sale_id == sale.id,
        IngredientMovement.movement_type.in_(["VENTA", "DEVOLUCION"]),
    ).group_by(IngredientMovement.ingredient_id).all()

    # Neto consumido por ingrediente (VENTA es negativo; DEVOLUCION positivo).
    consumido = {ing_id: -Decimal(total) for ing_id, total in rows if total is not None and Decimal(total) < 0}

    if not consumido:
        logger.warning(
            f"Venta {sale.id} marcada con stock descontado pero sin movimientos "
            "VENTA pendientes; no hay inventario que revertir."
        )
        return

    ids = sorted(consumido)
    ingredientes = db.query(Ingredient).filter(
        Ingredient.id.in_(ids),
        Ingredient.restaurant_id == sale.restaurant_id,
    ).order_by(Ingredient.id).with_for_update().all()

    for ingredient in ingredientes:
        qty = consumido[ingredient.id]
        qty_before = Decimal(ingredient.stock_qty or 0)
        if is_merma:
            qty_after = qty_before
            movement_type, delta = "MERMA", 0
            notes = f"Merma por cancelación en cocina: {qty:g} {ingredient.unit}"
        else:
            qty_after = qty_before + qty
            movement_type, delta = "DEVOLUCION", qty
            notes = "Devolución por cancelación"
            ingredient.stock_qty = qty_after
            ingredient.last_updated = datetime.utcnow()
            resolver_alertas_si_repuesto(db, ingredient)

        db.add(IngredientMovement(
            restaurant_id=sale.restaurant_id,
            ingredient_id=ingredient.id,
            sale_id=sale.id,
            movement_type=movement_type,
            quantity_delta=delta,
            qty_before=qty_before,
            qty_after=qty_after,
            unit_cost=ingredient.cost_per_unit,
            notes=notes,
        ))


def _detail_rows_from_sale(sale: Sale) -> list:
    """Convierte los detalles guardados al formato que espera _descontar_stock_ingredientes."""
    return [
        {
            "product_id": d.product_id,
            "quantity": d.quantity,
            "selected_options": d.selected_options,
        }
        for d in sale.details
    ]


def _set_lock_timeout(db: Session) -> None:
    """
    Limita a 3 s la espera por un bloqueo de fila (FOR UPDATE) en ESTA
    transacción. Sin esto, una fila bloqueada por una transacción colgada
    deja la petición esperando hasta el timeout de Gunicorn.
    SET LOCAL solo dura hasta el commit/rollback, así que no contamina la
    conexión del pool (compatible con el pooler de Neon en modo transacción).
    El error resultante (55P03) se traduce a HTTP 409 en main.py.
    """
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SET LOCAL lock_timeout = '3000ms'"))


# ─────────────────────────────────────────────────────────────────────────────
# SERVICIOS ASYNC: la BD corre en el threadpool, el event loop solo hace I/O
# ─────────────────────────────────────────────────────────────────────────────
# La sesión de SQLAlchemy es síncrona y estas transacciones toman FOR UPDATE con
# lock_timeout de 3 s. Si corrieran directo dentro de `async def`, una fila
# ocupada congelaría TODO el worker (demás peticiones y WebSockets) mientras
# espera. Por eso cada servicio async delega el trabajo de BD a una función
# síncrona (`_..._sync`) vía run_in_threadpool, y en el loop solo queda el
# broadcast/WhatsApp. La sesión nunca se usa desde dos hilos a la vez: la
# corrutina espera a que el hilo termine antes de volver a tocarla.

# Referencias a tareas fire-and-forget (sin esto el GC puede cancelarlas).
_background_tasks: set = set()


def _fire_and_forget(coro) -> None:
    task = asyncio.create_task(coro)
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)


async def create_sale_service(
    db: Session,
    sale_data: SaleCreate,
    current_user=None,
    skip_tenant_check: bool = False
) -> Sale:
    new_sale = await run_in_threadpool(
        _create_sale_sync, db, sale_data, current_user, skip_tenant_check
    )
    await _broadcast_safe(sale_data.restaurant_id, {
        "type": "SALE_CREATED",
        "sale_id": new_sale.id,
        "payment_method": new_sale.payment_method
    })
    return new_sale


def _create_sale_sync(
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

    _set_lock_timeout(db)

    # Buscar sesión de caja abierta.
    # M4 (anti-TOCTOU): se bloquea la sesión de caja con FOR UPDATE para serializar
    # la creación concurrente de ventas del mismo restaurante. Esto hace fiable la
    # verificación de mesa ocupada de abajo (evita doble reserva de la misma mesa).
    _cash_sessions = db.query(CashSession).filter(
        CashSession.restaurant_id == sale_data.restaurant_id,
        CashSession.status == "open"
    ).with_for_update().all()
    cash_session = _cash_sessions[0] if _cash_sessions else None

    if not cash_session:
        raise HTTPException(
            status_code=400,
            detail="El restaurante está cerrado en este momento (no hay turno de caja activo)."
        )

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

        # ── VERIFICACIÓN DE STOCK: basada en ingredientes de la receta ──
        # Se valida que el producto tenga receta y que haya materia prima suficiente.
        # La verificación detallada y descuento se hace después del flush (ver abajo).

        # ── SNAPSHOT DE COSTO Y MARGEN (Módulo 1) ────────────────────────────
        effective_cost = float(product.cost_price or 0)

        margin_pct_snap = _compute_margin_pct(product.price, effective_cost)

        # ── PRECIO UNITARIO AUTORITATIVO (C1: anti-manipulación) ─────────────
        # NUNCA se confía en `custom_unit_price` del cliente. Para productos
        # configurables (Pizza Builder) el precio se reconstruye en el servidor
        # desde modifiers_config + selected_options. Para el resto, se usa el
        # precio del producto en BD.
        server_price = _compute_configurable_product_price(product, item.selected_options)
        if server_price is not None:
            unit_price = server_price
        else:
            unit_price = float(product.price)

        line_total = round(unit_price * item.quantity, 2)
        subtotal = round(subtotal + line_total, 2)
        detail_rows.append({
            "product_id": product.id,
            "product_name": product.name,
            "quantity": item.quantity,
            "unit_price": unit_price,
            "line_total": line_total,
            "cost_price_snapshot": effective_cost,
            "margin_pct_snapshot": margin_pct_snap,
            "selected_options": item.selected_options,
            "options_summary": item.options_summary,
            # Bandera interna: ¿usamos ingredientes para este item?
            "_use_ingredients": False,   # se determina después del flush
        })

    delivery_fee = round(float(getattr(sale_data, "delivery_fee", 0.0) or 0.0), 2)
    total = round(subtotal + delivery_fee, 2)

    # Determinar si se descuenta stock de inmediato
    discount_stock_now = True
    payment_proof = getattr(sale_data, "payment_proof", None)
    
    # Si el metodo de pago principal es transferencia o alguno de los pagos lo es, y se incluye comprobante
    has_transfer_payment = (
        (sale_data.payment_method and sale_data.payment_method.lower().strip() == "transfer") or
        any(getattr(p, "payment_method", "").lower().strip() == "transfer" for p in getattr(sale_data, "payments", []))
    )
    if has_transfer_payment and payment_proof:
        discount_stock_now = False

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
    # ── LOGICA DE CLIENTES (CRM) ───────────────────────────────────────────────
    customer_id = None
    if sale_data.customer_phone:
        customer = db.query(Customer).filter(
            Customer.restaurant_id == sale_data.restaurant_id,
            Customer.phone == sale_data.customer_phone
        ).first()

        if customer:
            # Update existing customer
            customer.total_orders += 1
            customer.total_spent += total
            customer.last_visit = datetime.utcnow()
            # Update name if provided and it's different
            if sale_data.customer_name and sale_data.customer_name != customer.name:
                customer.name = sale_data.customer_name
            
            # Update status based on orders
            if customer.total_orders > 10:
                customer.status = "VIP"
            elif customer.total_orders > 3:
                customer.status = "Frecuente"
            
            customer_id = customer.id
        else:
            # Create new customer
            new_customer = Customer(
                restaurant_id=sale_data.restaurant_id,
                name=sale_data.customer_name or "Cliente Generico",
                phone=sale_data.customer_phone,
                total_orders=1,
                total_spent=total,
                last_visit=datetime.utcnow(),
                status="Nuevo"
            )
            db.add(new_customer)
            db.flush() # Get new_customer.id
            customer_id = new_customer.id


    # ── CONSECUTIVO FISCAL (documento equivalente POS — DIAN) ────────────────
    # Numeración consecutiva por restaurante, tomada bajo FOR UPDATE para que
    # dos ventas simultáneas jamás repitan número. La contención es nula: la
    # transacción ya serializa por restaurante con el lock de la caja (M4).
    # La consulta con FOR UPDATE va FUERA del try: en Postgres un error de BD
    # tragado deja la transacción abortada y el INSERT de la venta fallaría
    # después con un error confuso. Solo el formateo (sin BD) es tolerante.
    fiscal_number = None
    _rests = db.query(Restaurant).filter(
        Restaurant.id == sale_data.restaurant_id
    ).with_for_update().all()
    _rest = _rests[0] if _rests else None
    if _rest is not None:
        _seq = int(getattr(_rest, "next_fiscal_number", None) or 1)
        try:
            fiscal_number = format_fiscal_number(
                getattr(_rest, "invoice_prefix", None), _seq
            )
            _rest.next_fiscal_number = _seq + 1
        except Exception as _fiscal_err:
            logger.warning(f"No se pudo asignar consecutivo fiscal: {_fiscal_err}")

    new_sale = Sale(
        restaurant_id=sale_data.restaurant_id,
        user_id=current_user.id if current_user and not hasattr(current_user, "pin_hash") else None,
        cash_session_id=cash_session.id if cash_session else None,
        staff_id=sale_data.staff_id or (current_user.id if current_user and hasattr(current_user, "pin_hash") else None),
        invoice_number=_generate_invoice_number(sale_data.restaurant_id),
        fiscal_number=fiscal_number,
        sale_type=sale_data.sale_type,
        payment_method=sale_data.payment_method or (sale_data.payments[0].payment_method if sale_data.payments else "pending"),
        status="creada",
        stock_discounted=discount_stock_now,
        table_number=sale_data.table_number,
        attendant_name=attendant_name,
        customer_id=customer_id,
        customer_name=sale_data.customer_name,
        customer_phone=sale_data.customer_phone,
        delivery_address=sale_data.delivery_address,
        payment_proof=payment_proof,
        delivery_fee=delivery_fee,
        notes=sale_data.notes,
        subtotal=subtotal,
        total=total
    )

    # Normalizar payment_method al valor canónico (cash/card/transfer/nequi/daviplata)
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
            selected_options=row.get("selected_options"),
            options_summary=row.get("options_summary"),
        )
        db.add(detail)

    if discount_stock_now:
        _descontar_stock_ingredientes(db, detail_rows, new_sale.id, sale_data.restaurant_id)

    # ── CREAR PAGOS con detalle completo (Módulo 4) ───────────────────────────
    db.add_all(_build_payments(new_sale.id, sale_data.payments, total))

    db.commit()
    db.refresh(new_sale)
    return new_sale


def open_cash_session_service(db: Session, data: CashOpenCreate, current_user):
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    assert_restaurant_access(db, data.restaurant_id, current_user, "abrir caja")

    # Crear sesión directamente (la BD garantiza unicidad para status='open')
    new_session = CashSession(
        restaurant_id=data.restaurant_id,
        user_id=current_user.id if not hasattr(current_user, "pin_hash") else None,
        staff_id=current_user.id if hasattr(current_user, "pin_hash") else None,
        opening_amount=data.opening_amount,
        notes=data.notes,
        status="open"
    )
    db.add(new_session)
    
    try:
        db.commit()
        db.refresh(new_session)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Ya existe una caja abierta para este restaurante. Por favor, actualiza la página."
        )

    log_event(
        db, data.restaurant_id, ACTION_CASH_OPENED, actor=current_user,
        entity="caja", entity_id=new_session.id,
        detail=f"Apertura de caja con base ${float(data.opening_amount):,.0f}",
    )
    return new_session


def _efectivo_esperado_en_caja(session: CashSession, sales: list) -> float:
    """
    Efectivo que DEBERÍA haber en el cajón (antes PKG_CAJA.FN_TOTAL_ESPERADO_CAJA):
    base inicial + pagos en efectivo de las ventas no canceladas de la sesión,
    menos el domicilio de las ventas delivery (se le paga al domiciliario).
    """
    esperado = float(session.opening_amount or 0)
    for s in sales:
        efectivo = sum(
            float(p.amount or 0) for p in s.payments
            if (p.payment_method or "").lower() in ("cash", "efectivo")
        )
        if s.sale_type == "delivery" and efectivo > 0:
            efectivo -= min(float(s.delivery_fee or 0), efectivo)
        esperado += efectivo
    return round(esperado, 2)


def close_cash_session_service(db: Session, cash_session_id: int, data: CashCloseCreate, current_user):
    _set_lock_timeout(db)

    # FOR UPDATE: create_sale bloquea esta misma fila, así que mientras se
    # cierra la caja no puede entrar una venta nueva a la sesión.
    _sessions = db.query(CashSession).filter(
        CashSession.id == cash_session_id,
        CashSession.status == "open"
    ).with_for_update().all()
    session = _sessions[0] if _sessions else None
    if not session:
        raise HTTPException(status_code=404, detail="No hay caja abierta con ese ID")

    # ── AUTORIZACIÓN OBJECT-LEVEL ────────────────────────────────────────────
    assert_object_belongs_to_tenant(session, current_user, db, "sesión de caja")

    # ── VALIDACIÓN DE VENTAS POR COBRAR ──────────────────────────────────────
    # Evitar cerrar caja si hay ventas (que no estén canceladas) sin el pago completo
    sales_in_session = db.query(Sale).options(joinedload(Sale.payments)).filter(
        Sale.cash_session_id == cash_session_id,
        Sale.status != "cancelada"
    ).all()

    unpaid_invoices = []
    for s in sales_in_session:
        total_paid = sum(float(p.amount) for p in s.payments)
        if round(total_paid, 2) < round(float(s.total), 2):
            unpaid_invoices.append(s.invoice_number)

    if unpaid_invoices:
        raise HTTPException(
            status_code=400,
            detail=f"No se puede cerrar la caja. Hay órdenes sin cobrar en su totalidad: {', '.join(unpaid_invoices)}"
        )

    esperado = _efectivo_esperado_en_caja(session, sales_in_session)
    declarado = float(data.closing_amount)
    diferencia = round(declarado - esperado, 2)

    session.closed_at = datetime.utcnow()
    session.status = "closed"
    session.closing_amount = data.closing_amount

    # Auditoría atómica con el cierre: el dueño ve el descuadre (sobrante o
    # faltante) sin tener que recalcularlo a mano.
    log_event(
        db, session.restaurant_id, ACTION_CASH_CLOSED, actor=current_user,
        entity="caja", entity_id=session.id,
        detail=(
            f"Cierre de caja #{session.id} | base ${float(session.opening_amount or 0):,.0f} | "
            f"esperado ${esperado:,.0f} | declarado ${declarado:,.0f} | "
            f"diferencia ${diferencia:,.0f}"
        ),
        commit=False,
    )
    db.commit()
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
    customer_phone=None,
    staff_id=None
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
        query = query.filter(Sale.created_at < end_date)
    if sale_type:
        query = query.filter(Sale.sale_type == sale_type)
    if payment_method:
        query = query.filter(Sale.payment_method == payment_method)
    if status:
        if "," in status:
            statuses = [s.strip() for s in status.split(",")]
            query = query.filter(Sale.status.in_(statuses))
        else:
            query = query.filter(Sale.status == status)
    if cash_session_id:
        query = query.filter(Sale.cash_session_id == cash_session_id)
    if customer_phone:
        query = query.filter(Sale.customer_phone == customer_phone)
    if staff_id:
        query = query.filter(Sale.staff_id == staff_id)
    return query.order_by(Sale.created_at.desc()).all()


async def update_sale_status_service(db: Session, sale_id: int, status: str, current_user, background_tasks=None, skip_tenant_check: bool = False):
    sale = await run_in_threadpool(
        _update_sale_status_sync, db, sale_id, status, current_user, background_tasks, skip_tenant_check
    )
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


def _update_sale_status_sync(db: Session, sale_id: int, status: str, current_user, background_tasks=None, skip_tenant_check: bool = False) -> Sale:
    _set_lock_timeout(db)

    # ── PESSIMISTIC LOCKING EN SALE ──────────────────────────────────────────
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    # ── AUTORIZACIÓN OBJECT-LEVEL ────────────────────────────────────────────
    if not skip_tenant_check:
        assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    # ── STATE MACHINE ────────────────────────────────────────────────────────
    valid_transitions = {
        "creada": ["confirmada", "cancelada"],
        "confirmada": ["preparando", "lista", "cancelada"],
        "preparando": ["lista", "cancelada"],
        "lista": ["entregada", "cancelada", "despachada"],
        "despachada": ["entregada", "cancelada"],
        "entregada": [],
        "cancelada": []
    }

    if status not in valid_transitions.get(sale.status, []):
        raise HTTPException(
            status_code=400,
            detail=f"Transición inválida: no se puede pasar de '{sale.status}' a '{status}'."
        )

    # ── CANCELACIÓN: devolver ingredientes al inventario o registrar merma ──────────
    if status == "cancelada":
        # Bloquear si la orden ya avanzó y el usuario no es admin/owner
        if sale.status in ["preparando", "lista"]:
            user_role = getattr(current_user, "role", "").lower() if current_user else ""
            if user_role not in ["admin", "administrador", "owner"]:
                raise HTTPException(
                    status_code=403, 
                    detail="Solo un administrador puede cancelar una orden que ya está en cocina o terminada."
                )
            
        if sale.stock_discounted:
            # Ya en cocina (preparando/lista) → el insumo se perdió: MERMA.
            # Antes de cocina → el insumo vuelve al inventario: DEVOLUCION.
            is_merma = sale.status in ["preparando", "lista"]
            _revertir_stock_venta(db, sale, is_merma=is_merma)
            sale.stock_discounted = False

        # ── CRM (A3): revertir los acumulados del cliente para no inflar stats ──
        # Al crear la venta se incrementó total_orders/total_spent; al cancelar
        # debe deshacerse para mantener la coherencia del CRM.
        if sale.customer_id:
            customer = db.query(Customer).filter(
                Customer.id == sale.customer_id,
                Customer.restaurant_id == sale.restaurant_id
            ).first()
            if customer:
                customer.total_orders = max(0, (customer.total_orders or 0) - 1)
                customer.total_spent = max(0.0, round(float(customer.total_spent or 0) - float(sale.total), 2))
                # Recalcular el estado según el nuevo número de órdenes
                if customer.total_orders > 10:
                    customer.status = "VIP"
                elif customer.total_orders > 3:
                    customer.status = "Frecuente"
                elif customer.total_orders > 0:
                    customer.status = "Nuevo"

    elif status == "confirmada" and not sale.stock_discounted:
        # Pedido por transferencia (WhatsApp/QR): el stock se descuenta al
        # validar el pago. Un solo llamado consolidado, igual que en create_sale.
        _descontar_stock_ingredientes(
            db, _detail_rows_from_sale(sale), sale.id, sale.restaurant_id
        )
        sale.stock_discounted = True

    old_status = sale.status
    sale.status = status

    # Auditoría: las cancelaciones son el evento anti-fraude #1 (atómico con
    # la transacción de cancelación: si esto se revierte, el evento también).
    if status == "cancelada":
        log_event(
            db,
            sale.restaurant_id,
            ACTION_SALE_CANCELLED,
            actor=current_user,
            entity="venta",
            entity_id=sale.id,
            detail=(
                f"Factura {sale.invoice_number} cancelada | total ${float(sale.total):,.0f} | "
                f"estado previo '{old_status}'"
            ),
            commit=False,
        )

    db.commit()

    # Si pasa a confirmada, avisar por WhatsApp al cliente que ya está en cocina
    if old_status == "creada" and status == "confirmada" and sale.customer_phone and background_tasks:
        from app.services.whatsapp_service import send_whatsapp_message
        wa_token, wa_phone_id = _whatsapp_credentials(
            db.query(Restaurant).filter(Restaurant.id == sale.restaurant_id).first()
        )
        msg = (
            f"✅ *¡Pago Confirmado!*\n\n"
            f"Hemos validado exitosamente el pago de tu pedido *{sale.invoice_number}*.\n"
            f"Tu comida acaba de pasar a cocina 🧑‍🍳 y se empezará a preparar en este instante. "
            f"¡Te avisaremos apenas vaya en camino! 🛵💨"
        )
        background_tasks.add_task(
            send_whatsapp_message, 
            sale.customer_phone, 
            msg,
            wa_token,
            wa_phone_id,
        )

    # Si la orden cambia a 'lista' y es 'delivery', notificar al domiciliario
    if status == "lista" and sale.sale_type == "delivery" and background_tasks:
        from app.core.webhooks import trigger_delivery_notification_webhook
        details_list = [
            {"product_name": d.product_name, "quantity": d.quantity}
            for d in sale.details
        ]
        sale_payload = {
            "invoice_number": sale.invoice_number,
            "customer_name": sale.customer_name,
            "customer_phone": sale.customer_phone,
            "delivery_address": sale.delivery_address,
            "delivery_fee": float(sale.delivery_fee),
            "total": float(sale.total),
            "details": details_list
        }
        trigger_delivery_notification_webhook(background_tasks, sale_payload)

    return sale


def add_product_to_sale_service(db: Session, sale_id: int, product_id: int, quantity: int, current_user):
    _set_lock_timeout(db)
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

    # Snapshot de costo al momento de agregar el producto (Fase 2 Postgres)
    from app.services.product_service import calcular_costo_real_plato
    real_cost = calcular_costo_real_plato(db, product_id)
    effective_cost = real_cost if real_cost > 0 else float(product.cost_price or 0)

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

    # Descontar ingredientes solo si la venta ya descontó su stock. Si aún no
    # (pedido por transferencia sin validar), se descontará al confirmarla
    # junto con el resto de detalles; descontar aquí lo haría dos veces.
    if sale.stock_discounted:
        _descontar_stock_ingredientes(
            db,
            [{"product_id": product.id, "quantity": quantity, "selected_options": None}],
            sale.id,
            sale.restaurant_id,
        )

    sale.subtotal += detail.line_total
    sale.total += detail.line_total
    db.commit()
    db.refresh(sale)
    return sale


def add_payment_to_sale_service(db: Session, sale_id: int, payments_data: AddPaymentRequest, current_user):
    _set_lock_timeout(db)
    # FOR UPDATE: dos cobros simultáneos sobre la misma venta no pueden
    # superar el total (sin el lock ambos leían el mismo "ya pagado").
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    if sale.status == "cancelada":
        raise HTTPException(status_code=400, detail="No se pueden registrar pagos en una venta cancelada")

    current_paid = sum(float(p.amount) for p in sale.payments)
    saldo = round(float(sale.total) - current_paid, 2)
    if saldo <= 0:
        raise HTTPException(status_code=400, detail="La orden ya está pagada en su totalidad")

    db.add_all(_build_payments(sale.id, payments_data.payments, saldo))
    db.commit()
    db.refresh(sale)
    return sale


def _whatsapp_credentials(restaurant: Optional[Restaurant]) -> tuple:
    """(access_token, phone_id) del restaurante; si no tiene, los globales."""
    token = phone_id = None
    if restaurant is not None and restaurant.whatsapp_access_token:
        from app.core.whatsapp_security import decrypt_whatsapp_token
        token = decrypt_whatsapp_token(restaurant.whatsapp_access_token)
        phone_id = restaurant.whatsapp_phone_number_id
    from app.core.config import settings
    return token or settings.WHATSAPP_ACCESS_TOKEN, phone_id or settings.WHATSAPP_PHONE_NUMBER_ID


async def dispatch_sale_service(
    db: Session,
    sale_id: int,
    staff_id: Optional[int],
    delivery_service_id: Optional[int],
    current_user
) -> Sale:
    sale, aviso = await run_in_threadpool(
        _dispatch_sale_sync, db, sale_id, staff_id, delivery_service_id, current_user
    )

    # Si es mensajería externa, enviar la solicitud por WhatsApp sin demorar
    # la respuesta. Un fallo aquí nunca deshace el despacho (ya hizo commit).
    if aviso is not None:
        from app.services.whatsapp_service import send_whatsapp_message
        _fire_and_forget(send_whatsapp_message(*aviso))

    await _broadcast_safe(sale.restaurant_id, {
        "type": "SALE_UPDATED",
        "sale_id": sale.id,
        "status": sale.status,
        "invoice_number": sale.invoice_number,
        "staff_id": sale.staff_id,
        "delivery_service_id": sale.delivery_service_id,
        "customer_name": sale.customer_name
    })
    return sale


def _dispatch_sale_sync(
    db: Session,
    sale_id: int,
    staff_id: Optional[int],
    delivery_service_id: Optional[int],
    current_user
) -> tuple:
    """
    Despacha la venta y hace commit. Devuelve (sale, aviso) donde aviso es
    (teléfono, mensaje, token, phone_id) para la mensajería externa o None.
    """
    from app.models.staff_model import Staff
    from app.models.delivery_service_model import DeliveryService

    _set_lock_timeout(db)

    # 1. Pessimistic lock
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")

    assert_object_belongs_to_tenant(sale, current_user, db, "venta")

    if sale.status in ["cancelada", "entregada"]:
        raise HTTPException(status_code=400, detail=f"No se puede despachar una venta {sale.status}")

    # Un pedido por transferencia sin validar todavía no descontó inventario
    # (se descuenta al confirmarlo). Despacharlo así dejaría el stock inflado
    # para siempre, porque 'despachada' ya no pasa por 'confirmada'.
    if not sale.stock_discounted:
        raise HTTPException(
            status_code=400,
            detail="Confirma el pago del pedido antes de despacharlo.",
        )

    if staff_id and delivery_service_id:
        raise HTTPException(status_code=400, detail="Debe asignar un domiciliario interno o un servicio externo, no ambos")
    if not staff_id and not delivery_service_id:
        raise HTTPException(status_code=400, detail="Debe proporcionar un domiciliario interno o un servicio externo")
        
    if staff_id:
        # Check staff member
        staff = db.query(Staff).filter(
            Staff.id == staff_id,
            Staff.restaurant_id == sale.restaurant_id,
            Staff.active == True,
            Staff.role == "Domicilio"
        ).first()
        if not staff:
            raise HTTPException(status_code=400, detail="El domiciliario interno no es válido, no pertenece al restaurante o está inactivo")
            
        sale.staff_id = staff_id
        sale.delivery_service_id = None
        sale.status = "despachada"
        sale.notes = f"{sale.notes or ''}\n[Despachado con domiciliario interno: {staff.name}]"
        
    else:
        # Check delivery service
        service = db.query(DeliveryService).filter(
            DeliveryService.id == delivery_service_id,
            DeliveryService.restaurant_id == sale.restaurant_id,
            DeliveryService.active == True
        ).first()
        if not service:
            raise HTTPException(status_code=400, detail="El servicio de mensajería externo no es válido o está inactivo")
            
        sale.delivery_service_id = delivery_service_id
        sale.staff_id = None
        sale.status = "despachada"
        sale.notes = f"{sale.notes or ''}\n[Enviado a mensajería externa: {service.name}]"
        
    # 2. Registrar el cobro inmediato si el método de pago es cash (efectivo) y hay saldo pendiente
    total_paid = sum(float(p.amount) for p in sale.payments)
    balance = float(sale.total) - total_paid
    
    if sale.payment_method == "cash" and balance > 0:
        # Sesión de caja abierta, bloqueada: el cierre de caja (que también
        # toma FOR UPDATE) no puede colarse entre este cobro y el commit, o
        # el efectivo quedaría fuera del arqueo.
        _cash = db.query(CashSession).filter(
            CashSession.restaurant_id == sale.restaurant_id,
            CashSession.status == "open"
        ).with_for_update().all()
        cash_session = _cash[0] if _cash else None

        if not cash_session:
            raise HTTPException(
                status_code=400,
                detail="No hay una sesión de caja abierta para registrar el cobro en efectivo del domicilio."
            )
            
        if not sale.cash_session_id:
            sale.cash_session_id = cash_session.id
            
        payment = SalePayment(
            sale_id=sale.id,
            payment_method="cash",
            amount=balance,
            cash_received=balance,
            cash_change=0,
            created_at=datetime.utcnow()
        )
        db.add(payment)
        sale.notes = f"{sale.notes or ''}\n[Recaudo de efectivo registrado en caja por despacho ($ {balance:,.0f} COP)]"
        
    db.commit()
    db.refresh(sale)

    # 3. Si es mensajería externa, preparar la solicitud por WhatsApp (el
    #    envío lo hace la corrutina, fuera del hilo de BD).
    aviso = None
    if delivery_service_id:
        try:
            restaurant = db.query(Restaurant).filter(Restaurant.id == sale.restaurant_id).first()
            restaurant_name = restaurant.name if restaurant else "Restaurante"
            wa_token, wa_phone_id = _whatsapp_credentials(restaurant)

            # Formatear el detalle de productos
            products_lines = []
            for d in sale.details:
                products_lines.append(f"• {d.quantity}x {d.product_name}")
            products_breakdown = "\n".join(products_lines)

            subtotal = sale.total - sale.delivery_fee

            msg = (
                f"🛵 *SOLICITUD DE DOMICILIO* 🛵\n"
                f"────────────────────\n"
                f"🏬 *Restaurante:* {restaurant_name}\n"
                f"📄 *Factura:* #{sale.invoice_number}\n\n"
                f"📋 *Detalle del Pedido:*\n"
                f"{products_breakdown}\n\n"
                f"💵 *Valores:*\n"
                f"• Subtotal comida: ${subtotal:,.0f} COP\n"
                f"• Domicilio: ${sale.delivery_fee:,.0f} COP\n"
                f"• *TOTAL A RECOGER:* *${sale.total:,.0f} COP*\n\n"
                f"📍 *Datos de Entrega:*\n"
                f"• *Cliente:* {sale.customer_name or 'Cliente'}\n"
                f"• *Teléfono:* {sale.customer_phone or 'No registrado'}\n"
                f"• *Dirección:* {sale.delivery_address or 'No registrada'}\n"
                f"────────────────────\n"
                f"⚠️ *Por favor responde a este mensaje de la siguiente manera:*\n"
                f"👉 Escribe *'Sí'* si aceptas el servicio.\n"
                f"👉 Escribe *'No'* si rechazas el servicio."
            )
            
            if wa_token and wa_phone_id:
                aviso = (service.phone, msg, wa_token, wa_phone_id)
                logger.info(f"Solicitud de despacho a la mensajería {service.name} en cola")
            else:
                logger.warning(
                    f"Restaurante {sale.restaurant_id} sin credenciales de WhatsApp; "
                    "no se avisó a la mensajería externa."
                )
        except Exception as e:
            # El despacho ya quedó guardado; solo se pierde el aviso.
            logger.error(f"Error preparando aviso de despacho por WhatsApp: {e}", exc_info=True)

    return sale, aviso