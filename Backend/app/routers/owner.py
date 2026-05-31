"""
app/routers/owner.py

Router para el dashboard multi-restaurante del dueño (Módulo 2).
Consume PKG_OWNER, PRC_REPORTE_RENTABILIDAD y PRC_ANALISIS_PAGOS de Oracle.
Todos los endpoints requieren rol 'admin' (owner/dueño).
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List, Optional
from datetime import date, datetime

from app.db.session import get_db
from app.schemas.owner_schema import (
    RestaurantKPIResponse, OwnerKPIGlobalResponse,
    LocalComparativoResponse, TopPlatoResponse,
    RentabilidadPlatoResponse, PagosAnalisisResponse
)
from app.core.security import require_manager

router = APIRouter(prefix="/owner", tags=["Owner Dashboard"])


def _require_owner(current_user):
    """Verifica que el usuario sea dueño (role=admin/owner)."""
    role = getattr(current_user, "role", "")
    if role not in ("admin", "owner", "administrador"):
        raise HTTPException(
            status_code=403,
            detail="Solo los dueños pueden acceder a este dashboard"
        )






# ─────────────────────────────────────────────────────────────────────────────
# KPI GLOBAL (PKG_OWNER.PRC_KPI_GLOBAL)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/kpi", response_model=OwnerKPIGlobalResponse)
def get_owner_kpi_global(
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    KPIs consolidados de toda la cadena del dueño en el mes actual.
    - Total de locales activos
    - Ventas hoy en la cadena
    - Ingresos y ganancia del mes
    - Ticket promedio de la cadena
    - Alerta si algún local opera en pérdidas (FN_TIENE_PERDIDAS_CADENA)
    """
    _require_owner(current_user)
    owner_id = current_user.id

    try:
        rows = db.execute(
            text("""
                SELECT total_locales, ventas_hoy_cadena, ingresos_cadena_mes,
                       ganancia_cadena_mes, ticket_promedio_cadena, alerta_perdidas
                FROM (
                    SELECT
                        COUNT(DISTINCT restaurant_id)        AS total_locales,
                        NVL(SUM(ventas_hoy), 0)              AS ventas_hoy_cadena,
                        NVL(SUM(ingresos_mes), 0)            AS ingresos_cadena_mes,
                        NVL(SUM(ganancia_mes), 0)            AS ganancia_cadena_mes,
                        ROUND(AVG(ticket_promedio_mes), 2)   AS ticket_promedio_cadena,
                        PKG_OWNER.FN_TIENE_PERDIDAS_CADENA(:owner_id)  AS alerta_perdidas
                    FROM VW_OWNER_DASHBOARD
                    WHERE owner_id = :owner_id
                )
            """),
            {"owner_id": owner_id}
        ).fetchone()

        if not rows:
            return OwnerKPIGlobalResponse()

        return OwnerKPIGlobalResponse(
            total_locales=int(rows[0] or 0),
            ventas_hoy_cadena=int(rows[1] or 0),
            ingresos_cadena_mes=float(rows[2] or 0),
            ganancia_cadena_mes=float(rows[3] or 0),
            ticket_promedio_cadena=float(rows[4]) if rows[4] else None,
            alerta_perdidas=int(rows[5] or 0),
        )
    except Exception as e:
        # Fallback simplificado si VW_OWNER_DASHBOARD no está disponible
        raise HTTPException(
            status_code=503,
            detail=f"Vista de dashboard no disponible. Ejecuta 002_db_enhancements.sql primero. Error: {str(e)}"
        )


