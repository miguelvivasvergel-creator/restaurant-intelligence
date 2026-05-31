from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from app.db.session import get_db
from app.models.delivery_service_model import DeliveryService
from app.schemas.delivery_service_schema import (
    DeliveryServiceCreate,
    DeliveryServiceUpdate,
    DeliveryServiceResponse
)
from app.core.security import require_employee

router = APIRouter(prefix="/delivery-services", tags=["Delivery Services"])

@router.post("", response_model=DeliveryServiceResponse, status_code=status.HTTP_201_CREATED)
def create_delivery_service(
    service_data: DeliveryServiceCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Registra una nueva empresa externa de mensajería para el restaurante.
    """
    restaurant_id = current_user.restaurant_id
    if not restaurant_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El usuario no tiene un restaurante asignado"
        )
        
    # Verificar si ya existe una con el mismo nombre en este restaurante
    existing = db.query(DeliveryService).filter(
        DeliveryService.restaurant_id == restaurant_id,
        DeliveryService.name == service_data.name
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ya existe una empresa de mensajería con el nombre '{service_data.name}'"
        )

    db_service = DeliveryService(
        restaurant_id=restaurant_id,
        name=service_data.name,
        phone=service_data.phone,
        active=service_data.active
    )
    
    db.add(db_service)
    db.commit()
    db.refresh(db_service)
    return db_service


@router.get("", response_model=List[DeliveryServiceResponse])
def get_delivery_services(
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Obtiene la lista de todas las empresas de mensajería del restaurante.
    """
    restaurant_id = current_user.restaurant_id
    if not restaurant_id:
        return []
        
    return db.query(DeliveryService).filter(
        DeliveryService.restaurant_id == restaurant_id
    ).all()


@router.put("/{service_id}", response_model=DeliveryServiceResponse)
def update_delivery_service(
    service_id: int,
    service_data: DeliveryServiceUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Actualiza la información de una empresa de mensajería externa.
    """
    restaurant_id = current_user.restaurant_id
    
    db_service = db.query(DeliveryService).filter(
        DeliveryService.id == service_id,
        DeliveryService.restaurant_id == restaurant_id
    ).first()
    
    if not db_service:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa de mensajería no encontrada"
        )
        
    update_dict = service_data.dict(exclude_unset=True)
    for key, value in update_dict.items():
        setattr(db_service, key, value)
        
    db.commit()
    db.refresh(db_service)
    return db_service


@router.delete("/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_delivery_service(
    service_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Elimina una empresa de mensajería externa.
    """
    restaurant_id = current_user.restaurant_id
    
    db_service = db.query(DeliveryService).filter(
        DeliveryService.id == service_id,
        DeliveryService.restaurant_id == restaurant_id
    ).first()
    
    if not db_service:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empresa de mensajería no encontrada"
        )
        
    db.delete(db_service)
    db.commit()
    return None
