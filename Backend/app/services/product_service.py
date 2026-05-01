from sqlalchemy.orm import Session
from fastapi import HTTPException
from datetime import datetime

from app.models.product_model import Product
from app.models.restaurant_model import Restaurant


def create_product_service(db: Session, product_data, current_user):
    # Si es staff, verificamos que pertenezca al restaurante
    is_staff = hasattr(current_user, "restaurant_id") and current_user.restaurant_id == product_data.restaurant_id
    
    # Si es dueño, verificamos que sea el propietario
    is_owner = False
    restaurant = db.query(Restaurant).filter(Restaurant.id == product_data.restaurant_id).first()
    if restaurant and restaurant.owner_id == current_user.id:
        is_owner = True

    if not (is_staff or is_owner):
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para gestionar productos en este restaurante"
        )

    new_product = Product(
        name=product_data.name,
        description=product_data.description,
        price=product_data.price,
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

    is_staff = hasattr(current_user, "restaurant_id") and current_user.restaurant_id == product.restaurant_id
    is_owner = False
    restaurant = db.query(Restaurant).filter(Restaurant.id == product.restaurant_id).first()
    if restaurant and restaurant.owner_id == current_user.id:
        is_owner = True

    if not (is_staff or is_owner):
        raise HTTPException(status_code=403, detail="No tienes permiso para actualizar este producto")

    product.name = product_data.name
    product.description = product_data.description
    product.price = product_data.price
    product.stock = product_data.stock
    product.min_stock = product_data.min_stock
    product.category = product_data.category
    product.image_url = product_data.image_url
    product.last_updated = datetime.utcnow()

    db.commit()
    db.refresh(product)

    return product


def delete_product_service(db: Session, product_id: int, current_user):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    is_staff = hasattr(current_user, "restaurant_id") and current_user.restaurant_id == product.restaurant_id
    is_owner = False
    restaurant = db.query(Restaurant).filter(Restaurant.id == product.restaurant_id).first()
    if restaurant and restaurant.owner_id == current_user.id:
        is_owner = True

    if not (is_staff or is_owner):
        raise HTTPException(status_code=403, detail="No tienes permiso para eliminar este producto")

    product.active = False
    db.commit()

    return {"message": "Producto eliminado correctamente"}