# ─────────────────────────────────────────────────────────────────────────────
# DASHBOARD POR LOCAL (VW_OWNER_DASHBOARD)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/dashboard", response_model=List[RestaurantKPIResponse])
def get_owner_dashboard(
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Dashboard consolidado: KPIs del mes actual de cada restaurante del dueño.
    Usa VW_OWNER_DASHBOARD (Oracle).
    Ordenado de mayor a menor ingreso del mes.
    """
    _require_owner(current_user)
    owner_id = current_user.id

    try:
        rows = db.execute(
            text("""
                SELECT owner_id, owner_name, owner_email,
                       restaurant_id, restaurant_name, local_activo,
                       ventas_hoy, ingresos_mes, costo_mes,
                       ganancia_mes, staff_activo, ticket_promedio_mes
                FROM VW_OWNER_DASHBOARD
                WHERE owner_id = :owner_id
                ORDER BY ingresos_mes DESC
            """),
            {"owner_id": owner_id}
        ).fetchall()

        return [
            RestaurantKPIResponse(
                owner_id=r[0], owner_name=r[1], owner_email=r[2],
                restaurant_id=r[3], restaurant_name=r[4], local_activo=r[5],
                ventas_hoy=int(r[6] or 0), ingresos_mes=float(r[7] or 0),
                costo_mes=float(r[8] or 0), ganancia_mes=float(r[9] or 0),
                staff_activo=int(r[10] or 0),
                ticket_promedio_mes=float(r[11]) if r[11] else None,
            )
            for r in rows
        ]
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Vista no disponible. Verifica que 002_db_enhancements.sql fue ejecutado. Error: {str(e)}"
        )


# ─────────────────────────────────────────────────────────────────────────────
# COMPARATIVO ENTRE LOCALES (PKG_OWNER.PRC_COMPARAR_LOCALES)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/compare", response_model=List[LocalComparativoResponse])
def compare_locations(
    mes: Optional[str] = Query(None, description="Mes en formato YYYY-MM. Default: mes actual"),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Comparativo mensual entre todos los locales del dueño.
    Muestra ingresos, costos, ganancia y ranking dentro de la cadena.
    """
    _require_owner(current_user)
    owner_id = current_user.id

    # Parsear el mes o usar el mes actual
    if mes:
        try:
            mes_date = datetime.strptime(mes, "%Y-%m").date().replace(day=1)
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de mes inválido. Usa YYYY-MM")
    else:
        today = date.today()
        mes_date = today.replace(day=1)

    try:
        rows = db.execute(
            text("""
                SELECT r.id AS restaurant_id, r.name AS restaurant_name,
                       TO_CHAR(TRUNC(:mes, 'MM'), 'YYYY-MM') AS mes,
                       COUNT(s.id) AS total_ventas,
                       NVL(SUM(s.total), 0) AS ingresos_brutos,
                       NVL(SUM(
                           (SELECT SUM(NVL(sd.cost_price_snapshot,0) * sd.quantity)
                            FROM sale_details sd WHERE sd.sale_id = s.id)
                       ), 0) AS costo_estimado,
                       NVL(SUM(s.total), 0) - NVL(SUM(
                           (SELECT SUM(NVL(sd.cost_price_snapshot,0) * sd.quantity)
                            FROM sale_details sd WHERE sd.sale_id = s.id)
                       ), 0) AS ganancia_estimada,
                       RANK() OVER (ORDER BY NVL(SUM(s.total), 0) DESC) AS ranking_cadena
                FROM restaurants r
                LEFT JOIN sales s ON s.restaurant_id = r.id
                    AND s.status = 'entregada'
                    AND TRUNC(s.created_at, 'MM') = TRUNC(:mes, 'MM')
                WHERE r.owner_id = :owner_id
                GROUP BY r.id, r.name
                ORDER BY ingresos_brutos DESC
            """),
            {"owner_id": owner_id, "mes": mes_date}
        ).fetchall()

        return [
            LocalComparativoResponse(
                restaurant_id=r[0], restaurant_name=r[1], mes=r[2],
                total_ventas=int(r[3] or 0), ingresos_brutos=float(r[4] or 0),
                costo_estimado=float(r[5] or 0), ganancia_estimada=float(r[6] or 0),
                ranking_cadena=int(r[7] or 1),
            )
            for r in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))


