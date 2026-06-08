from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class RestaurantBase(BaseModel):
    name: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None
    transfer_instructions: Optional[str] = None
    whatsapp_phone_number_id: Optional[str] = None
    primary_color: Optional[str] = "#FF5733"
    gallery_urls: Optional[str] = None
    theme_config: Optional[str] = None

class RestaurantCreate(RestaurantBase):
    waiter_pin: Optional[str] = "1234"
    whatsapp_access_token: Optional[str] = None


class RestaurantUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None
    waiter_pin: Optional[str] = None
    transfer_instructions: Optional[str] = None
    active: Optional[bool] = None
    whatsapp_phone_number_id: Optional[str] = None
    whatsapp_access_token: Optional[str] = None
    primary_color: Optional[str] = None
    gallery_urls: Optional[str] = None
    theme_config: Optional[str] = None


class RestaurantResponse(RestaurantBase):
    id: int
    created_at: datetime
    active: bool
    has_whatsapp_token: bool = False

    class Config:
        from_attributes = True

class RestaurantPublic(BaseModel):
    id: int
    name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    logo_url: Optional[str] = None
    transfer_instructions: Optional[str] = None
    primary_color: Optional[str] = "#FF5733"
    gallery_urls: Optional[str] = None
    theme_config: Optional[str] = None
    is_open: bool = False

    class Config:
        from_attributes = True