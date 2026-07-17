from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.schemas.restaurant_schema import (
    RestaurantCreate,
    RestaurantUpdate,
    RestaurantResponse,
    RestaurantPublic
)
from app.core.security import require_employee, require_manager

router = APIRouter(prefix="/restaurants", tags=["Restaurants"])


# =========================
# CREATE RESTAURANT
# =========================
@router.post("", response_model=RestaurantResponse)
def create_restaurant(
    restaurant: RestaurantCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager)
):
    restaurant_data = restaurant.dict()
    
    if "whatsapp_access_token" in restaurant_data:
        token = restaurant_data.pop("whatsapp_access_token")
        if token:
            from app.core.whatsapp_security import encrypt_whatsapp_token
            restaurant_data["whatsapp_access_token"] = encrypt_whatsapp_token(token)

    new_restaurant = Restaurant(
        **restaurant_data,
        owner_id=current_user.id
    )

    db.add(new_restaurant)
    db.commit()
    db.refresh(new_restaurant)

    return new_restaurant


# =========================
# GET MY RESTAURANTS
# =========================
@router.get("", response_model=list[RestaurantResponse])
def get_restaurants(
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    # Si el usuario tiene un restaurant_id directo (Empleado o Usuario vinculado)
    if hasattr(current_user, "restaurant_id") and current_user.restaurant_id:
        restaurant = db.query(Restaurant).filter(Restaurant.id == current_user.restaurant_id).first()
        return [restaurant] if restaurant else []
    
    # Si es un dueño (User) con múltiples restaurantes
    return db.query(Restaurant).filter(
        Restaurant.owner_id == current_user.id
    ).all()


# =========================
# GET RESTAURANT BY ID
# =========================
@router.get("/{restaurant_id}", response_model=RestaurantResponse)
def get_restaurant(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    # Verificamos si el usuario tiene permiso sobre este restaurante específico
    is_staff_of_this = hasattr(current_user, "restaurant_id") and current_user.restaurant_id == restaurant_id
    is_owner_of_this = False
    
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found")
        
    if hasattr(current_user, "id") and restaurant.owner_id == current_user.id:
        is_owner_of_this = True

    if not (is_staff_of_this or is_owner_of_this):
        raise HTTPException(status_code=403, detail="No tienes permiso para ver este restaurante")

    return restaurant


# =========================
# UPDATE RESTAURANT
# =========================
@router.put("/{restaurant_id}", response_model=RestaurantResponse)
def update_restaurant(
    restaurant_id: int,
    restaurant_data: RestaurantUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    # Solo el dueño o un admin pueden actualizar el restaurante
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found")

    is_owner = hasattr(current_user, "id") and restaurant.owner_id == current_user.id
    is_admin = getattr(current_user, "role", "").lower() in ["admin", "administrador"]

    if not (is_owner or is_admin):
        raise HTTPException(status_code=403, detail="Solo el dueño o un administrador pueden actualizar el restaurante")

    update_data = restaurant_data.dict(exclude_unset=True)

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No se enviaron campos para actualizar"
        )

    # Defensa: logo/galería deben ser ENLACES cortos, no imágenes base64 incrustadas
    # (evita un crash de Oracle ORA-01461 por exceder el tamaño de columna).
    for _fld in ("gallery_urls", "logo_url"):
        _val = update_data.get(_fld)
        if isinstance(_val, str):
            if "data:image" in _val or ";base64," in _val:
                raise HTTPException(
                    status_code=400,
                    detail="Las imágenes deben subirse como archivos (se guardan como enlaces), no pegarse como base64. Usa el botón 'Subir imágenes'."
                )
            if len(_val) > 1900:
                raise HTTPException(
                    status_code=400,
                    detail="La lista de imágenes es demasiado larga. Usa menos imágenes."
                )

    if "whatsapp_access_token" in update_data:
        token = update_data.pop("whatsapp_access_token")
        if token:
            from app.core.whatsapp_security import encrypt_whatsapp_token
            restaurant.whatsapp_access_token = encrypt_whatsapp_token(token)

    for field, value in update_data.items():
        setattr(restaurant, field, value)

    db.commit()
    db.refresh(restaurant)

    return restaurant


@router.get("/public/{restaurant_id}", response_model=RestaurantPublic)
def get_restaurant_public(
    restaurant_id: int,
    db: Session = Depends(get_db)
):
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found")

    from app.models.sale_model import CashSession
    cash_session = db.query(CashSession).filter(
        CashSession.restaurant_id == restaurant_id,
        CashSession.status == "open"
    ).first()

    restaurant.is_open = cash_session is not None
    return restaurant