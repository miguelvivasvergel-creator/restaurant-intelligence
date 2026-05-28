"""
app/schemas/owner_schema.py

Schemas Pydantic para el dashboard multi-restaurante del dueño.
Consume PKG_OWNER (Oracle) y VW_OWNER_DASHBOARD.
"""
from pydantic import BaseModel
from typing import Optional, List
from datetime import date


class RestaurantKPIResponse(BaseModel):
    """KPIs de un restaurante individual en el dashboard del dueño."""
    owner_id: int
    owner_name: str
    owner_email: str
    restaurant_id: int
    restaurant_name: str
    local_activo: Optional[int] = None

    # Actividad
    ventas_hoy: int = 0
    staff_activo: int = 0

    # Financiero del mes actual
    ingresos_mes: float = 0.0
    costo_mes: float = 0.0
    ganancia_mes: float = 0.0
    ticket_promedio_mes: Optional[float] = None

    class Config:
        from_attributes = True


class OwnerKPIGlobalResponse(BaseModel):
    """KPIs consolidados de toda la cadena del dueño."""
    total_locales: int = 0
    ventas_hoy_cadena: int = 0
    ingresos_cadena_mes: float = 0.0
    ganancia_cadena_mes: float = 0.0
    ticket_promedio_cadena: Optional[float] = None
    alerta_perdidas: int = 0   # 1 = algún local opera en pérdidas este mes


class LocalComparativoResponse(BaseModel):
    """Comparativo mensual entre los locales del dueño."""
    restaurant_id: int
    restaurant_name: str
    mes: str   # 'YYYY-MM'
    total_ventas: int = 0
    ingresos_brutos: float = 0.0
    costo_estimado: float = 0.0
    ganancia_estimada: float = 0.0
    ranking_cadena: int = 1


class TopPlatoResponse(BaseModel):
    """Plato más rentable a nivel de cadena."""
    producto: str
    restaurante: str
    precio_venta: float
    costo: float
    margen_pct: Optional[float] = None
    unidades_vendidas: int = 0
    ingresos_totales: float = 0.0
    ranking: int


class RentabilidadPlatoResponse(BaseModel):
    """Rentabilidad por plato en un período (PRC_REPORTE_RENTABILIDAD)."""
    product_id: int
    producto: str
    categoria: Optional[str] = None
    precio_venta: float
    costo_produccion: float
    margen_pct: Optional[float] = None
    unidades_vendidas: int = 0
    ingresos_brutos: float = 0.0
    costo_total_vendido: float = 0.0
    ganancia_neta: float = 0.0
    # ESTRELLA ≥60% | RENTABLE ≥35% | MARGINAL ≥10% | CRITICO <10% | SIN_DATOS
    clasificacion: str = "SIN_DATOS"


class PagosAnalisisResponse(BaseModel):
    """Análisis de pagos por método (PRC_ANALISIS_PAGOS)."""
    metodo_pago: Optional[str] = None   # NULL = fila ROLLUP (total)
    num_transacciones: int = 0
    total_recaudado: float = 0.0
    ticket_promedio: float = 0.0
    pct_del_total: Optional[float] = None
    pagos_credito: int = 0
    pagos_debito: int = 0
    banco_mas_frecuente: Optional[str] = None
    total_efectivo_recibido: float = 0.0
    total_cambio_devuelto: float = 0.0