# ─────────────────────────────────────────────────────────────────────────────
# TOP PLATOS DE LA CADENA (PKG_OWNER.PRC_TOP_PLATOS_CADENA)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/top-dishes", response_model=List[TopPlatoResponse])
def get_top_dishes(
    top_n: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Ranking de los N platos más vendidos/rentables en toda la cadena del dueño.
    Usa FN_MARGEN_GANANCIA (Oracle) para el margen % de cada plato.
    """
    _require_owner(current_user)
    owner_id = current_user.id

    try:
        rows = db.execute(
            text("""
                SELECT *
                FROM (
                    SELECT
                        p.name                          AS producto,
                        r.name                          AS restaurante,
                        p.price                         AS precio_venta,
                        NVL(p.cost_price, 0)            AS costo,
                        PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id)        AS margen_pct,
                        NVL(SUM(sd.quantity), 0)        AS unidades_vendidas,
                        NVL(SUM(sd.line_total), 0)      AS ingresos_totales,
                        RANK() OVER (ORDER BY NVL(SUM(sd.line_total), 0) DESC) AS ranking
                    FROM products p
                    JOIN restaurants r ON r.id = p.restaurant_id AND r.owner_id = :owner_id
                    LEFT JOIN sale_details sd ON sd.product_id = p.id
                    LEFT JOIN sales s ON s.id = sd.sale_id AND s.status = 'entregada'
                    WHERE p.active = 1
                    GROUP BY p.id, p.name, p.price, p.cost_price, r.name
                )
                WHERE ranking <= :top_n
                ORDER BY ranking
            """),
            {"owner_id": owner_id, "top_n": top_n}
        ).fetchall()

        return [
            TopPlatoResponse(
                producto=r[0], restaurante=r[1],
                precio_venta=float(r[2] or 0),
                costo=float(r[3] or 0),
                margen_pct=float(r[4]) if r[4] else None,
                unidades_vendidas=int(r[5] or 0),
                ingresos_totales=float(r[6] or 0),
                ranking=int(r[7] or 1),
            )
            for r in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))


# ─────────────────────────────────────────────────────────────────────────────
# RENTABILIDAD POR PLATO (PRC_REPORTE_RENTABILIDAD)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/profitability", response_model=List[RentabilidadPlatoResponse])
def get_profitability_report(
    restaurant_id: int = Query(...),
    fecha_ini: date = Query(default_factory=lambda: date.today().replace(day=1),
                            description="Fecha inicio del período (YYYY-MM-DD)"),
    fecha_fin: date = Query(default_factory=date.today,
                            description="Fecha fin del período (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Reporte de rentabilidad por plato en un período.
    Usa PRC_REPORTE_RENTABILIDAD y FN_MARGEN_GANANCIA (Oracle).
    Clasifica cada plato: ESTRELLA ≥60% | RENTABLE ≥35% | MARGINAL ≥10% | CRITICO <10%
    """
    _require_owner(current_user)

    try:
        rows = db.execute(
            text("""
                SELECT
                    p.id AS product_id,
                    p.name AS producto,
                    p.category AS categoria,
                    p.price AS precio_venta,
                    NVL(p.cost_price, 0) AS costo_produccion,
                    PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) AS margen_pct,
                    NVL(SUM(sd.quantity), 0) AS unidades_vendidas,
                    NVL(SUM(sd.line_total), 0) AS ingresos_brutos,
                    NVL(SUM(sd.quantity * NVL(p.cost_price,0)), 0) AS costo_total_vendido,
                    NVL(SUM(sd.line_total), 0) -
                      NVL(SUM(sd.quantity * NVL(p.cost_price,0)), 0) AS ganancia_neta,
                    CASE
                        WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 60 THEN 'ESTRELLA'
                        WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 35 THEN 'RENTABLE'
                        WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 10 THEN 'MARGINAL'
                        WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) < 10  THEN 'CRITICO'
                        ELSE 'SIN_DATOS'
                    END AS clasificacion
                FROM products p
                LEFT JOIN sale_details sd ON sd.product_id = p.id
                LEFT JOIN sales s ON s.id = sd.sale_id
                    AND s.restaurant_id = :rid
                    AND s.status = 'entregada'
                    AND TRUNC(s.created_at) BETWEEN :fi AND :ff
                WHERE p.restaurant_id = :rid AND p.active = 1
                GROUP BY p.id, p.name, p.category, p.price, p.cost_price
                ORDER BY ganancia_neta DESC NULLS LAST
            """),
            {"rid": restaurant_id, "fi": fecha_ini, "ff": fecha_fin}
        ).fetchall()

        return [
            RentabilidadPlatoResponse(
                product_id=r[0], producto=r[1], categoria=r[2],
                precio_venta=float(r[3] or 0), costo_produccion=float(r[4] or 0),
                margen_pct=float(r[5]) if r[5] else None,
                unidades_vendidas=int(r[6] or 0), ingresos_brutos=float(r[7] or 0),
                costo_total_vendido=float(r[8] or 0), ganancia_neta=float(r[9] or 0),
                clasificacion=r[10] or "SIN_DATOS",
            )
            for r in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))


