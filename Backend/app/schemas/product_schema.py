from pydantic import BaseModel, Field
from typing import Optional


class ProductCreate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = Field(ge=0)
    # cost_price: costo de producción por porción — Módulo 1
    # Si el plato tiene receta de ingredientes, se actualiza automáticamente
    # vía TRG_SYNC_PRODUCT_COST. Si no, se ingresa manualmente.
    cost_price: float = Field(ge=0, default=0.0,
                              description="Costo de producción por porción. "
                                          "Se auto-sincroniza si hay receta de ingredientes.")
    stock: int = Field(ge=0)
    min_stock: int = Field(ge=0)
    category: Optional[str] = None
    image_url: Optional[str] = None
    restaurant_id: int


class ProductUpdate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = Field(ge=0)
    cost_price: float = Field(ge=0, default=0.0)
    stock: int = Field(ge=0)
    min_stock: int = Field(ge=0)
    category: Optional[str] = None
    image_url: Optional[str] = None


class ProductResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    price: float
    cost_price: float = 0.0
    # Campos calculados de margen — se populan en el endpoint si se solicita
    margin_pct: Optional[float] = None   # (price - cost) / price * 100
    margin_abs: Optional[float] = None   # price - cost (ganancia bruta por unidad)
    stock: int
    min_stock: int
    active: bool
    category: Optional[str] = None
    image_url: Optional[str] = None
    restaurant_id: int

    class Config:
        from_attributes = True