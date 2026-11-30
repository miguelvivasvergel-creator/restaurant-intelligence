"""
app/routers/ingredients.py

Router para el sistema de inventario por ingredientes (Módulo 3).
Cubre: CRUD de ingredientes, recetas de platos, restock, movimientos y alertas.

La lógica que antes vivía en Oracle (VW_INVENTARIO_ESTADO, PRC_RESTOCK_INGREDIENTE,
TRG_SYNC_PRODUCT_COST, TRG_ALERT_LOW_INGREDIENT_STOCK) está en
`app/services/inventory_service.py`.

Aislamiento de tenant: todo endpoint valida que el restaurante (o el objeto)
pertenezca al usuario autenticado antes de leer o modificar.
"""
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import require_cashier, require_manager
from app.core.tenant_policy import assert_object_belongs_to_tenant, assert_restaurant_access
from app.db.session import get_db
from app.models.ingredient_model import (
    Ingredient, IngredientMovement, InventoryAlert, RecipeItem
)
from app.models.product_model import Product
from app.schemas.ingredient_schema import (
    IngredientCreate, IngredientMovementResponse, IngredientResponse,
    IngredientUpdate, InventoryAlertResponse, InventoryStatusResponse,
    RecipeItemCreate, RecipeItemResponse, RecipeResponse, RestockRequest,
)
from app.services.inventory_service import (
    estado_inventario, restock_ingrediente, sincronizar_costo_productos,
    bloquear_productos_que_usan,
)
from app.services.product_service import calcular_costo_real_plato

router = APIRouter(prefix="/ingredients", tags=["Ingredients & Inventory"])

VALID_UNITS = ["kg", "g", "litros", "ml", "unidades", "porciones", "docena"]
_ORDEN_ESTADO = {"AGOTADO": 0, "BAJO": 1, "PRECAUCION": 2, "OK": 3}


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS DE ACCESO
# ─────────────────────────────────────────────────────────────────────────────

def _get_ingredient_for_user(db: Session, ingredient_id: int, current_user, only_active: bool = True) -> Ingredient:
    query = db.query(Ingredient).filter(Ingredient.id == ingredient_id)
    if only_active:
        query = query.filter(Ingredient.active == True)  # noqa: E712
    ingredient = query.first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    assert_object_belongs_to_tenant(ingredient, current_user, db, "ingrediente")
    return ingredient


def _get_product_for_user(db: Session, product_id: int, current_user) -> Product:
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    assert_object_belongs_to_tenant(product, current_user, db, "producto")
    return product


def _sincronizar_costo_plato(db: Session, product: Product) -> None:
    """Deja `cost_price` igual al costo real de la receta (si la receta tiene costo)."""
    db.flush()
    real_cost = calcular_costo_real_plato(db, product.id)
    if real_cost > 0:
        product.cost_price = real_cost


# ─────────────────────────────────────────────────────────────────────────────
# CRUD DE INGREDIENTES
# ─────────────────────────────────────────────────────────────────────────────