# ─────────────────────────────────────────────────────────────────────────────
# ANÁLISIS DE PAGOS (PRC_ANALISIS_PAGOS)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/payment-analysis", response_model=List[PagosAnalisisResponse])
def get_payment_analysis(
    restaurant_id: int = Query(...),
    fecha_ini: date = Query(default_factory=lambda: date.today().replace(day=1)),
    fecha_fin: date = Query(default_factory=date.today),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Análisis de pagos por método de pago en un período.
    Incluye detalle de pagos crédito/débito, banco más frecuente,
    efectivo recibido y cambio devuelto.
    Usa PRC_ANALISIS_PAGOS (Oracle).
    """
    _require_owner(current_user)

    try:
        rows = db.execute(
            text("""
                SELECT
                    sp.payment_method,
                    COUNT(*) AS num_transacciones,
                    NVL(SUM(sp.amount), 0) AS total_recaudado,
                    ROUND(NVL(AVG(sp.amount), 0), 2) AS ticket_promedio,
                    ROUND(
                        NVL(SUM(sp.amount), 0) /
                        NULLIF(SUM(SUM(sp.amount)) OVER(), 0) * 100
                    , 2) AS pct_del_total,
                    COUNT(CASE WHEN sp.card_type = 'credit' THEN 1 END) AS pagos_credito,
                    COUNT(CASE WHEN sp.card_type = 'debit'  THEN 1 END) AS pagos_debito,
                    MAX(sp.bank_name) AS banco_mas_frecuente,
                    NVL(SUM(sp.cash_received), 0) AS total_efectivo_recibido,
                    NVL(SUM(sp.cash_change), 0) AS total_cambio_devuelto
                FROM sale_payments sp
                JOIN sales s ON s.id = sp.sale_id
                WHERE s.restaurant_id = :rid
                  AND TRUNC(sp.created_at) BETWEEN :fi AND :ff
                  AND s.status != 'cancelada'
                GROUP BY ROLLUP(sp.payment_method)
                ORDER BY total_recaudado DESC NULLS LAST
            """),
            {"rid": restaurant_id, "fi": fecha_ini, "ff": fecha_fin}
        ).fetchall()

        return [
            PagosAnalisisResponse(
                metodo_pago=r[0],
                num_transacciones=int(r[1] or 0),
                total_recaudado=float(r[2] or 0),
                ticket_promedio=float(r[3] or 0),
                pct_del_total=float(r[4]) if r[4] else None,
                pagos_credito=int(r[5] or 0),
                pagos_debito=int(r[6] or 0),
                banco_mas_frecuente=r[7],
                total_efectivo_recibido=float(r[8] or 0),
                total_cambio_devuelto=float(r[9] or 0),
            )
            for r in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))
