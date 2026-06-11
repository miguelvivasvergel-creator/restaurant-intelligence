from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import asc, desc, func, text
from typing import Optional
from math import floor

from app.db.session import get_db
from app.models.product_model import Product
from app.models.ingredient_model import RecipeItem, Ingredient
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.schemas.product_schema import ProductCreate, ProductResponse, ProductUpdate
from app.core.security import require_employee, require_manager
from app.services.product_service import (
    create_product_service,
    update_product_service,
    delete_product_service
)
from app.services.pricing_engine import _load_json
from app.services.pizza_options import resolve_pizza_options

router = APIRouter(prefix="/products", tags=["Products"])


# ─────────────────────────────────────────────────────────────────────────────
# UTILIDAD: Cálculo de stock dinámico por ingredientes
# ─────────────────────────────────────────────────────────────────────────────

def _calcular_stock_disponible(db: Session, product_id: int) -> int:
    """
    Calcula cuántas porciones de un plato se pueden preparar
    según la materia prima disponible (ingredientes) y la receta.

    Intenta usar la función Oracle FN_CALCULAR_STOCK_DISPONIBLE.
    Si no está disponible, hace el cálculo equivalente en Python.
    """
    try:
        result = db.execute(
            text("SELECT PKG_INVENTARIO.FN_CALCULAR_STOCK_DISPONIBLE(:pid) FROM DUAL"),
            {"pid": product_id}
        ).scalar()
        return int(result or 0)
    except Exception:
        pass

    # Fallback Python: cálculo equivalente sin función Oracle
    recipe_items = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id
    ).all()

    if not recipe_items:
        return 0  # Sin receta = no hay stock disponible

    min_portions = None
    for item in recipe_items:
        ingredient = db.query(Ingredient).filter(
            Ingredient.id == item.ingredient_id,
            Ingredient.active == True
        ).first()

        if not ingredient or float(item.quantity_needed) <= 0:
            return 0  # Ingrediente inactivo o cantidad inválida

        portions = floor(float(ingredient.stock_qty) / float(item.quantity_needed))
        if min_portions is None or portions < min_portions:
            min_portions = portions

    return min_portions if min_portions is not None else 0


def _product_has_recipe(db: Session, product_id: int) -> bool:
    """Verifica si un producto tiene receta configurada."""
    count = db.query(RecipeItem).filter(
        RecipeItem.product_id == product_id
    ).count()
    return count > 0


def _product_ids_with_recipe(db: Session, product_ids: list) -> set:
    """
    M3 (anti N+1): devuelve, en UNA sola query, el conjunto de product_ids
    (de la lista dada) que tienen al menos un item de receta.
    """
    if not product_ids:
        return set()
    rows = db.query(RecipeItem.product_id).filter(
        RecipeItem.product_id.in_(product_ids)
    ).distinct().all()
    return {r[0] for r in rows}


def _products_with_low_ingredient(db: Session, product_ids: list) -> set:
    """
    M3 (anti N+1): en UNA sola query, devuelve los product_ids cuya receta tiene
    al menos un ingrediente en o por debajo de su stock mínimo.
    Conserva exactamente la comparación stock_qty <= min_stock_qty.
    """
    if not product_ids:
        return set()
    rows = db.query(RecipeItem.product_id).join(
        Ingredient, Ingredient.id == RecipeItem.ingredient_id
    ).filter(
        RecipeItem.product_id.in_(product_ids),
        Ingredient.stock_qty <= Ingredient.min_stock_qty
    ).distinct().all()
    return {r[0] for r in rows}


def _stock_disponible_batch(db: Session, product_ids: list) -> dict:
    """
    Calcula el stock disponible de MUCHOS productos en 2 queries (no una función
    Oracle por producto). Replica exactamente la lógica del fallback Python de
    `_calcular_stock_disponible`:
      - sin receta -> 0
      - algún ingrediente inactivo/inexistente o quantity_needed <= 0 -> 0
      - si no, min(floor(stock_qty / quantity_needed)) sobre la receta
    """
    from collections import defaultdict
    result = {pid: 0 for pid in product_ids}
    if not product_ids:
        return result

    items = db.query(RecipeItem).filter(RecipeItem.product_id.in_(product_ids)).all()
    ing_ids = {it.ingredient_id for it in items}
    ingredients = {}
    if ing_ids:
        for ing in db.query(Ingredient).filter(Ingredient.id.in_(ing_ids)).all():
            ingredients[ing.id] = ing

    by_product = defaultdict(list)
    for it in items:
        by_product[it.product_id].append(it)

    for pid in product_ids:
        recipe = by_product.get(pid)
        if not recipe:
            result[pid] = 0
            continue
        min_portions = None
        invalid = False
        for it in recipe:
            ing = ingredients.get(it.ingredient_id)
            if not ing or not ing.active or float(it.quantity_needed) <= 0:
                invalid = True
                break
            portions = floor(float(ing.stock_qty) / float(it.quantity_needed))
            if min_portions is None or portions < min_portions:
                min_portions = portions
        result[pid] = 0 if invalid else (min_portions if min_portions is not None else 0)
    return result