@router.post("", response_model=IngredientResponse, status_code=201)
def create_ingredient(
    data: IngredientCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Crea un nuevo ingrediente en el catálogo del restaurante.
    La unidad debe ser una de: kg, g, litros, ml, unidades, porciones, docena.
    """
    assert_restaurant_access(db, data.restaurant_id, current_user, "crear ingrediente")

    if data.unit not in VALID_UNITS:
        raise HTTPException(
            status_code=400,
            detail=f"Unidad inválida '{data.unit}'. Válidas: {', '.join(VALID_UNITS)}"
        )

    existing = db.query(Ingredient).filter(
        Ingredient.restaurant_id == data.restaurant_id,
        Ingredient.name == data.name
    ).first()
    if existing:
        if existing.active:
            raise HTTPException(
                status_code=409,
                detail=f"Ya existe un ingrediente llamado '{data.name}' en este restaurante"
            )
        # Reactivar ingrediente inactivo existente con los nuevos valores.
        # Platos primero, ingrediente después (orden global de bloqueo).
        productos = bloquear_productos_que_usan(db, existing.id)
        existing.active = True
        existing.description = data.description
        existing.unit = data.unit
        existing.stock_qty = data.stock_qty
        existing.min_stock_qty = data.min_stock_qty
        existing.cost_per_unit = data.cost_per_unit
        existing.supplier_name = data.supplier_name
        existing.supplier_phone = data.supplier_phone
        existing.track_inventory = data.track_inventory
        existing.last_updated = datetime.utcnow()
        sincronizar_costo_productos(db, existing.id, productos)
        db.commit()
        db.refresh(existing)
        return existing

    ingredient = Ingredient(
        restaurant_id=data.restaurant_id,
        name=data.name,
        description=data.description,
        unit=data.unit,
        stock_qty=data.stock_qty,
        min_stock_qty=data.min_stock_qty,
        cost_per_unit=data.cost_per_unit,
        supplier_name=data.supplier_name,
        supplier_phone=data.supplier_phone,
        track_inventory=data.track_inventory,
    )
    db.add(ingredient)
    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.get("", response_model=List[InventoryStatusResponse])
def get_ingredients(
    restaurant_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(require_cashier)
):
    """
    Lista el inventario de ingredientes con semáforo de estado
    (AGOTADO / BAJO / PRECAUCION / OK). Ordenado: agotados primero,
    luego bajos, precaución y OK; dentro de cada grupo por nombre.
    """
    assert_restaurant_access(db, restaurant_id, current_user, "consultar inventario")

    ingredients = db.query(Ingredient).filter(
        Ingredient.restaurant_id == restaurant_id,
        Ingredient.active == True  # noqa: E712
    ).all()
    if not ingredients:
        return []

    ids = [i.id for i in ingredients]
    alertas = dict(
        db.query(InventoryAlert.ingredient_id, func.count(InventoryAlert.id))
        .filter(InventoryAlert.ingredient_id.in_(ids), InventoryAlert.resolved == False)  # noqa: E712
        .group_by(InventoryAlert.ingredient_id)
        .all()
    )
    usos = dict(
        db.query(RecipeItem.ingredient_id, func.count(RecipeItem.id))
        .filter(RecipeItem.ingredient_id.in_(ids))
        .group_by(RecipeItem.ingredient_id)
        .all()
    )

    result = []
    for i in ingredients:
        qty = float(i.stock_qty or 0)
        minimo = float(i.min_stock_qty or 0)
        costo = float(i.cost_per_unit or 0)
        result.append(InventoryStatusResponse(
            ingredient_id=i.id, nombre=i.name, unidad=i.unit,
            cantidad_actual=qty, cantidad_minima=minimo,
            costo_por_unidad=costo,
            valor_inventario=round(qty * costo, 2),
            proveedor=i.supplier_name, last_updated=i.last_updated,
            estado=estado_inventario(qty, minimo),
            alertas_activas=int(alertas.get(i.id, 0)),
            usado_en_platos=int(usos.get(i.id, 0)),
            track_inventory=bool(i.track_inventory),
        ))

    result.sort(key=lambda r: (_ORDEN_ESTADO.get(r.estado, 9), r.nombre.lower()))
    return result


@router.get("/{ingredient_id}", response_model=IngredientResponse)
def get_ingredient(
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_cashier)
):
    return _get_ingredient_for_user(db, ingredient_id, current_user)


@router.put("/{ingredient_id}", response_model=IngredientResponse)
def update_ingredient(
    ingredient_id: int,
    data: IngredientUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Actualiza los datos de un ingrediente.
    Si cambia cost_per_unit, se recalcula el cost_price de todos los platos
    que lo usan en su receta.
    """
    ingredient = _get_ingredient_for_user(db, ingredient_id, current_user)

    if data.unit is not None and data.unit not in VALID_UNITS:
        raise HTTPException(
            status_code=400,
            detail=f"Unidad inválida '{data.unit}'. Válidas: {', '.join(VALID_UNITS)}"
        )

    costo_cambio = (
        data.cost_per_unit is not None
        and float(data.cost_per_unit) != float(ingredient.cost_per_unit or 0)
    )
    # Platos primero, ingrediente después (orden global de bloqueo; evita
    # deadlock con una venta simultánea). Debe ir antes de tocar `ingredient`.
    productos = bloquear_productos_que_usan(db, ingredient.id) if costo_cambio else None

    if data.name is not None:
        ingredient.name = data.name
    if data.description is not None:
        ingredient.description = data.description
    if data.unit is not None:
        ingredient.unit = data.unit
    if data.min_stock_qty is not None:
        ingredient.min_stock_qty = data.min_stock_qty
    if data.cost_per_unit is not None:
        ingredient.cost_per_unit = data.cost_per_unit
    if data.supplier_name is not None:
        ingredient.supplier_name = data.supplier_name
    if data.supplier_phone is not None:
        ingredient.supplier_phone = data.supplier_phone
    if data.track_inventory is not None:
        ingredient.track_inventory = data.track_inventory
    if data.active is not None:
        ingredient.active = data.active
    ingredient.last_updated = datetime.utcnow()

    if costo_cambio:
        sincronizar_costo_productos(db, ingredient.id, productos)

    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.delete("/{ingredient_id}", status_code=204)
def delete_ingredient(
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    ingredient = _get_ingredient_for_user(db, ingredient_id, current_user, only_active=False)
    ingredient.active = False
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# RESTOCK
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/{ingredient_id}/restock", response_model=IngredientResponse)
def restock_ingredient(
    ingredient_id: int,
    data: RestockRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Recarga el stock de un ingrediente:
    - Suma la cantidad y opcionalmente actualiza costo y proveedor.
    - Registra el movimiento RESTOCK en ingredient_movements.
    - Resuelve las alertas de stock bajo si el nivel superó el mínimo.
    - Si cambió el costo, recalcula el costo de los platos que lo usan.
    """
    _get_ingredient_for_user(db, ingredient_id, current_user)
    user_id = current_user.id if not hasattr(current_user, "pin_hash") else None

    ingredient = restock_ingrediente(
        db,
        ingredient_id=ingredient_id,
        cantidad=data.cantidad,
        costo_unitario=data.costo_unitario,
        proveedor=data.proveedor,
        notas=data.notas,
        user_id=user_id,
    )
    db.commit()
    db.refresh(ingredient)
    return ingredient


# ─────────────────────────────────────────────────────────────────────────────
# MOVIMIENTOS DE INVENTARIO
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/{ingredient_id}/movements", response_model=List[IngredientMovementResponse])
def get_movements(
    ingredient_id: int,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(require_cashier)
):
    """Historial completo de movimientos de un ingrediente (ventas, restock, mermas, etc.)."""
    ingredient = _get_ingredient_for_user(db, ingredient_id, current_user, only_active=False)
    return db.query(IngredientMovement).filter(
        IngredientMovement.ingredient_id == ingredient.id,
        IngredientMovement.restaurant_id == ingredient.restaurant_id,
    ).order_by(
        IngredientMovement.created_at.desc(), IngredientMovement.id.desc()
    ).limit(limit).all()


# ─────────────────────────────────────────────────────────────────────────────
# ALERTAS DE STOCK
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/alerts/active", response_model=List[InventoryAlertResponse])
def get_active_alerts(
    restaurant_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(require_cashier)
):
    """
    Lista alertas de stock activas (no resueltas). Se generan al descontar
    stock en una venta (ver inventory_service.registrar_alertas_stock).
    """
    assert_restaurant_access(db, restaurant_id, current_user, "consultar alertas")
    return db.query(InventoryAlert).filter(
        InventoryAlert.restaurant_id == restaurant_id,
        InventoryAlert.resolved == False  # noqa: E712
    ).order_by(InventoryAlert.created_at.desc(), InventoryAlert.id.desc()).all()


@router.put("/alerts/{alert_id}/resolve", status_code=200)
def resolve_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Marca una alerta como resuelta manualmente."""
    alert = db.query(InventoryAlert).filter(InventoryAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alerta no encontrada")
    assert_object_belongs_to_tenant(alert, current_user, db, "alerta de inventario")
    alert.resolved = True
    alert.resolved_at = datetime.utcnow()
    db.commit()
    return {"message": "Alerta resuelta", "alert_id": alert_id}


# ─────────────────────────────────────────────────────────────────────────────
# RECETAS DE PLATOS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/recipe/{product_id}", response_model=RecipeResponse)
def get_recipe(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_cashier)
):
    """Devuelve la receta completa de un plato con su costo real y margen."""
    product = _get_product_for_user(db, product_id, current_user)

    items = db.query(RecipeItem).filter(RecipeItem.product_id == product_id).all()

    # Cargar todos los ingredientes en UNA sola query (evitar N+1)
    ingredient_ids = [item.ingredient_id for item in items]
    ingredients_map = {}
    if ingredient_ids:
        ing_list = db.query(Ingredient).filter(Ingredient.id.in_(ingredient_ids)).all()
        ingredients_map = {i.id: i for i in ing_list}

    costo_real = calcular_costo_real_plato(db, product_id)

    margen = None
    if costo_real > 0 and float(product.price) > 0:
        margen = round(((float(product.price) - costo_real) / float(product.price)) * 100, 2)

    recipe_items_resp = []
    for item in items:
        ing = ingredients_map.get(item.ingredient_id)
        item_cost = float(item.quantity_needed) * float(ing.cost_per_unit or 0) if ing else 0
        recipe_items_resp.append(RecipeItemResponse(
            id=item.id,
            product_id=item.product_id,
            ingredient_id=item.ingredient_id,
            quantity_needed=float(item.quantity_needed),
            notes=item.notes,
            ingredient_name=ing.name if ing else None,
            ingredient_unit=ing.unit if ing else None,
            ingredient_cost_per_unit=float(ing.cost_per_unit or 0) if ing else None,
            item_cost=round(item_cost, 4),
        ))

    return RecipeResponse(
        product_id=product.id,
        product_name=product.name,
        product_price=float(product.price),
        items=recipe_items_resp,
        costo_real_plato=round(costo_real, 4),
        margen_pct=margen,
    )


@router.post("/recipe/{product_id}", response_model=RecipeItemResponse, status_code=201)
def add_recipe_item(
    product_id: int,
    data: RecipeItemCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Añade un ingrediente a la receta de un plato y sincroniza su cost_price."""
    product = _get_product_for_user(db, product_id, current_user)
    ingredient = _get_ingredient_for_user(db, data.ingredient_id, current_user)

    if ingredient.restaurant_id != product.restaurant_id:
        raise HTTPException(
            status_code=400,
            detail="El ingrediente no pertenece al mismo restaurante que el producto"
        )

    existing = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id,
        RecipeItem.ingredient_id == data.ingredient_id
    ).first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail="Este ingrediente ya está en la receta del plato"
        )

    item = RecipeItem(
        product_id=product_id,
        ingredient_id=data.ingredient_id,
        quantity_needed=data.quantity_needed,
        notes=data.notes,
    )
    db.add(item)
    _sincronizar_costo_plato(db, product)
    db.commit()
    db.refresh(item)

    cost_per_unit = float(ingredient.cost_per_unit or 0)
    return RecipeItemResponse(
        id=item.id, product_id=item.product_id,
        ingredient_id=item.ingredient_id,
        quantity_needed=float(item.quantity_needed),
        notes=item.notes,
        ingredient_name=ingredient.name,
        ingredient_unit=ingredient.unit,
        ingredient_cost_per_unit=cost_per_unit,
        item_cost=round(float(item.quantity_needed) * cost_per_unit, 4),
    )


@router.delete("/recipe/{product_id}/{ingredient_id}", status_code=204)
def remove_recipe_item(
    product_id: int,
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Elimina un ingrediente de la receta de un plato y sincroniza su cost_price."""
    product = _get_product_for_user(db, product_id, current_user)
    item = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id,
        RecipeItem.ingredient_id == ingredient_id
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ítem de receta no encontrado")
    db.delete(item)
    _sincronizar_costo_plato(db, product)
    db.commit()
