"""
app/routers/ingredients.py

Router para el sistema de inventario por ingredientes (Módulo 3).
Cubre: CRUD de ingredientes, recetas de platos, restock, movimientos y alertas.
Todos los endpoints llaman los procedimientos/funciones Oracle del script 002.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List, Optional
from datetime import date

logger = logging.getLogger("app.routers.ingredients")

from app.db.session import get_db
from app.models.ingredient_model import (
    Ingredient, RecipeItem, InventoryAlert, IngredientMovement
)
from app.models.product_model import Product
from app.schemas.ingredient_schema import (
    IngredientCreate, IngredientUpdate, IngredientResponse,
    RecipeItemCreate, RecipeItemResponse, RecipeResponse,
    RestockRequest, IngredientMovementResponse,
    InventoryAlertResponse, InventoryStatusResponse
)
from app.core.security import require_employee, require_manager

router = APIRouter(prefix="/ingredients", tags=["Ingredients & Inventory"])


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
    valid_units = ["kg", "g", "litros", "ml", "unidades", "porciones", "docena"]
    if data.unit not in valid_units:
        raise HTTPException(
            status_code=400,
            detail=f"Unidad inválida '{data.unit}'. Válidas: {', '.join(valid_units)}"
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
        else:
            # Reactivar ingrediente inactivo existente con los nuevos valores
            existing.active = True
            existing.description = data.description
            existing.unit = data.unit
            existing.stock_qty = data.stock_qty
            existing.min_stock_qty = data.min_stock_qty
            existing.cost_per_unit = data.cost_per_unit
            existing.supplier_name = data.supplier_name
            existing.supplier_phone = data.supplier_phone
            existing.track_inventory = data.track_inventory
            existing.last_updated = date.today()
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
    current_user=Depends(require_employee)
):
    """
    Lista el inventario de ingredientes con semáforo de estado.
    Usa VW_INVENTARIO_ESTADO (Oracle) para el estado (OK/PRECAUCION/BAJO/AGOTADO).
    Ordenado: agotados primero, luego bajos, luego OK.
    """
    try:
        rows = db.execute(
            text("""
                SELECT ingredient_id, nombre, unidad, cantidad_actual, cantidad_minima,
                       costo_por_unidad, valor_inventario, proveedor, last_updated,
                       estado, alertas_activas, usado_en_platos, track_inventory
                FROM VW_INVENTARIO_ESTADO
                WHERE restaurant_id = :rid
                ORDER BY
                    CASE estado WHEN 'AGOTADO' THEN 0 WHEN 'BAJO' THEN 1
                                WHEN 'PRECAUCION' THEN 2 ELSE 3 END,
                    nombre
            """),
            {"rid": restaurant_id}
        ).fetchall()

        return [
            InventoryStatusResponse(
                ingredient_id=r[0], nombre=r[1], unidad=r[2],
                cantidad_actual=float(r[3] or 0), cantidad_minima=float(r[4] or 0),
                costo_por_unidad=float(r[5] or 0), valor_inventario=float(r[6] or 0),
                proveedor=r[7], last_updated=r[8], estado=r[9],
                alertas_activas=r[10], usado_en_platos=r[11],
                track_inventory=bool(r[12])
            )
            for r in rows
        ]
    except Exception as e:
        logger.warning(f"Error accediendo a VW_INVENTARIO_ESTADO, usando fallback: {e}")
        # Fallback: consulta directa sin la vista
        ingredients = db.query(Ingredient).filter(
            Ingredient.restaurant_id == restaurant_id,
            Ingredient.active == True
        ).order_by(Ingredient.name).all()

        result = []
        for i in ingredients:
            qty = float(i.stock_qty or 0)
            mn = float(i.min_stock_qty or 0)
            if qty == 0:
                estado = "AGOTADO"
            elif qty < mn:
                estado = "BAJO"
            elif mn > 0 and qty < mn * 2:
                estado = "PRECAUCION"
            else:
                estado = "OK"

            result.append(InventoryStatusResponse(
                ingredient_id=i.id, nombre=i.name, unidad=i.unit,
                cantidad_actual=qty, cantidad_minima=mn,
                costo_por_unidad=float(i.cost_per_unit or 0),
                valor_inventario=round(qty * float(i.cost_per_unit or 0), 2),
                proveedor=i.supplier_name, last_updated=i.last_updated,
                estado=estado, alertas_activas=0, usado_en_platos=0,
                track_inventory=i.track_inventory
            ))
        return result


@router.get("/{ingredient_id}", response_model=IngredientResponse)
def get_ingredient(
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_employee)
):
    ingredient = db.query(Ingredient).filter(
        Ingredient.id == ingredient_id,
        Ingredient.active == True
    ).first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    return ingredient


@router.put("/{ingredient_id}", response_model=IngredientResponse)
def update_ingredient(
    ingredient_id: int,
    data: IngredientUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Actualiza los datos de un ingrediente.
    Si se cambia cost_per_unit, el trigger TRG_SYNC_PRODUCT_COST
    actualizará automáticamente el cost_price de todos los platos que lo usen.
    """
    ingredient = db.query(Ingredient).filter(
        Ingredient.id == ingredient_id,
        Ingredient.active == True
    ).first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")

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
    if data.active is not None:
        ingredient.active = data.active

    db.commit()
    db.refresh(ingredient)
    return ingredient


