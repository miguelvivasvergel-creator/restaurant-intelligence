"""
app/schemas/ingredient_schema.py

Schemas Pydantic para el sistema de inventario por ingredientes.
Cubre: ingredientes, recetas, alertas de stock, movimientos y restock.
"""
from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import Optional, List
from decimal import Decimal


# ─────────────────────────────────────────────────────────────────────────────
# INGREDIENTES
# ─────────────────────────────────────────────────────────────────────────────

VALID_UNITS = ["kg", "g", "litros", "ml", "unidades", "porciones", "docena"]


class IngredientCreate(BaseModel):
    restaurant_id: int
    name: str = Field(min_length=1, max_length=150)
    description: Optional[str] = None
    unit: str = Field(description=f"Unidad de medida. Válidas: {', '.join(VALID_UNITS)}")
    stock_qty: float = Field(ge=0, default=0.0, description="Cantidad actual en inventario")
    min_stock_qty: float = Field(ge=0, default=0.0, description="Umbral mínimo para alertas")
    cost_per_unit: float = Field(ge=0, default=0.0,
                                  description="Costo por unidad — usado para calcular costo real del plato")
    supplier_name: Optional[str] = None
    supplier_phone: Optional[str] = None
    track_inventory: bool = Field(default=True, description="Si es False, no descuenta stock en ventas")


class IngredientUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    description: Optional[str] = None
    unit: Optional[str] = None
    min_stock_qty: Optional[float] = Field(None, ge=0)
    cost_per_unit: Optional[float] = Field(None, ge=0)
    supplier_name: Optional[str] = None
    supplier_phone: Optional[str] = None
    track_inventory: Optional[bool] = None
    active: Optional[bool] = None


class IngredientResponse(BaseModel):
    id: int
    restaurant_id: int
    name: str
    description: Optional[str] = None
    unit: str
    stock_qty: float
    min_stock_qty: float
    cost_per_unit: float
    supplier_name: Optional[str] = None
    supplier_phone: Optional[str] = None
    track_inventory: bool
    active: bool
    last_updated: Optional[datetime] = None
    created_at: Optional[datetime] = None
    # Campos del semáforo (se calculan en inventory_service.estado_inventario)
    estado: Optional[str] = None          # OK | PRECAUCION | BAJO | AGOTADO
    alertas_activas: Optional[int] = None

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────────────────────────────────────
# RECETAS
# ─────────────────────────────────────────────────────────────────────────────

class RecipeItemCreate(BaseModel):
    ingredient_id: int
    quantity_needed: float = Field(gt=0,
                                   description="Cantidad de este ingrediente por 1 porción del plato. "
                                               "Ej: 0.200 para 200g de carne")
    notes: Optional[str] = Field(None, max_length=200,
                                  description="Ej: 'Carne molida al 80/20', 'Queso en láminas'")


class RecipeItemResponse(BaseModel):
    id: int
    product_id: int
    ingredient_id: int
    quantity_needed: float
    notes: Optional[str] = None
    # Datos del ingrediente para mostrar en la receta
    ingredient_name: Optional[str] = None
    ingredient_unit: Optional[str] = None
    ingredient_cost_per_unit: Optional[float] = None
    # Costo de este ítem en la receta (quantity_needed × cost_per_unit)
    item_cost: Optional[float] = None

    class Config:
        from_attributes = True


class RecipeResponse(BaseModel):
    """Receta completa de un plato con costo real calculado."""
    product_id: int
    product_name: str
    product_price: float
    items: List[RecipeItemResponse]
    # Costo total real = suma de todos los ítems (product_service.calcular_costo_real_plato)
    costo_real_plato: float
    # Margen calculado = (price - costo) / price * 100
    margen_pct: Optional[float] = None


# ─────────────────────────────────────────────────────────────────────────────
# RESTOCK / MOVIMIENTOS
# ─────────────────────────────────────────────────────────────────────────────

class RestockRequest(BaseModel):
    cantidad: float = Field(gt=0, description="Cantidad a añadir al inventario")
    costo_unitario: Optional[float] = Field(None, ge=0,
                                             description="Nuevo costo por unidad (actualiza el registro)")
    proveedor: Optional[str] = None
    notas: Optional[str] = None


class IngredientMovementResponse(BaseModel):
    id: int
    restaurant_id: int
    ingredient_id: int
    sale_id: Optional[int] = None
    movement_type: str   # VENTA | RESTOCK | AJUSTE | MERMA | DEVOLUCION
    quantity_delta: float
    qty_before: float
    qty_after: float
    unit_cost: Optional[float] = None
    supplier_name: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────────────────────────────────────
# ALERTAS
# ─────────────────────────────────────────────────────────────────────────────

class InventoryAlertResponse(BaseModel):
    id: int
    restaurant_id: int
    ingredient_id: Optional[int] = None
    ingredient_name: str
    current_qty: Optional[float] = None
    min_qty: Optional[float] = None
    alert_type: str   # LOW_STOCK | OUT_OF_STOCK
    resolved: bool
    resolved_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────────────────────────────────────
# ESTADO DEL INVENTARIO (semáforo)
# ─────────────────────────────────────────────────────────────────────────────

class InventoryStatusResponse(BaseModel):
    """Vista semáforo del inventario (AGOTADO / BAJO / PRECAUCION / OK)."""
    ingredient_id: int
    nombre: str
    unidad: str
    cantidad_actual: float
    cantidad_minima: float
    costo_por_unidad: float
    valor_inventario: float
    proveedor: Optional[str] = None
    last_updated: Optional[datetime] = None
    estado: str        # OK | PRECAUCION | BAJO | AGOTADO
    alertas_activas: int
    usado_en_platos: int
    track_inventory: bool
