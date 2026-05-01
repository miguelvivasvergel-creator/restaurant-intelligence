from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional

class ExpenseBase(BaseModel):
    category: str  # Nomina, Insumos, Servicios, Renta, Otros
    amount: float = Field(gt=0)
    description: Optional[str] = None
    date: Optional[datetime] = None

class ExpenseCreate(ExpenseBase):
    restaurant_id: int

class ExpenseUpdate(BaseModel):
    category: Optional[str] = None
    amount: Optional[float] = Field(None, gt=0)
    description: Optional[str] = None
    date: Optional[datetime] = None

class ExpenseResponse(ExpenseBase):
    id: int
    restaurant_id: int
    user_id: Optional[int] = None
    staff_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True
