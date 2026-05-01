from pydantic import BaseModel, Field
from typing import Optional


class ProductCreate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = Field(ge=0)
    stock: int = Field(ge=0)
    min_stock: int = Field(ge=0)
    category: Optional[str] = None
    image_url: Optional[str] = None
    restaurant_id: int


class ProductUpdate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = Field(ge=0)
    stock: int = Field(ge=0)
    min_stock: int = Field(ge=0)
    category: Optional[str] = None
    image_url: Optional[str] = None


class ProductResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    price: float
    stock: int
    min_stock: int
    active: bool
    category: Optional[str] = None
    image_url: Optional[str] = None
    restaurant_id: int

    class Config:
        from_attributes = True