from sqlalchemy.orm import Session, joinedload
from sqlalchemy import text
from datetime import datetime
from fastapi import HTTPException
from typing import Optional
import logging
import random
import string

logger = logging.getLogger("app.services.sale_service")

from app.models.sale_model import Sale, SaleDetail, CashSession, SalePayment
from app.models.product_model import Product
from app.models.ingredient_model import Ingredient, RecipeItem, IngredientMovement
from app.models.customer_model import Customer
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
        logger.warning(f"Error broadcasting a restaurante {restaurant_id}: {e}")


def _generate_invoice_number(restaurant_id: int):
    timestamp = datetime.now().strftime("%Y%m%d%H%M")
    random_str = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"INV-{restaurant_id}-{timestamp}-{random_str}"


def _compute_margin_pct(price: float, cost: float) -> float | None:
    """Calcula el margen % al momento de la venta para el snapshot."""
    if price and cost and float(price) > 0 and float(cost) > 0:
        return round(((float(price) - float(cost)) / float(price)) * 100, 2)
    return None


def _compute_configurable_product_price(product, selected_options) -> Optional[float]:
    """
    Recalcula en el SERVIDOR el precio de un producto configurable (Pizza Builder),
    espejando exactamente la lógica de `PizzaBuilderModal.jsx`.

    SEGURIDAD (C1): nunca se debe confiar en el precio enviado por el cliente
    (`custom_unit_price`). El precio se reconstruye a partir de:
      - `product.modifiers_config` (fuente de verdad, almacenada en el servidor)
      - `selected_options` (sabores y extras elegidos por el cliente)

    Devuelve None si el producto no es configurable o no hay datos suficientes,
    en cuyo caso el llamador debe caer en `product.price`.
    """
    import json

    cfg_raw = getattr(product, "modifiers_config", None)
    if not cfg_raw or not selected_options:
        return None

    try:
        cfg = json.loads(cfg_raw) if isinstance(cfg_raw, str) else cfg_raw
        opts = json.loads(selected_options) if isinstance(selected_options, str) else selected_options
    except Exception:
        return None

    if not isinstance(cfg, dict) or not isinstance(opts, dict):
        return None

    base = float(product.price or 0)
    flavor_groups = cfg.get("flavor_groups", []) or []
    free_flavors = cfg.get("free_flavors_count", 2)
    extra_flavor_price = float(cfg.get("extra_flavor_price", 0) or 0)
    mix_logic = cfg.get("mix_logic", "highest_tier")

    used_flavors = list({f for f in (opts.get("flavors", []) or [])})
    used_extras = opts.get("extras", []) or []

    # Mapa nombre_sabor -> {groupIndex, priceImpact, groupName} (sobre TODOS los grupos)
    flavor_index = {}
    for gi, g in enumerate(flavor_groups):
        for fname in (g.get("flavors", []) or []):
            flavor_index[fname] = {
                "groupIndex": gi,
                "priceImpact": float(g.get("price_impact", 0) or 0),
                "groupName": g.get("name") or "",
            }

    flavor_objs = [flavor_index[n] for n in used_flavors if n in flavor_index]

    # ── CÁLCULO DEL NIVEL DE PRECIO (3 modos, en orden de prioridad) ──────────
    promotions = cfg.get("promotions") or []
    if promotions:
        # MODELO DINÁMICO (configurable por el admin):
        #   base = nivel más caro entre los sabores elegidos
        #   + reglas de promoción por NOMBRE de grupo: "si hay >= min_count
        #     sabores del grupo X, cobrar como el grupo Y".
        impact = max([0.0] + [f["priceImpact"] for f in flavor_objs])
        impact_by_group = {(g.get("name") or ""): float(g.get("price_impact", 0) or 0)
                           for g in flavor_groups}
        for promo in promotions:
            grp = promo.get("group")
            target = promo.get("charge_as")
            min_count = int(promo.get("min_count", 2) or 2)
            cnt = sum(1 for f in flavor_objs if f["groupName"] == grp)
            if grp and target and cnt >= min_count and target in impact_by_group:
                impact = max(impact, impact_by_group[target])
        base += impact
    elif mix_logic == "special_to_additional_promotion":
        # LEGACY (índices fijos) — preserva el comportamiento de configs antiguas
        special_count = sum(1 for f in flavor_objs if f["groupIndex"] == 1)
        adicional_count = sum(1 for f in flavor_objs if f["groupIndex"] == 2)
        impact_1 = float(flavor_groups[1].get("price_impact", 0) or 0) if len(flavor_groups) > 1 else 0
        impact_2 = float(flavor_groups[2].get("price_impact", 0) or 0) if len(flavor_groups) > 2 else 0
        if adicional_count > 0:
            base += impact_2
        elif special_count >= 2:
            base += impact_2
        elif special_count == 1:
            base += impact_1
    else:
        # highest_tier: gana el mayor impacto de los sabores usados
        impacts = [f["priceImpact"] for f in flavor_objs]
        base += max([0.0] + impacts)

    # Sabores extra más allá de la cuota gratuita
    extra_flavor_count = max(0, len(used_flavors) - int(free_flavors))
    base += extra_flavor_count * extra_flavor_price

    # Extras / adicionales (borde de queso, etc.): cada uno suma el price_impact del grupo de extras
    extras_group = None
    for g in flavor_groups:
        n = (g.get("name") or "").lower()
        if n in ("adicionales", "adicional", "extras") or "borde" in n:
            extras_group = g
            break
    if extras_group and used_extras:
        ep = float(extras_group.get("price_impact", 0) or 0)
        base += len(used_extras) * ep

    return round(base, 2)


