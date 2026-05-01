from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class CustomerBase(BaseModel):
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None


class CustomerCreate(CustomerBase):
    pass


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[str] = None
    total_orders: Optional[int] = None
    total_spent: Optional[float] = None
    last_visit: Optional[datetime] = None


class CustomerResponse(CustomerBase):
    id: int
    restaurant_id: int
    total_orders: int
    total_spent: float
    last_visit: Optional[datetime] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
