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


def _enrich_product_response(db: Session, product) -> dict:
    """Enriquece un producto con stock dinámico y estado de receta."""
    stock_disponible = _calcular_stock_disponible(db, product.id)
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

    # Enriquecer cada producto con stock dinámico
    enriched = [_enrich_product_response(db, p) for p in items]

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

    for p in products:
        has_recipe = _product_has_recipe(db, p.id)
        if not has_recipe:
            sin_receta += 1
            continue

        stock_disp = _calcular_stock_disponible(db, p.id)
        total_inventory_value += float(p.price) * stock_disp

        # Verificar si algún ingrediente de la receta está bajo su mínimo
        recipe_items = db.query(RecipeItem).filter(
            RecipeItem.product_id == p.id
        ).all()
        ingredient_bajo = False
        for ri in recipe_items:
            ing = db.query(Ingredient).filter(
                Ingredient.id == ri.ingredient_id
            ).first()
            if ing and float(ing.stock_qty) <= float(ing.min_stock_qty):
                ingredient_bajo = True
                break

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

    low_stock_products = []
    for p in products:
        enriched = _enrich_product_response(db, p)
        # Sin receta o stock disponible 0 = problema
        if not enriched["has_recipe"] or enriched["stock_disponible"] == 0:
            low_stock_products.append(enriched)
            continue

        # Verificar ingredientes bajo su mínimo
        recipe_items = db.query(RecipeItem).filter(
            RecipeItem.product_id == p.id
        ).all()
        for ri in recipe_items:
            ing = db.query(Ingredient).filter(
                Ingredient.id == ri.ingredient_id
            ).first()
            if ing and float(ing.stock_qty) <= float(ing.min_stock_qty):
                low_stock_products.append(enriched)
                break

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
    return [_enrich_product_response(db, p) for p in products]