def _descontar_stock_ingredientes(db: Session, product_id: int, quantity: int, sale_id: int):
    """
    Descuenta ingredientes del inventario según la receta del plato.
    Si el plato no tiene receta, lanza error (todo producto debe tener receta).
    Intenta usar PRC_DESCONTAR_INGREDIENTES (Oracle). Si no está disponible,
    realiza el descuento equivalente directamente con SQLAlchemy.
    """
    from app.models.ingredient_model import RecipeItem, Ingredient, IngredientMovement

    # Verificar si el plato tiene receta registrada
    has_recipe = db.execute(
        text("SELECT COUNT(*) FROM recipe_items WHERE product_id = :pid"),
        {"pid": product_id}
    ).scalar()

    if not has_recipe or int(has_recipe) == 0:
        raise HTTPException(
            status_code=400,
            detail=f"El producto {product_id} no tiene receta configurada. "
                   "Todos los productos deben tener receta para poder venderse."
        )

    # Intentar con Oracle primero
    try:
        # Verificar stock de ingredientes ANTES de descontar
        stock_ok = db.execute(
            text("SELECT PKG_INVENTARIO.FN_VERIFICAR_STOCK_INGREDIENTES(:pid, :qty) FROM DUAL"),
            {"pid": product_id, "qty": quantity}
        ).scalar()

        if stock_ok != 1:
            raise HTTPException(
                status_code=400,
                detail=f"Ingredientes insuficientes para preparar este plato"
            )

        # Descontar ingredientes según la receta
        db.execute(
            text("BEGIN PKG_INVENTARIO.PRC_DESCONTAR_INGREDIENTES(:pid, :qty, :sid); END;"),
            {"pid": product_id, "qty": quantity, "sid": sale_id}
        )
        return

    except HTTPException:
        raise
    except Exception as e:
        logger.debug(f"Oracle proc no disponible, usando fallback Python: {e}")

    # Fallback Python: descuento directo via SQLAlchemy
    recipe_items = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id
    ).order_by(RecipeItem.ingredient_id).all()

    product = db.query(Product).filter(Product.id == product_id).first()
    rest_id = product.restaurant_id if product else None

    for ri in recipe_items:
        _ingredients = db.query(Ingredient).filter(
            Ingredient.id == ri.ingredient_id,
            Ingredient.active == True
        ).with_for_update().all()
        ingredient = _ingredients[0] if _ingredients else None

        if not ingredient:
            raise HTTPException(
                status_code=400,
                detail=f"Ingrediente ID {ri.ingredient_id} no encontrado o inactivo"
            )

        if not ingredient.track_inventory:
            continue

        qty_needed = float(ri.quantity_needed) * quantity
        qty_before = float(ingredient.stock_qty)
        qty_after = qty_before - qty_needed

        if qty_after < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Ingrediente '{ingredient.name}' insuficiente. "
                       f"Disponible: {qty_before} {ingredient.unit}, "
                       f"Necesario: {qty_needed} {ingredient.unit}"
            )

        ingredient.stock_qty = qty_after

        # Registrar movimiento
        movement = IngredientMovement(
            restaurant_id=rest_id,
            ingredient_id=ingredient.id,
            sale_id=sale_id,
            movement_type='VENTA',
            quantity_delta=-qty_needed,
            qty_before=qty_before,
            qty_after=qty_after,
            unit_cost=ingredient.cost_per_unit,
            notes=f"Descuento venta. Plato ID: {product_id}, Porciones: {quantity}"
        )
        db.add(movement)


