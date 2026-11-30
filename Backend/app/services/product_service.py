from sqlalchemy.orm import Session
from fastapi import HTTPException
from datetime import datetime

from app.models.product_model import Product
from app.core.tenant_policy import assert_restaurant_access
from app.services.audit_service import (
    log_event,
    ACTION_PRICE_CHANGED,
    ACTION_PRODUCT_DELETED,
)


def _verify_product_permissions(db: Session, restaurant_id: int, current_user):
    """Política central de tenant (dueño del restaurante o personal asignado a él)."""
    assert_restaurant_access(db, restaurant_id, current_user, "gestionar productos")


def _validar_margen(price, cost) -> None:
    """
    Antes TRG_VALIDATE_MARGIN (Oracle): no se permite guardar un plato cuyo
    precio sea menor o igual a su costo — se vendería a pérdida garantizada.
    Si no hay costo cargado (0/None) no se valida: falta el dato, no hay pérdida.
    """
    price = float(price or 0)
    cost = float(cost or 0)
    if cost > 0 and price > 0 and price <= cost:
        raise HTTPException(
            status_code=400,
            detail=(
                f"El precio (${price:,.0f}) debe ser mayor al costo del plato (${cost:,.0f}). "
                "Sube el precio o revisa la receta."
            ),
        )


def create_product_service(db: Session, product_data, current_user):
    _verify_product_permissions(db, product_data.restaurant_id, current_user)
    _validar_margen(product_data.price, product_data.cost_price)

    new_product = Product(
        name=product_data.name,
        description=product_data.description,
        price=product_data.price,
        cost_price=product_data.cost_price,   # Módulo 1 — margen de ganancia
        # stock y min_stock eliminados — inventario via ingredientes
        category=product_data.category,
        image_url=product_data.image_url,
        restaurant_id=product_data.restaurant_id,
        last_updated=datetime.utcnow()
    )

    db.add(new_product)
    db.commit()
    db.refresh(new_product)

    return new_product


def calcular_costo_real_plato(db: Session, product_id: int) -> float:
    """
    Calcula el costo real de un plato sumando el costo de sus ingredientes.
    (Única fuente de verdad - Fase 2 Postgres)
    """
    from app.models.ingredient_model import RecipeItem, Ingredient

    recipe_items = db.query(RecipeItem).filter(RecipeItem.product_id == product_id).all()
    if not recipe_items:
        return 0.0

    ingredient_ids = [ri.ingredient_id for ri in recipe_items]
    ingredients = db.query(Ingredient).filter(Ingredient.id.in_(ingredient_ids)).all()
    ingredients_map = {ing.id: ing for ing in ingredients}

    total_cost = 0.0
    for ri in recipe_items:
        ing = ingredients_map.get(ri.ingredient_id)
        if ing:
            cost_per_unit = float(ing.cost_per_unit) if ing.cost_per_unit is not None else 0.0
            total_cost += float(ri.quantity_needed) * cost_per_unit

    return total_cost


def update_product_service(db: Session, product_id: int, product_data, current_user):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    _verify_product_permissions(db, product.restaurant_id, current_user)

    # Auditoría: el cambio de precio queda registrado ANTES de pisarlo
    # (atómico con el commit de la actualización).
    old_price = float(product.price or 0)
    new_price = float(product_data.price or 0)
    if round(old_price, 2) != round(new_price, 2):
        log_event(
            db, product.restaurant_id, ACTION_PRICE_CHANGED, actor=current_user,
            entity="producto", entity_id=product.id,
            detail=f"'{product.name}': precio ${old_price:,.0f} -> ${new_price:,.0f}",
            commit=False,
        )

    # Si el plato tiene receta, su costo real manda sobre el costo manual.
    real_cost = calcular_costo_real_plato(db, product_id)
    new_cost = real_cost if real_cost > 0 else product_data.cost_price

    # Igual que el trigger original: se valida solo si cambió precio o costo,
    # para no bloquear ediciones de nombre/foto de un plato ya existente.
    cost_changed = round(float(new_cost or 0), 2) != round(float(product.cost_price or 0), 2)
    if round(old_price, 2) != round(new_price, 2) or cost_changed:
        _validar_margen(new_price, new_cost)

    product.name = product_data.name
    product.description = product_data.description
    product.price = product_data.price
    product.cost_price = new_cost
    product.category = product_data.category
    product.image_url = product_data.image_url
    product.last_updated = datetime.utcnow()

    db.commit()   # una sola transacción: datos + costo + auditoría de precio
    db.refresh(product)
    return product


def delete_product_service(db: Session, product_id: int, current_user):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    _verify_product_permissions(db, product.restaurant_id, current_user)

    product.active = False
    log_event(
        db, product.restaurant_id, ACTION_PRODUCT_DELETED, actor=current_user,
        entity="producto", entity_id=product.id,
        detail=f"Producto '{product.name}' eliminado del catálogo",
        commit=False,
    )
    db.commit()

    return {"message": "Producto eliminado correctamente"}


def compute_margin(price: float, cost_price: float):
    """Calcula margen % y absoluto para el ProductResponse."""
    if price and cost_price and price > 0:
        margin_abs = float(price) - float(cost_price)
        margin_pct = (margin_abs / float(price)) * 100
        return round(margin_pct, 2), round(margin_abs, 4)
    return None, None