@router.delete("/{ingredient_id}", status_code=204)
def delete_ingredient(
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    ingredient = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")
    ingredient.active = False
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# RESTOCK (PRC_RESTOCK_INGREDIENTE)
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/{ingredient_id}/restock", response_model=IngredientResponse)
def restock_ingredient(
    ingredient_id: int,
    data: RestockRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Recarga el stock de un ingrediente.
    Llama a PRC_RESTOCK_INGREDIENTE (Oracle) que:
    - Actualiza stock_qty y opcionalmente cost_per_unit
    - Registra el movimiento en ingredient_movements (tipo RESTOCK)
    - Resuelve alertas de low_stock si el stock superó el mínimo
    """
    ingredient = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")

    user_id = current_user.id if not hasattr(current_user, "pin_hash") else None

    try:
        db.execute(
            text("""
                BEGIN
                    PKG_INVENTARIO.PRC_RESTOCK_INGREDIENTE(
                        :p_ingredient_id, :p_cantidad, :p_costo,
                        :p_proveedor, :p_notas, :p_user_id
                    );
                END;
            """),
            {
                "p_ingredient_id": ingredient_id,
                "p_cantidad": data.cantidad,
                "p_costo": data.costo_unitario,
                "p_proveedor": data.proveedor,
                "p_notas": data.notas,
                "p_user_id": user_id,
            }
        )
    except Exception:
        # Fallback manual si el proc Oracle no está disponible
        qty_before = float(ingredient.stock_qty)
        ingredient.stock_qty = qty_before + data.cantidad
        if data.costo_unitario is not None:
            ingredient.cost_per_unit = data.costo_unitario
        if data.proveedor:
            ingredient.supplier_name = data.proveedor
            
        # Registrar el movimiento manualmente (lo que haría Oracle)
        movement = IngredientMovement(
            restaurant_id=ingredient.restaurant_id,
            ingredient_id=ingredient.id,
            movement_type='RESTOCK',
            quantity_delta=data.cantidad,
            qty_before=qty_before,
            qty_after=ingredient.stock_qty,
            unit_cost=data.costo_unitario or ingredient.cost_per_unit,
            supplier_name=data.proveedor,
            notes=data.notas,
            created_by=user_id
        )
        db.add(movement)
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
    current_user=Depends(require_employee)
):
    """Historial completo de movimientos de un ingrediente (ventas, restock, mermas, etc.)."""
    return db.query(IngredientMovement).filter(
        IngredientMovement.ingredient_id == ingredient_id
    ).order_by(IngredientMovement.created_at.desc()).limit(limit).all()


# ─────────────────────────────────────────────────────────────────────────────
# ALERTAS DE STOCK
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/alerts/active", response_model=List[InventoryAlertResponse])
def get_active_alerts(
    restaurant_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(require_employee)
):
    """
    Lista alertas de stock activas (no resueltas).
    Las alertas son generadas por TRG_ALERT_LOW_INGREDIENT_STOCK (Oracle).
    """
    return db.query(InventoryAlert).filter(
        InventoryAlert.restaurant_id == restaurant_id,
        InventoryAlert.resolved == False
    ).order_by(InventoryAlert.created_at.desc()).all()


@router.put("/alerts/{alert_id}/resolve", status_code=200)
def resolve_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Marca una alerta como resuelta manualmente."""
    from datetime import date as date_type
    alert = db.query(InventoryAlert).filter(InventoryAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alerta no encontrada")
    alert.resolved = True
    alert.resolved_at = date_type.today()
    db.commit()
    return {"message": "Alerta resuelta", "alert_id": alert_id}


# ─────────────────────────────────────────────────────────────────────────────
# RECETAS DE PLATOS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/recipe/{product_id}", response_model=RecipeResponse)
def get_recipe(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_employee)
):
    """
    Devuelve la receta completa de un plato con el costo real calculado
    usando FN_COSTO_REAL_PLATO (Oracle).
    """
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    items = db.query(RecipeItem).filter(RecipeItem.product_id == product_id).all()

    # Cargar todos los ingredientes en UNA sola query (evitar N+1)
    ingredient_ids = [item.ingredient_id for item in items]
    ingredients_map = {}
    if ingredient_ids:
        ing_list = db.query(Ingredient).filter(Ingredient.id.in_(ingredient_ids)).all()
        ingredients_map = {i.id: i for i in ing_list}

    # Calcular costo real usando Oracle o manualmente
    try:
        costo_real = db.execute(
            text("SELECT PKG_INVENTARIO.FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
            {"pid": product_id}
        ).scalar()
        costo_real = float(costo_real or 0)
    except Exception:
        costo_real = sum(
            float(item.quantity_needed) * float(ingredients_map[item.ingredient_id].cost_per_unit)
            for item in items
            if item.ingredient_id in ingredients_map
        )

    margen = None
    if costo_real > 0 and float(product.price) > 0:
        margen = round(((float(product.price) - costo_real) / float(product.price)) * 100, 2)

    recipe_items_resp = []
    for item in items:
        ing = ingredients_map.get(item.ingredient_id)
        item_cost = float(item.quantity_needed) * float(ing.cost_per_unit) if ing else 0
        recipe_items_resp.append(RecipeItemResponse(
            id=item.id,
            product_id=item.product_id,
            ingredient_id=item.ingredient_id,
            quantity_needed=float(item.quantity_needed),
            notes=item.notes,
            ingredient_name=ing.name if ing else None,
            ingredient_unit=ing.unit if ing else None,
            ingredient_cost_per_unit=float(ing.cost_per_unit) if ing else None,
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
    """
    Añade un ingrediente a la receta de un plato.
    Después de añadir, sincroniza el cost_price del producto
    llamando FN_COSTO_REAL_PLATO (Oracle).
    """
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    ingredient = db.query(Ingredient).filter(
        Ingredient.id == data.ingredient_id,
        Ingredient.active == True
    ).first()
    if not ingredient:
        raise HTTPException(status_code=404, detail="Ingrediente no encontrado")

    # Verificar que el ingrediente pertenece al mismo restaurante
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
    db.commit()

    # Sincronizar cost_price del producto usando FN_COSTO_REAL_PLATO
    try:
        real_cost = db.execute(
            text("SELECT PKG_INVENTARIO.FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
            {"pid": product_id}
        ).scalar()
        if real_cost is not None:
            db.execute(
                text("UPDATE products SET cost_price = :cost WHERE id = :pid"),
                {"cost": float(real_cost), "pid": product_id}
            )
            db.commit()
    except Exception:
        pass

    db.refresh(item)

    return RecipeItemResponse(
        id=item.id, product_id=item.product_id,
        ingredient_id=item.ingredient_id,
        quantity_needed=float(item.quantity_needed),
        notes=item.notes,
        ingredient_name=ingredient.name,
        ingredient_unit=ingredient.unit,
        ingredient_cost_per_unit=float(ingredient.cost_per_unit),
        item_cost=round(float(item.quantity_needed) * float(ingredient.cost_per_unit), 4),
    )


@router.delete("/recipe/{product_id}/{ingredient_id}", status_code=204)
def remove_recipe_item(
    product_id: int,
    ingredient_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Elimina un ingrediente de la receta de un plato."""
    item = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id,
        RecipeItem.ingredient_id == ingredient_id
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ítem de receta no encontrado")
    db.delete(item)
    db.commit()
