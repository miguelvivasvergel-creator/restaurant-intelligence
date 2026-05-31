from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class StaffBase(BaseModel):
    name: str
    role: str
    pin: str
    salary: float = 0
    salary_type: str = "diario"
    active: bool = True

class StaffCreate(StaffBase):
    pass

class StaffUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    pin: Optional[str] = None
    salary: Optional[float] = None
    salary_type: Optional[str] = None
    active: Optional[bool] = None

class StaffResponse(BaseModel):
    id: int
    name: str
    role: str
    salary: float
    salary_type: str
    active: bool
    restaurant_id: int
    created_at: datetime
    availability: Optional[str] = None

    class Config:
        from_attributes = True

class StaffPublic(BaseModel):
    id: int
    name: str
    role: str
    # PIN is explicitly excluded from public responses

class StaffPinRequest(BaseModel):
    pin: str