def _enrich_product_response(
    db: Session,
    product,
    has_recipe: Optional[bool] = None,
    stock_disponible: Optional[int] = None,
) -> dict:
    """
    Enriquece un producto con stock dinámico y estado de receta.

    `has_recipe` y `stock_disponible` pueden pasarse precalculados (ver
    `_product_ids_with_recipe` y `_stock_disponible_batch`) para evitar una query
    por producto en listados; si son None, se calculan aquí.
    """
    if stock_disponible is None:
        stock_disponible = _calcular_stock_disponible(db, product.id)
    if has_recipe is None:
        has_recipe = _product_has_recipe(db, product.id)

    # Calcular margen
    margin_pct = None
    margin_abs = None
    if product.price and product.cost_price and float(product.price) > 0:
        margin_abs = round(float(product.price) - float(product.cost_price), 4)
        margin_pct = round((margin_abs / float(product.price)) * 100, 2)

    return {
        "id": product.id,
        "name": product.name,
        "description": product.description,
        "price": float(product.price),
        "cost_price": float(product.cost_price or 0),
        "margin_pct": margin_pct,
        "margin_abs": margin_abs,
        "stock_disponible": stock_disponible,
        "has_recipe": has_recipe,
        "active": product.active,
        "category": product.category,
        "image_url": product.image_url,
        "restaurant_id": product.restaurant_id,
        # Constructor de Pizzas — debe llegar al frontend para activar el modal
        "modifiers_config": product.modifiers_config,
    }


def _get_user_restaurant_ids(db: Session, current_user) -> list:
    """Obtiene la lista de restaurant_ids accesibles por el usuario."""
    restaurant_ids = set()
    if getattr(current_user, 'restaurant_id', None):
        restaurant_ids.add(current_user.restaurant_id)
    if getattr(current_user, 'role', '') == "admin":
        owned = db.query(Restaurant.id).filter(Restaurant.owner_id == current_user.id).all()
        for r in owned:
            restaurant_ids.add(r.id)
    return list(restaurant_ids)


