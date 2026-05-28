from sqlalchemy.orm import Session
from sqlalchemy import text
from fastapi import HTTPException
from datetime import datetime

from app.models.product_model import Product
from app.models.restaurant_model import Restaurant


def _verify_product_permissions(db: Session, restaurant_id: int, current_user):
    # Si es staff, verificamos que pertenezca al restaurante
    is_staff = hasattr(current_user, "restaurant_id") and current_user.restaurant_id == restaurant_id
    
    # Si es dueño, verificamos que sea el propietario
    is_owner = False
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if restaurant and restaurant.owner_id == current_user.id:
        is_owner = True

    if not (is_staff or is_owner):
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para gestionar productos en este restaurante"
        )


def create_product_service(db: Session, product_data, current_user):
    _verify_product_permissions(db, product_data.restaurant_id, current_user)

    new_product = Product(
        name=product_data.name,
        description=product_data.description,
        price=product_data.price,
        cost_price=product_data.cost_price,   # Módulo 1 — margen de ganancia
        stock=product_data.stock,
        min_stock=product_data.min_stock,
        category=product_data.category,
        image_url=product_data.image_url,
        restaurant_id=product_data.restaurant_id,
        last_updated=datetime.utcnow()
    )

    db.add(new_product)
    db.commit()
    db.refresh(new_product)

    return new_product


def update_product_service(db: Session, product_id: int, product_data, current_user):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    _verify_product_permissions(db, product.restaurant_id, current_user)

    product.name = product_data.name
    product.description = product_data.description
    product.price = product_data.price
    product.cost_price = product_data.cost_price   # Módulo 1
    product.stock = product_data.stock
    product.min_stock = product_data.min_stock
    product.category = product_data.category
    product.image_url = product_data.image_url
    product.last_updated = datetime.utcnow()

    db.commit()

    # Sincronizar cost_price con FN_COSTO_REAL_PLATO si el plato tiene receta
    # (el trigger TRG_SYNC_PRODUCT_COST también lo hace al cambiar ingredientes)
    try:
        real_cost = db.execute(
            text("SELECT FN_COSTO_REAL_PLATO(:pid) FROM DUAL"),
            {"pid": product_id}
        ).scalar()
        if real_cost and float(real_cost) > 0:
            db.execute(
                text("UPDATE products SET cost_price = :cost WHERE id = :pid"),
                {"cost": float(real_cost), "pid": product_id}
            )
            db.commit()
    except Exception:
        pass  # Si la función Oracle no está disponible, usamos cost_price manual

    db.refresh(product)
    return product


def delete_product_service(db: Session, product_id: int, current_user):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    _verify_product_permissions(db, product.restaurant_id, current_user)

    product.active = False
    db.commit()

    return {"message": "Producto eliminado correctamente"}


def compute_margin(price: float, cost_price: float):
    """Calcula margen % y absoluto para el ProductResponse."""
    if price and cost_price and price > 0:
        margin_abs = float(price) - float(cost_price)
        margin_pct = (margin_abs / float(price)) * 100
        return round(margin_pct, 2), round(margin_abs, 4)
    return None, None