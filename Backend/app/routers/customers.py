from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime

from app.db.session import get_db
from app.models.customer_model import Customer
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.schemas.customer_schema import CustomerCreate, CustomerUpdate, CustomerResponse
from app.core.security import require_sales_staff

router = APIRouter(prefix="/customers", tags=["Customers"])


def _get_restaurant(db: Session, current_user) -> Restaurant:
    """Obtiene el restaurante activo del usuario. Lanza 404 si no existe."""
    if current_user.restaurant_id:
        restaurant = db.query(Restaurant).filter(
            Restaurant.id == current_user.restaurant_id,
            Restaurant.active == True
        ).first()
        if restaurant:
            return restaurant

    restaurant = db.query(Restaurant).filter(
        Restaurant.owner_id == current_user.id,
        Restaurant.active == True
    ).first()
    
    if not restaurant:
        raise HTTPException(status_code=404, detail="No tienes un restaurante activo configurado")
    return restaurant


# =========================
# LISTAR CLIENTES
# =========================
@router.get("", response_model=List[CustomerResponse])
def get_customers(
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    restaurant = _get_restaurant(db, current_user)
    return db.query(Customer).filter(
        Customer.restaurant_id == restaurant.id
    ).order_by(Customer.name).all()


# =========================
# OBTENER CLIENTE POR ID
# =========================
@router.get("/{customer_id}", response_model=CustomerResponse)
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    restaurant = _get_restaurant(db, current_user)
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.restaurant_id == restaurant.id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return customer


# =========================
# OBTENER HISTORIAL DE ORDENES DEL CLIENTE
# =========================
@router.get("/{customer_id}/sales")
def get_customer_sales(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    from app.models.sale_model import Sale
    restaurant = _get_restaurant(db, current_user)
    
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.restaurant_id == restaurant.id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    sales = db.query(Sale).filter(
        Sale.customer_id == customer_id,
        Sale.restaurant_id == restaurant.id
    ).order_by(Sale.created_at.desc()).all()
    
    return sales


# =========================
# CREAR CLIENTE
# =========================
@router.post("", response_model=CustomerResponse, status_code=201)
def create_customer(
    customer_data: CustomerCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    restaurant = _get_restaurant(db, current_user)

    # Evitar duplicados (Email o Teléfono) dentro del mismo restaurante
    if customer_data.email:
        existing_email = db.query(Customer).filter(
            Customer.restaurant_id == restaurant.id,
            Customer.email == customer_data.email
        ).first()
        if existing_email:
            raise HTTPException(status_code=400, detail="Ya existe un cliente con ese correo")
            
    if customer_data.phone:
        existing_phone = db.query(Customer).filter(
            Customer.restaurant_id == restaurant.id,
            Customer.phone == customer_data.phone
        ).first()
        if existing_phone:
            raise HTTPException(status_code=400, detail="Ya existe un cliente con ese teléfono")

    new_customer = Customer(
        **customer_data.dict(),
        restaurant_id=restaurant.id,
        status="Nuevo",
        total_orders=0,
        total_spent=0.0,
    )
    db.add(new_customer)
    db.commit()
    db.refresh(new_customer)

    # Disparar Webhook a n8n en segundo plano
    from app.core.webhooks import trigger_new_customer_webhook
    from app.schemas.customer_schema import CustomerResponse
    from fastapi.encoders import jsonable_encoder

    # Serializar correctamente el modelo SQLAlchemy
    response_data = CustomerResponse.model_validate(new_customer).model_dump()
    trigger_new_customer_webhook(background_tasks, jsonable_encoder(response_data))

    return new_customer


# =========================
# ACTUALIZAR CLIENTE
# =========================
@router.put("/{customer_id}", response_model=CustomerResponse)
def update_customer(
    customer_id: int,
    customer_data: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    restaurant = _get_restaurant(db, current_user)
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.restaurant_id == restaurant.id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    update_fields = customer_data.dict(exclude_unset=True)
    if not update_fields:
        raise HTTPException(status_code=400, detail="No se enviaron campos para actualizar")

    for field, value in update_fields.items():
        setattr(customer, field, value)

    db.commit()
    db.refresh(customer)
    return customer


# =========================
# ELIMINAR CLIENTE
# =========================
@router.delete("/{customer_id}/", status_code=204)
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_sales_staff)
):
    restaurant = _get_restaurant(db, current_user)
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.restaurant_id == restaurant.id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    db.delete(customer)
    db.commit()