def _descontar_pizza_ingredientes(
    db: Session,
    config: dict,
    slice_assignments: dict,
    total_slices: int,
    sale_id: int,
    restaurant_id: int,
    scale_factor: float = 1.0,
    extras_assignments: dict = None
):
    """
    Descuenta ingredientes de manera fraccional para pizzas construidas por porciones.
    Por ejemplo: si el cliente pidió 3 de 8 porciones del 'Sabor Hawaiana' (product_id=101),
    se descuenta 3/8 = 0.375 de la receta del producto Hawaiana, multiplicado por el scale_factor.

    slice_assignments: dict de {flavorName: {product_id, slice_count}}
    extras_assignments: dict de {extraName: {product_id}} — proviene de selected_options.
    """
    import json

    if not slice_assignments or total_slices <= 0:
        return

    for flavor_name, info in slice_assignments.items():
        flavor_product_id = info.get("product_id")
        slice_count = info.get("slice_count", 0)
        if not flavor_product_id or slice_count <= 0:
            continue

        fraction = slice_count / total_slices  # Ej: 3/8 = 0.375

        recipe_items = db.query(RecipeItem).filter(
            RecipeItem.product_id == flavor_product_id
        ).all()

        if not recipe_items:
            # Si el sabor no tiene receta configurada, simplemente se omite
            continue

        flavor_product = db.query(Product).filter(Product.id == flavor_product_id).first()

        for ri in recipe_items:
            ingredient = db.query(Ingredient).filter(
                Ingredient.id == ri.ingredient_id,
                Ingredient.active == True
            ).with_for_update().first()

            if not ingredient or not ingredient.track_inventory:
                continue

            qty_needed = float(ri.quantity_needed) * fraction * scale_factor
            qty_before = float(ingredient.stock_qty)
            qty_after = qty_before - qty_needed

            # M5: pre-validar stock — no permitir sobreventa silenciosa.
            # Coherente con el camino normal (_descontar_stock_ingredientes).
            if qty_after < 0:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Ingrediente '{ingredient.name}' insuficiente para el sabor "
                        f"'{flavor_name}'. Disponible: {qty_before} {ingredient.unit}, "
                        f"necesario: {round(qty_needed, 4)} {ingredient.unit}."
                    )
                )

            ingredient.stock_qty = qty_after

            movement = IngredientMovement(
                restaurant_id=restaurant_id,
                ingredient_id=ingredient.id,
                sale_id=sale_id,
                movement_type='VENTA',
                quantity_delta=-qty_needed,
                qty_before=qty_before,
                qty_after=qty_after,
                unit_cost=ingredient.cost_per_unit,
                notes=(
                    f"Pizza fracción {slice_count}/{total_slices} del sabor '{flavor_name}' "
                    f"(producto #{flavor_product_id})"
                )
            )
            db.add(movement)

    # ── Descontar inventario de los EXTRAS (Borde de Queso, etc.) ────────────
    # A1: este bloque va FUERA del bucle de sabores (se aplica una sola vez por
    # pizza) y lee de `extras_assignments` (selected_options), no de config.
    extras_assignments = extras_assignments or {}
    for extra_name, data in extras_assignments.items():
        extra_product_id = data.get("product_id")
        if not extra_product_id:
            continue

        recipe_items = db.query(RecipeItem).filter(
            RecipeItem.product_id == extra_product_id
        ).all()

        if not recipe_items:
            continue

        for ri in recipe_items:
            ingredient = db.query(Ingredient).filter(
                Ingredient.id == ri.ingredient_id,
                Ingredient.active == True
            ).with_for_update().first()

            if not ingredient or not ingredient.track_inventory:
                continue

            # Un extra se aplica 1 sola vez por la pizza entera (fraction = 1.0)
            qty_needed = float(ri.quantity_needed)
            qty_before = float(ingredient.stock_qty)
            qty_after = qty_before - qty_needed

            if qty_after < 0:
                qty_after = 0

            ingredient.stock_qty = qty_after

            movement = IngredientMovement(
                restaurant_id=restaurant_id,
                ingredient_id=ingredient.id,
                sale_id=sale_id,
                movement_type='VENTA',
                quantity_delta=-qty_needed,
                qty_before=qty_before,
                qty_after=qty_after,
                unit_cost=ingredient.cost_per_unit,
                notes=(
                    f"Adicional '{extra_name}' (producto #{extra_product_id}) "
                    f"en Pizza"
                )
            )
            db.add(movement)


