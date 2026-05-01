from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class RestaurantBase(BaseModel):
    name: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None


class RestaurantCreate(RestaurantBase):
    waiter_pin: Optional[str] = "1234"


class RestaurantUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None
    waiter_pin: Optional[str] = None
    active: Optional[bool] = None


class RestaurantResponse(RestaurantBase):
    id: int
    created_at: datetime
    active: bool

    class Config:
        from_attributes = True

class RestaurantPublic(BaseModel):
    id: int
    name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None

    class Config:
        from_attributes = True