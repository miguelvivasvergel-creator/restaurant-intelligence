from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class DeliveryServiceBase(BaseModel):
    name: str
    phone: str
    active: Optional[bool] = True

class DeliveryServiceCreate(DeliveryServiceBase):
    pass

class DeliveryServiceUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    active: Optional[bool] = None

class DeliveryServiceResponse(DeliveryServiceBase):
    id: int
    restaurant_id: int
    created_at: datetime

    class Config:
        from_attributes = True