def _devolver_pizza_ingredientes(
    db: Session,
    config: dict,
    slice_assignments: dict,
    total_slices: int,
    sale_id: int,
    restaurant_id: int,
    is_merma: bool = False,
    scale_factor: float = 1.0,
    extras_assignments: dict = None
):
    import json
    from app.models.ingredient_model import RecipeItem, Ingredient, IngredientMovement
    from app.models.product_model import Product

    if not slice_assignments or total_slices <= 0:
        return

    for flavor_name, info in slice_assignments.items():
        flavor_product_id = info.get("product_id")
        slice_count = info.get("slice_count", 0)
        if not flavor_product_id or slice_count <= 0:
            continue

        fraction = slice_count / total_slices

        recipe_items = db.query(RecipeItem).filter(
            RecipeItem.product_id == flavor_product_id
        ).all()

        if not recipe_items:
            continue

        for ri in recipe_items:
            ingredient = db.query(Ingredient).filter(
                Ingredient.id == ri.ingredient_id,
                Ingredient.active == True
            ).with_for_update().first()

            if not ingredient or not ingredient.track_inventory:
                continue

            qty_to_return = float(ri.quantity_needed) * fraction * scale_factor
            qty_before = float(ingredient.stock_qty)

            if is_merma:
                qty_after = qty_before
                movement_type = 'MERMA'
                delta = 0
                notes = f"Merma por cancelación. Fracción {slice_count}/{total_slices} de '{flavor_name}'"
            else:
                qty_after = qty_before + qty_to_return
                movement_type = 'DEVOLUCION'
                delta = qty_to_return
                notes = f"Devolución fracción {slice_count}/{total_slices} de '{flavor_name}'"
                ingredient.stock_qty = qty_after

            movement = IngredientMovement(
                restaurant_id=restaurant_id,
                ingredient_id=ingredient.id,
                sale_id=sale_id,
                movement_type=movement_type,
                quantity_delta=delta,
                qty_before=qty_before,
                qty_after=qty_after,
                unit_cost=ingredient.cost_per_unit,
                notes=notes
            )
            db.add(movement)

    # A1: los extras se devuelven una sola vez y desde `extras_assignments`
    # (selected_options), simétrico al descuento.
    extras_assignments = extras_assignments or {}
    if extras_assignments:
        for extra_name, data in extras_assignments.items():
            extra_product_id = data.get("product_id")
            if not extra_product_id:
                continue

            recipe_items = db.query(RecipeItem).filter(
                RecipeItem.product_id == extra_product_id
            ).all()

            if not recipe_items:
                continue

            for ri in recipe_items:
                ingredient = db.query(Ingredient).filter(
                    Ingredient.id == ri.ingredient_id,
                    Ingredient.active == True
                ).with_for_update().first()

                if not ingredient or not ingredient.track_inventory:
                    continue

                qty_to_return = float(ri.quantity_needed)
                qty_before = float(ingredient.stock_qty)

                if is_merma:
                    qty_after = qty_before
                    movement_type = 'MERMA'
                    delta = 0
                    notes = f"Merma por cancelación. Extra '{extra_name}'"
                else:
                    qty_after = qty_before + qty_to_return
                    movement_type = 'DEVOLUCION'
                    delta = qty_to_return
                    notes = f"Devolución Extra '{extra_name}'"
                    ingredient.stock_qty = qty_after

                movement = IngredientMovement(
                    restaurant_id=restaurant_id,
                    ingredient_id=ingredient.id,
                    sale_id=sale_id,
                    movement_type=movement_type,
                    quantity_delta=delta,
                    qty_before=qty_before,
                    qty_after=qty_after,
                    unit_cost=ingredient.cost_per_unit,
                    notes=notes
                )
                db.add(movement)


