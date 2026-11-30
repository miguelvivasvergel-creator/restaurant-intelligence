"""
app/services/inventory_service.py

Lógica de inventario que antes vivía en Oracle (PKG_INVENTARIO + triggers).
Única fuente de verdad en Python desde la migración a Postgres:

  - registrar_alertas_stock      <- TRG_ALERT_LOW_INGREDIENT_STOCK
  - sincronizar_costo_productos  <- TRG_SYNC_PRODUCT_COST
  - estado_inventario            <- columna `estado` de VW_INVENTARIO_ESTADO
  - restock_ingrediente          <- PKG_INVENTARIO.PRC_RESTOCK_INGREDIENTE

Ninguna función hace commit: el llamador controla la transacción para que el
cambio de stock, el movimiento y la alerta queden atómicos.
"""
from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ingredient_model import Ingredient, IngredientMovement, InventoryAlert, RecipeItem
from app.models.product_model import Product


# ─────────────────────────────────────────────────────────────────────────────
# SEMÁFORO DE INVENTARIO
# ─────────────────────────────────────────────────────────────────────────────

def estado_inventario(cantidad: float, minimo: float) -> str:
    """AGOTADO | BAJO | PRECAUCION | OK (mismo criterio que VW_INVENTARIO_ESTADO)."""
    if cantidad <= 0:
        return "AGOTADO"
    if cantidad < minimo:
        return "BAJO"
    if minimo > 0 and cantidad < minimo * 2:
        return "PRECAUCION"
    return "OK"


# ─────────────────────────────────────────────────────────────────────────────
# PORCIONES DISPONIBLES DE UN PLATO (antes FN_CALCULAR_STOCK_DISPONIBLE)
# ─────────────────────────────────────────────────────────────────────────────

# Plato cuya receta no tiene ningún ingrediente con control de inventario:
# se puede vender sin límite. Se reporta como un número alto (la API y el
# frontend esperan un entero) en vez de 0, que lo mostraría como agotado.
STOCK_SIN_LIMITE = 999