# ─────────────────────────────────────────────────────────────────────────────
# ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@router.post("", response_model=ProductResponse)
def create_product(
    product: ProductCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    new_product = create_product_service(db, product, current_user)
    return _enrich_product_response(db, new_product)


@router.get("")
def get_products(
    skip: int = 0,
    limit: int = 10,
    name: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    order_by: Optional[str] = "id",
    order: Optional[str] = "asc",
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    restaurant_ids = _get_user_restaurant_ids(db, current_user)

    if not restaurant_ids:
        raise HTTPException(status_code=403, detail="Debes crear un restaurante primero")

    query = db.query(Product).filter(
        Product.restaurant_id.in_(restaurant_ids),
        Product.active == True
    )

    if name:
        query = query.filter(Product.name.ilike(f"%{name}%"))

    if min_price is not None:
        query = query.filter(Product.price >= min_price)

    if max_price is not None:
        query = query.filter(Product.price <= max_price)

    total = query.count()

    if hasattr(Product, order_by):
        column = getattr(Product, order_by)
        query = query.order_by(desc(column) if order == "desc" else asc(column))

    items = query.offset(skip).limit(limit).all()

    # M3: una sola query para saber qué productos tienen receta (evita N+1)
    ids = [p.id for p in items]
    recipe_ids = _product_ids_with_recipe(db, ids)
    stock_map = _stock_disponible_batch(db, ids)
    enriched = [
        _enrich_product_response(db, p, has_recipe=p.id in recipe_ids, stock_disponible=stock_map.get(p.id, 0))
        for p in items
    ]

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": enriched
    }


@router.get("/stats")
def product_stats(
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    restaurant_ids = _get_user_restaurant_ids(db, current_user)

    if not restaurant_ids:
        raise HTTPException(status_code=403, detail="Debes crear un restaurante primero")

    products = db.query(Product).filter(
        Product.restaurant_id.in_(restaurant_ids),
        Product.active == True
    ).all()

    total_products = len(products)
    prices = [float(p.price) for p in products]
    average_price = round(sum(prices) / total_products, 2) if total_products else 0
    min_price_val = min(prices) if prices else 0
    max_price_val = max(prices) if prices else 0

    # Estadísticas basadas en stock dinámico (ingredientes)
    sin_receta = 0
    con_stock_bajo = 0     # Producto cuya receta tiene algún ingrediente bajo mínimo
    stock_saludable = 0
    total_inventory_value = 0

    # M3: queries en bloque en lugar de N+N por producto/ingrediente
    all_ids = [p.id for p in products]
    recipe_ids = _product_ids_with_recipe(db, all_ids)
    low_ing_ids = _products_with_low_ingredient(db, list(recipe_ids))
    stock_map = _stock_disponible_batch(db, all_ids)

    for p in products:
        if p.id not in recipe_ids:
            sin_receta += 1
            continue

        stock_disp = stock_map.get(p.id, 0)
        total_inventory_value += float(p.price) * stock_disp

        ingredient_bajo = p.id in low_ing_ids

        if ingredient_bajo or stock_disp == 0:
            con_stock_bajo += 1
        else:
            stock_saludable += 1

    return {
        "total_products": total_products,
        "average_price": average_price,
        "min_price": min_price_val,
        "max_price": max_price_val,
        "total_inventory_value": round(total_inventory_value, 2),
        "sin_receta": sin_receta,
        "con_stock_bajo": con_stock_bajo,
        "stock_saludable": stock_saludable,
    }


@router.get("/low-stock")
def get_low_stock_products(
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Retorna productos con stock bajo: aquellos cuya receta tiene
    algún ingrediente por debajo de su stock mínimo, o stock_disponible = 0.
    """
    restaurant_ids = _get_user_restaurant_ids(db, current_user)

    if not restaurant_ids:
        raise HTTPException(status_code=403, detail="Debes crear un restaurante primero")

    products = db.query(Product).filter(
        Product.restaurant_id.in_(restaurant_ids),
        Product.active == True
    ).all()

    # M3: precarga en bloque (receta + ingredientes bajos + stock) en lugar de N+N
    all_ids = [p.id for p in products]
    recipe_ids = _product_ids_with_recipe(db, all_ids)
    low_ing_ids = _products_with_low_ingredient(db, list(recipe_ids))
    stock_map = _stock_disponible_batch(db, all_ids)

    low_stock_products = []
    for p in products:
        enriched = _enrich_product_response(db, p, has_recipe=p.id in recipe_ids, stock_disponible=stock_map.get(p.id, 0))
        # Sin receta o stock disponible 0 = problema
        if not enriched["has_recipe"] or enriched["stock_disponible"] == 0:
            low_stock_products.append(enriched)
            continue

        # Algún ingrediente de la receta bajo su mínimo
        if p.id in low_ing_ids:
            low_stock_products.append(enriched)

    return {
        "low_stock_count": len(low_stock_products),
        "products": low_stock_products
    }


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    product: ProductUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    updated = update_product_service(db, product_id, product, current_user)
    return _enrich_product_response(db, updated)


@router.delete("/{product_id}", status_code=204)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    return delete_product_service(db, product_id, current_user)


@router.get("/public/{restaurant_id}")
def get_products_public(
    restaurant_id: int,
    db: Session = Depends(get_db)
):
    products = db.query(Product).filter(
        Product.restaurant_id == restaurant_id,
        Product.active == True
    ).all()
    # Mejora #3 (anti N+1): una sola query para "tiene receta" en vez de una por
    # producto. Es el endpoint que consumen los clientes en el menú público.
    ids = [p.id for p in products]
    recipe_ids = _product_ids_with_recipe(db, ids)
    stock_map = _stock_disponible_batch(db, ids)
    return [
        _enrich_product_response(db, p, has_recipe=p.id in recipe_ids, stock_disponible=stock_map.get(p.id, 0))
        for p in products
    ]


@router.get("/public/{restaurant_id}/pizza-options/{product_id}")
def get_pizza_options_public(
    restaurant_id: int,
    product_id: int,
    db: Session = Depends(get_db)
):
    """
    Fase 1 — Soporte de inventario para el constructor de pizzas.

    Para un producto configurable de pizza, devuelve sus grupos de sabores con
    cada sabor RESUELTO a su producto real ('Sabores Pizza'): id, foto,
    descripción, stock disponible y si está disponible para pedir.

    Habilita el flujo "estilo Rappi": ver todos los sabores con foto y agotar los
    que no tengan stock. El `product_id` que devuelve es el que el frontend manda
    luego en `slice_assignments` para el descuento de inventario por porción.
    """
    product = db.query(Product).filter(
        Product.id == product_id,
        Product.restaurant_id == restaurant_id,
        Product.active == True
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    config = _load_json(product.modifiers_config)
    if not config or not config.get("flavor_groups"):
        raise HTTPException(
            status_code=400,
            detail="El producto no es una pizza configurable"
        )

    # Catálogo de sabores del restaurante (productos 'Sabores Pizza').
    flavor_products = db.query(Product).filter(
        Product.restaurant_id == restaurant_id,
        Product.category == "Sabores Pizza",
        Product.active == True
    ).all()
    catalog = [{
        "id": p.id,
        "name": p.name,
        "price": float(p.price),
        "image_url": p.image_url,
        "description": p.description,
    } for p in flavor_products]

    flavor_ids = [p.id for p in flavor_products]
    recipe_ids = _product_ids_with_recipe(db, flavor_ids)
    stock_map = _stock_disponible_batch(db, flavor_ids)

    product_view = {
        "id": product.id,
        "name": product.name,
        "price": float(product.price),
        "image_url": product.image_url,
        "description": product.description,
    }

    return resolve_pizza_options(product_view, config, catalog, recipe_ids, stock_map)