def _devolver_stock_ingredientes(db: Session, product_id: int, quantity: int, sale_id: int, is_merma: bool = False):
    """
    Devuelve ingredientes al inventario cuando se cancela una venta, 
    o los marca como MERMA si la orden ya estaba preparada.
    """
    from app.models.ingredient_model import RecipeItem, Ingredient, IngredientMovement

    has_recipe = db.execute(
        text("SELECT COUNT(*) FROM recipe_items WHERE product_id = :pid"),
        {"pid": product_id}
    ).scalar()

    if not has_recipe or int(has_recipe) == 0:
        return  # Sin receta, nada que devolver

    # Intentar con Oracle solo si NO es merma (Oracle asume devolución física)
    if not is_merma:
        try:
            db.execute(
                text("BEGIN PKG_INVENTARIO.PRC_DEVOLVER_INGREDIENTES(:pid, :qty, :sid); END;"),
                {"pid": product_id, "qty": quantity, "sid": sale_id}
            )
            return
        except Exception as e:
            logger.debug(f"Oracle proc no disponible, usando fallback Python: {e}")

    # Fallback Python: devolución directa via SQLAlchemy
    recipe_items = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id
    ).order_by(RecipeItem.ingredient_id).all()

    product = db.query(Product).filter(Product.id == product_id).first()
    rest_id = product.restaurant_id if product else None

    for ri in recipe_items:
        _ingredients = db.query(Ingredient).filter(
            Ingredient.id == ri.ingredient_id,
            Ingredient.active == True
        ).with_for_update().all()
        ingredient = _ingredients[0] if _ingredients else None

        if not ingredient:
            continue
            
        if not ingredient.track_inventory:
            continue

        qty_to_return = float(ri.quantity_needed) * quantity
        qty_before = float(ingredient.stock_qty)
        
        if is_merma:
            # Si es merma, el stock físico NO se devuelve (ya se perdió)
            qty_after = qty_before
            movement_type = 'MERMA'
            delta = 0
            notes = f"Merma por cancelación en cocina. Plato ID: {product_id}"
        else:
            # Devolución normal
            qty_after = qty_before + qty_to_return
            movement_type = 'DEVOLUCION'
            delta = qty_to_return
            notes = f"Devolución por cancelación. Plato ID: {product_id}"
            ingredient.stock_qty = qty_after

        movement = IngredientMovement(
            restaurant_id=rest_id,
            ingredient_id=ingredient.id,
            sale_id=sale_id,
            movement_type=movement_type,
            quantity_delta=delta,
            qty_before=qty_before,
            qty_after=qty_after,
            unit_cost=ingredient.cost_per_unit,
            notes=notes
        )
        db.add(movement)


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
        # Intentar obtener el costo real por receta; si no, usar cost_price manual
        try:
            real_cost = db.execute(
                text("SELECT PKG_INVENTARIO.FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
                {"pid": item.product_id}
            ).scalar()
            effective_cost = float(real_cost) if real_cost else float(product.cost_price or 0)
        except Exception:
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


    new_sale = Sale(
        restaurant_id=sale_data.restaurant_id,
        user_id=current_user.id if current_user and not hasattr(current_user, "pin_hash") else None,
        cash_session_id=cash_session.id if cash_session else None,
        staff_id=sale_data.staff_id or (current_user.id if current_user and hasattr(current_user, "pin_hash") else None),
        invoice_number=_generate_invoice_number(sale_data.restaurant_id),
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
            selected_options=row.get("selected_options"),
            options_summary=row.get("options_summary"),
        )
        db.add(detail)

        if discount_stock_now:
            # Verificar si es una pizza con configuración de porciones
            pizza_options = row.get("selected_options")
            product_obj = db.query(Product).filter(Product.id == row["product_id"]).first()
            modifiers_cfg = getattr(product_obj, "modifiers_config", None)

            if pizza_options and modifiers_cfg:
                # ── Pizza Builder: descuento fraccional por sabor ──
                import json
                try:
                    opts = json.loads(pizza_options)
                    cfg = json.loads(modifiers_cfg)
                    slice_assignments = opts.get("slice_assignments", {})
                    extras_assignments = opts.get("extras_assignments", {})
                    total_slices = cfg.get("slice_count", 8)
                    if slice_assignments:
                        _descontar_pizza_ingredientes(
                            db=db,
                            config=cfg,
                            slice_assignments=slice_assignments,
                            total_slices=total_slices,
                            sale_id=new_sale.id,
                            restaurant_id=new_sale.restaurant_id,
                            scale_factor=float(getattr(product_obj, "scale_factor", 1.0) or 1.0),
                            extras_assignments=extras_assignments
                        )
                    else:
                        # Fallback: descuento normal de la pizza base
                        _descontar_stock_ingredientes(
                            db, row["product_id"], row["quantity"], new_sale.id
                        )
                except HTTPException:
                    # Errores de negocio (p.ej. stock insuficiente, M5) deben
                    # propagarse y abortar la venta, no caer al fallback.
                    raise
                except Exception as pizza_err:
                    logger.warning(f"Error en descuento pizza fraccional: {pizza_err}")
                    # Fallback seguro solo ante errores de parseo/datos
                    _descontar_stock_ingredientes(
                        db, row["product_id"], row["quantity"], new_sale.id
                    )
            else:
                # ── Producto normal: descuento completo de ingredientes ──
                _descontar_stock_ingredientes(
                    db, row["product_id"], row["quantity"], new_sale.id
                )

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

    await _broadcast_safe(sale_data.restaurant_id, {
        "type": "SALE_CREATED", 
        "sale_id": new_sale.id,
        "payment_method": new_sale.payment_method
    })

    return new_sale


def open_cash_session_service(db: Session, data: CashOpenCreate, current_user):
    # ── AUTORIZACIÓN TENANT ──────────────────────────────────────────────────
    assert_restaurant_access(db, data.restaurant_id, current_user, "abrir caja")

    # Ejecutar procedimiento Oracle para abrir caja
    try:
        db.execute(
            text("BEGIN PKG_CAJA.PRC_ABRIR_CAJA(:p_restaurant_id, :p_opening_amount, :p_session_id); END;"),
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

    # ── VALIDACIÓN DE VENTAS POR COBRAR ──────────────────────────────────────
    # Evitar cerrar caja si hay ventas (que no estén canceladas) sin el pago completo
    sales_in_session = db.query(Sale).filter(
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

    try:
        db.execute(
            text("BEGIN PKG_CAJA.PRC_CERRAR_CAJA(:p_session_id, :p_closing_amount); END;"),
            {
                "p_session_id": cash_session_id,
                "p_closing_amount": data.closing_amount,
            },
        )
    except Exception as e:
        logger.debug(f"Oracle proc no disponible para cerrar caja, usando fallback Python: {e}")
        from datetime import datetime
        session.closed_at = datetime.utcnow()
        session.status = "closed"
        session.closing_amount = data.closing_amount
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
        query = query.filter(Sale.created_at <= end_date)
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
            is_merma = sale.status in ["preparando", "lista"]
            sorted_details = sorted(sale.details, key=lambda d: d.product_id)
            for detail in sorted_details:
                pizza_options = detail.selected_options
                product_obj = db.query(Product).filter(Product.id == detail.product_id).first()
                modifiers_cfg = getattr(product_obj, "modifiers_config", None)
                
                if pizza_options and modifiers_cfg:
                    import json
                    try:
                        opts = json.loads(pizza_options)
                        cfg = json.loads(modifiers_cfg)
                        slice_assignments = opts.get("slice_assignments", {})
                        extras_assignments = opts.get("extras_assignments", {})
                        total_slices = cfg.get("slice_count", 8)
                        if slice_assignments:
                            _devolver_pizza_ingredientes(
                                db, cfg, slice_assignments, total_slices, sale.id, sale.restaurant_id, is_merma,
                                scale_factor=float(getattr(product_obj, "scale_factor", 1.0) or 1.0),
                                extras_assignments=extras_assignments
                            )
                        else:
                            _devolver_stock_ingredientes(db, detail.product_id, detail.quantity, sale.id, is_merma=is_merma)
                    except Exception as pizza_err:
                        _devolver_stock_ingredientes(db, detail.product_id, detail.quantity, sale.id, is_merma=is_merma)
                else:
                    _devolver_stock_ingredientes(
                        db, detail.product_id, detail.quantity, sale.id, is_merma=is_merma
                    )
            # Si fue merma, los ingredientes NO regresaron al stock físico,
            # pero contablemente ya está resuelto el movimiento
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
        # Descontar ingredientes según receta de cada producto
        sorted_details = sorted(sale.details, key=lambda d: d.product_id)
        for detail in sorted_details:
            _descontar_stock_ingredientes(
                db, detail.product_id, detail.quantity, sale.id
            )
        sale.stock_discounted = True

    old_status = sale.status
    sale.status = status
    db.commit()

    # Si pasa a confirmada, avisar por WhatsApp al cliente que ya está en cocina
    if old_status == "creada" and status == "confirmada" and sale.customer_phone and background_tasks:
        from app.core.config import settings
        from app.services.whatsapp_service import send_whatsapp_message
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
            settings.WHATSAPP_ACCESS_TOKEN, 
            settings.WHATSAPP_PHONE_NUMBER_ID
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

    # Snapshot de costo al momento de agregar el producto
    try:
        real_cost = db.execute(
            text("SELECT PKG_INVENTARIO.FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
            {"pid": product_id}
        ).scalar()
        effective_cost = float(real_cost) if real_cost else float(product.cost_price or 0)
    except Exception:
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

    # Descontar ingredientes según receta (sin tocar products.stock)
    _descontar_stock_ingredientes(db, product_id, quantity, sale.id)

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

    current_paid = sum(float(p.amount) for p in sale.payments)
    new_payments_total = sum(float(p.amount) for p in payments_data.payments)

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


async def dispatch_sale_service(
    db: Session,
    sale_id: int,
    staff_id: Optional[int],
    delivery_service_id: Optional[int],
    current_user
) -> Sale:
    import logging
    from typing import Optional
    from app.models.sale_model import Sale, SalePayment, CashSession
    from app.models.staff_model import Staff
    from app.models.delivery_service_model import DeliveryService
    from app.models.restaurant_model import Restaurant
    from app.core.tenant_policy import assert_object_belongs_to_tenant
    
    logger = logging.getLogger("app.services.sale_service")
    
    # 1. Pessimistic lock
    _sales = db.query(Sale).filter(Sale.id == sale_id).with_for_update().all()
    sale = _sales[0] if _sales else None
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")
        
    assert_object_belongs_to_tenant(sale, current_user, db, "venta")
    
    if sale.status in ["cancelada", "entregada"]:
        raise HTTPException(status_code=400, detail=f"No se puede despachar una venta {sale.status}")
        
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
        # Buscar sesión de caja abierta
        cash_session = db.query(CashSession).filter(
            CashSession.restaurant_id == sale.restaurant_id,
            CashSession.status == "open"
        ).first()
        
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
    
    # 3. Si es mensajería externa, enviar la solicitud por WhatsApp
    if delivery_service_id:
        try:
            from app.services.whatsapp_service import send_whatsapp_message
            restaurant = db.query(Restaurant).filter(Restaurant.id == sale.restaurant_id).first()
            restaurant_name = restaurant.name if restaurant else "Restaurante"
            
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
            
            import asyncio
            asyncio.create_task(send_whatsapp_message(service.phone, msg))
            logger.info(f"Solicitud de despacho enviada a la mensajería {service.name} ({service.phone})")
            
        except Exception as e:
            logger.error(f"Error al enviar notificación de despacho por WhatsApp: {e}")
            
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