def porciones_posibles(recipe_items, ingredientes: dict) -> int:
    """
    Porciones que se pueden preparar con el inventario actual. ÚNICA fuente de
    verdad (la usan /products, el menú público y el bot de WhatsApp):
      - sin receta -> 0
      - algún ingrediente inexistente o inactivo -> 0
      - ingredientes sin control de inventario no limitan
      - min(floor(stock / cantidad_por_porción)) con Decimal (0.3 / 0.1 = 3,
        no 2 como da en float)
    `ingredientes`: {ingredient_id: Ingredient}.
    """
    if not recipe_items:
        return 0
    minimo = None
    for item in recipe_items:
        ing = ingredientes.get(item.ingredient_id)
        if ing is None or not ing.active:
            return 0
        if not ing.track_inventory:
            continue
        necesario = Decimal(str(item.quantity_needed))
        if necesario <= 0:
            continue
        porciones = int(Decimal(str(ing.stock_qty or 0)) // necesario)
        minimo = porciones if minimo is None else min(minimo, porciones)
    return STOCK_SIN_LIMITE if minimo is None else max(minimo, 0)


# ─────────────────────────────────────────────────────────────────────────────
# ALERTAS DE STOCK (antes TRG_ALERT_LOW_INGREDIENT_STOCK)
# ─────────────────────────────────────────────────────────────────────────────

def registrar_alertas_stock(db: Session, ingredient: Ingredient, qty_before: float, qty_after: float) -> None:
    """
    Crea alertas cuando el stock cruza un umbral HACIA ABAJO:
      - LOW_STOCK:    pasa de >= mínimo a < mínimo.
      - OUT_OF_STOCK: pasa de > 0 a <= 0.
    Solo se dispara al cruzar el umbral, no en cada venta, para no inundar
    la lista de alertas. Llamar después de actualizar `ingredient.stock_qty`.
    """
    if not ingredient.track_inventory:
        return

    minimo = float(ingredient.min_stock_qty or 0)
    now = datetime.utcnow()

    if qty_after < minimo <= qty_before:
        db.add(InventoryAlert(
            restaurant_id=ingredient.restaurant_id,
            ingredient_id=ingredient.id,
            ingredient_name=ingredient.name,
            current_qty=qty_after,
            min_qty=minimo,
            alert_type="LOW_STOCK",
            notes=(
                f"Stock bajó de {qty_before:g} a {qty_after:g} {ingredient.unit}. "
                f"Mínimo: {minimo:g}"
            ),
            created_at=now,
        ))

    if qty_after <= 0 < qty_before:
        db.add(InventoryAlert(
            restaurant_id=ingredient.restaurant_id,
            ingredient_id=ingredient.id,
            ingredient_name=ingredient.name,
            current_qty=0,
            min_qty=minimo,
            alert_type="OUT_OF_STOCK",
            notes=f"INGREDIENTE AGOTADO: {ingredient.name} [{ingredient.unit}]",
            created_at=now,
        ))


def resolver_alertas_si_repuesto(db: Session, ingredient: Ingredient) -> None:
    """Marca como resueltas las alertas abiertas si el stock ya superó el mínimo."""
    if float(ingredient.stock_qty or 0) < float(ingredient.min_stock_qty or 0):
        return
    db.query(InventoryAlert).filter(
        InventoryAlert.ingredient_id == ingredient.id,
        InventoryAlert.resolved == False,  # noqa: E712
    ).update(
        {"resolved": True, "resolved_at": datetime.utcnow()},
        synchronize_session=False,
    )


# ─────────────────────────────────────────────────────────────────────────────
# COSTO DE PLATOS (antes TRG_SYNC_PRODUCT_COST)
# ─────────────────────────────────────────────────────────────────────────────

def bloquear_productos_que_usan(db: Session, ingredient_id: int) -> list[Product]:
    """
    Bloquea (FOR UPDATE, por ID ascendente) los platos cuya receta usa el
    ingrediente.

    ORDEN DE BLOQUEO GLOBAL: productos -> ingredientes, ambos por ID ascendente.
    La venta bloquea así (producto vendido y luego sus ingredientes). Cualquier
    flujo que vaya a cambiar el costo de un ingrediente debe llamar esto ANTES
    de modificar o bloquear el ingrediente; si no, una venta y un restock
    simultáneos se bloquean mutuamente (deadlock 40P01).

    Ojo con el autoflush: llamar antes de asignar campos al ingrediente, o
    SQLAlchemy enviará ese UPDATE (y su bloqueo) antes que este SELECT.
    """
    product_ids = select(RecipeItem.product_id).where(RecipeItem.ingredient_id == ingredient_id)
    return (
        db.query(Product)
        .filter(Product.id.in_(product_ids))
        .order_by(Product.id)
        .with_for_update()
        .all()
    )


def sincronizar_costo_productos(
    db: Session, ingredient_id: int, productos: Optional[list[Product]] = None
) -> None:
    """
    Recalcula `products.cost_price` de todos los platos cuya receta usa el
    ingrediente. Llamar cuando cambie `cost_per_unit` (edición o restock).

    `productos`: los que ya bloqueó `bloquear_productos_que_usan` al inicio
    de la transacción. Si no vienen, se bloquean aquí (solo es seguro si el
    ingrediente todavía no se modificó en esta transacción).
    """
    from app.services.product_service import calcular_costo_real_plato

    if productos is None:
        productos = bloquear_productos_que_usan(db, ingredient_id)
    if not productos:
        return

    db.flush()  # el nuevo cost_per_unit debe ser visible para el cálculo
    for product in productos:
        product.cost_price = calcular_costo_real_plato(db, product.id)


# ─────────────────────────────────────────────────────────────────────────────
# RESTOCK (antes PKG_INVENTARIO.PRC_RESTOCK_INGREDIENTE)
# ─────────────────────────────────────────────────────────────────────────────

def restock_ingrediente(
    db: Session,
    ingredient_id: int,
    cantidad: float,
    costo_unitario: Optional[float] = None,
    proveedor: Optional[str] = None,
    notas: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Ingredient:
    """
    Carga inventario con trazabilidad:
      1. Bloquea la fila del ingrediente (FOR UPDATE) para no perder ventas
         concurrentes que estén descontando el mismo ingrediente.
      2. Suma la cantidad y actualiza costo/proveedor si vienen.
      3. Registra el movimiento RESTOCK.
      4. Resuelve alertas si el stock superó el mínimo.
      5. Si cambió el costo, recalcula el costo de los platos que lo usan.
    No hace commit. El llamador ya validó tenant y existencia.
    """
    if cantidad is None or cantidad <= 0:
        raise HTTPException(status_code=400, detail="La cantidad de restock debe ser mayor a 0")

    # Si puede cambiar el costo, los platos se bloquean ANTES que el
    # ingrediente (mismo orden que la venta; ver bloquear_productos_que_usan).
    productos = bloquear_productos_que_usan(db, ingredient_id) if costo_unitario is not None else None

    rows = db.query(Ingredient).filter(Ingredient.id == ingredient_id).with_for_update().all()
    if not rows:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    ingredient = rows[0]

    qty_before = float(ingredient.stock_qty or 0)
    qty_after = qty_before + float(cantidad)
    now = datetime.utcnow()

    costo_cambio = (
        costo_unitario is not None
        and float(costo_unitario) != float(ingredient.cost_per_unit or 0)
    )

    ingredient.stock_qty = qty_after
    ingredient.last_updated = now
    if costo_unitario is not None:
        ingredient.cost_per_unit = costo_unitario
    if proveedor:
        ingredient.supplier_name = proveedor

    db.add(IngredientMovement(
        restaurant_id=ingredient.restaurant_id,
        ingredient_id=ingredient.id,
        movement_type="RESTOCK",
        quantity_delta=float(cantidad),
        qty_before=qty_before,
        qty_after=qty_after,
        unit_cost=costo_unitario if costo_unitario is not None else ingredient.cost_per_unit,
        supplier_name=proveedor,
        notes=notas or "Restock manual",
        created_by=user_id,
        created_at=now,
    ))

    resolver_alertas_si_repuesto(db, ingredient)

    if costo_cambio:
        sincronizar_costo_productos(db, ingredient.id, productos)

    return ingredient
