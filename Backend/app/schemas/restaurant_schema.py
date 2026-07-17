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
    bot_config: Optional[str] = None  # JSON string; ver app/core/bot_config.py
    # Datos de facturación (documento equivalente POS). Todo opcional.
    legal_name: Optional[str] = None
    nit: Optional[str] = None
    tax_mode: Optional[str] = "none"           # none | inc8 | iva19
    tax_regime_label: Optional[str] = None
    tip_suggestion_pct: Optional[int] = 10
    invoice_prefix: Optional[str] = "POS"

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
    bot_config: Optional[str] = None  # JSON string; ver app/core/bot_config.py
    # Datos de facturación
    legal_name: Optional[str] = None
    nit: Optional[str] = None
    tax_mode: Optional[str] = None
    tax_regime_label: Optional[str] = None
    tip_suggestion_pct: Optional[int] = None
    invoice_prefix: Optional[str] = None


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