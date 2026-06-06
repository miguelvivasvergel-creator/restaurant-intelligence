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
    # stock y min_stock ELIMINADOS — el inventario se controla
    # a nivel de ingredientes (tabla ingredients + recipe_items)
    category: Optional[str] = None
    image_url: Optional[str] = None
    modifiers_config: Optional[str] = None
    restaurant_id: int


class ProductUpdate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = Field(ge=0)
    cost_price: float = Field(ge=0, default=0.0)
    category: Optional[str] = None
    image_url: Optional[str] = None
    modifiers_config: Optional[str] = None


class ProductResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    price: float
    cost_price: float = 0.0
    # Campos calculados de margen — se populan en el endpoint
    margin_pct: Optional[float] = None   # (price - cost) / price * 100
    margin_abs: Optional[float] = None   # price - cost (ganancia bruta por unidad)
    # Stock dinámico calculado a partir de ingredientes y receta
    stock_disponible: int = 0       # Porciones posibles según materia prima
    has_recipe: bool = False        # ¿El plato tiene receta configurada?
    active: bool
    category: Optional[str] = None
    image_url: Optional[str] = None
    modifiers_config: Optional[str] = None
    restaurant_id: int

    class Config:
        from_attributes = True