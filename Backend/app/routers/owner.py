"""
app/routers/owner.py

Router para el dashboard multi-restaurante del dueño (Módulo 2).
SQL nativo de Postgres (reemplaza PKG_OWNER, VW_OWNER_DASHBOARD,
PRC_REPORTE_RENTABILIDAD, PRC_ANALISIS_PAGOS y FN_MARGEN_GANANCIA de Oracle).
Todos los endpoints requieren rol 'admin' (owner/dueño).

Fechas: las ventas se guardan en UTC (datetime.utcnow), así que "hoy" y
"este mes" se calculan en UTC. Los rangos se pasan como límites semiabiertos
[inicio, fin) para que Postgres pueda usar el índice (restaurant_id, created_at).
"""
from datetime import date, datetime, timedelta
from app.core.business_time import day_bounds_utc, local_today, month_bounds_utc
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.security import require_manager
from app.core.tenant_policy import assert_restaurant_access
from app.db.session import get_db
from app.schemas.owner_schema import (
    LocalComparativoResponse, OwnerKPIGlobalResponse, PagosAnalisisResponse,
    RentabilidadPlatoResponse, RestaurantKPIResponse, TopPlatoResponse,
)

router = APIRouter(prefix="/owner", tags=["Owner Dashboard"])


def _require_owner(current_user):
    """Verifica que el usuario sea dueño (role=admin/owner)."""
    role = getattr(current_user, "role", "")
    if role not in ("admin", "owner", "administrador"):
        raise HTTPException(
            status_code=403,
            detail="Solo los dueños pueden acceder a este dashboard"
        )


def _month_bounds(day: date) -> tuple[datetime, datetime]:
    """Mes LOCAL del negocio -> [inicio, fin) en UTC naive (como se guardan las ventas)."""
    return month_bounds_utc(day)


def _day_bounds(day: date) -> tuple[datetime, datetime]:
    """Día LOCAL del negocio -> [00:00 local, 00:00 local siguiente) en UTC naive."""
    return day_bounds_utc(day)


def _period_bounds(fecha_ini: date, fecha_fin: date) -> tuple[datetime, datetime]:
    """Período por días, ambos inclusive → [fecha_ini 00:00, fecha_fin+1 00:00)."""
    if fecha_fin < fecha_ini:
        raise HTTPException(status_code=400, detail="fecha_fin no puede ser anterior a fecha_ini")
    return _day_bounds(fecha_ini)[0], _day_bounds(fecha_fin)[1]


def _f(value) -> float:
    return float(value or 0)


def _opt_f(value) -> Optional[float]:
    return float(value) if value is not None else None


# Costo real por receta (antes FN_COSTO_REAL_PLATO). Mismo cálculo que
# product_service.calcular_costo_real_plato.
_RECIPE_COST_CTE = """
    recipe_cost AS (
        SELECT ri.product_id,
               SUM(ri.quantity_needed * COALESCE(i.cost_per_unit, 0)) AS costo
        FROM recipe_items ri
        JOIN ingredients i ON i.id = ri.ingredient_id
        GROUP BY ri.product_id
    )
"""

# Margen % (antes FN_MARGEN_GANANCIA): prioriza el costo por receta sobre el
# costo manual; NULL si precio o costo son 0 (no hay dato para calcularlo).
_MARGIN_EXPR = """
    CASE
        WHEN p.price > 0 AND COALESCE(rc.costo, p.cost_price, 0) > 0
        THEN ROUND(((p.price - COALESCE(rc.costo, p.cost_price, 0)) / p.price * 100)::numeric, 2)
    END
"""


# ─────────────────────────────────────────────────────────────────────────────
# DASHBOARD POR LOCAL (antes VW_OWNER_DASHBOARD)
# ─────────────────────────────────────────────────────────────────────────────

def _dashboard_rows(db: Session, owner_id: int) -> List[RestaurantKPIResponse]:
    hoy = local_today()
    hoy_ini, hoy_fin = _day_bounds(hoy)
    mes_ini, mes_fin = _month_bounds(hoy)

    rows = db.execute(
        text("""
            WITH ventas AS (
                SELECT s.restaurant_id, s.status, s.total, s.created_at,
                       (SELECT SUM(COALESCE(sd.cost_price_snapshot, 0) * sd.quantity)
                        FROM sale_details sd WHERE sd.sale_id = s.id) AS costo
                FROM sales s
                JOIN restaurants r ON r.id = s.restaurant_id
                WHERE r.owner_id = :owner_id
                  AND s.created_at >= :mes_ini AND s.created_at < :mes_fin
            ),
            agg AS (
                SELECT restaurant_id,
                       COUNT(*) FILTER (
                           WHERE created_at >= :hoy_ini AND created_at < :hoy_fin
                             AND status <> 'cancelada'
                       ) AS ventas_hoy,
                       COUNT(*) FILTER (WHERE status = 'entregada') AS entregadas_mes,
                       COALESCE(SUM(total) FILTER (WHERE status = 'entregada'), 0) AS ingresos_mes,
                       COALESCE(SUM(costo) FILTER (WHERE status = 'entregada'), 0) AS costo_mes
                FROM ventas
                GROUP BY restaurant_id
            )
            SELECT u.id, u.username, u.email,
                   r.id, r.name, r.active,
                   COALESCE(a.ventas_hoy, 0),
                   COALESCE(a.ingresos_mes, 0) AS ingresos_mes,
                   COALESCE(a.costo_mes, 0),
                   COALESCE(a.ingresos_mes, 0) - COALESCE(a.costo_mes, 0),
                   (SELECT COUNT(*) FROM staff st
                    WHERE st.restaurant_id = r.id AND st.active) AS staff_activo,
                   ROUND((a.ingresos_mes / NULLIF(a.entregadas_mes, 0))::numeric, 2)
            FROM restaurants r
            JOIN users u ON u.id = r.owner_id
            LEFT JOIN agg a ON a.restaurant_id = r.id
            WHERE r.owner_id = :owner_id
            ORDER BY ingresos_mes DESC, r.name
        """),
        {
            "owner_id": owner_id,
            "hoy_ini": hoy_ini, "hoy_fin": hoy_fin,
            "mes_ini": mes_ini, "mes_fin": mes_fin,
        },
    ).fetchall()

    return [
        RestaurantKPIResponse(
            owner_id=r[0], owner_name=r[1], owner_email=r[2],
            restaurant_id=r[3], restaurant_name=r[4],
            local_activo=int(bool(r[5])) if r[5] is not None else None,
            ventas_hoy=int(r[6] or 0), ingresos_mes=_f(r[7]),
            costo_mes=_f(r[8]), ganancia_mes=_f(r[9]),
            staff_activo=int(r[10] or 0),
            ticket_promedio_mes=_opt_f(r[11]),
        )
        for r in rows
    ]


@router.get("/dashboard", response_model=List[RestaurantKPIResponse])
def get_owner_dashboard(
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """KPIs del mes actual de cada restaurante del dueño, de mayor a menor ingreso."""
    _require_owner(current_user)
    return _dashboard_rows(db, current_user.id)


# ─────────────────────────────────────────────────────────────────────────────
# KPI GLOBAL (antes PKG_OWNER.PRC_KPI_GLOBAL)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/kpi", response_model=OwnerKPIGlobalResponse)
def get_owner_kpi_global(
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    KPIs consolidados de toda la cadena del dueño en el mes actual:
    locales, ventas de hoy, ingresos, ganancia, ticket promedio y una
    alerta si algún local opera en pérdidas.
    """
    _require_owner(current_user)
    locales = _dashboard_rows(db, current_user.id)
    if not locales:
        return OwnerKPIGlobalResponse()

    tickets = [loc.ticket_promedio_mes for loc in locales if loc.ticket_promedio_mes is not None]
    return OwnerKPIGlobalResponse(
        total_locales=len(locales),
        ventas_hoy_cadena=sum(loc.ventas_hoy for loc in locales),
        ingresos_cadena_mes=round(sum(loc.ingresos_mes for loc in locales), 2),
        ganancia_cadena_mes=round(sum(loc.ganancia_mes for loc in locales), 2),
        ticket_promedio_cadena=round(sum(tickets) / len(tickets), 2) if tickets else None,
        alerta_perdidas=int(any(loc.ganancia_mes < 0 for loc in locales)),
    )


# ─────────────────────────────────────────────────────────────────────────────
# COMPARATIVO ENTRE LOCALES (antes PKG_OWNER.PRC_COMPARAR_LOCALES)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/compare", response_model=List[LocalComparativoResponse])
def compare_locations(
    mes: Optional[str] = Query(None, description="Mes en formato YYYY-MM. Default: mes actual"),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Comparativo mensual entre locales: ingresos, costos, ganancia y ranking."""
    _require_owner(current_user)

    if mes:
        try:
            mes_date = datetime.strptime(mes, "%Y-%m").date()
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de mes inválido. Usa YYYY-MM")
    else:
        mes_date = local_today()
    mes_ini, mes_fin = _month_bounds(mes_date)

    rows = db.execute(
        text("""
            WITH ventas AS (
                SELECT s.restaurant_id, s.total,
                       (SELECT SUM(COALESCE(sd.cost_price_snapshot, 0) * sd.quantity)
                        FROM sale_details sd WHERE sd.sale_id = s.id) AS costo
                FROM sales s
                JOIN restaurants r ON r.id = s.restaurant_id
                WHERE r.owner_id = :owner_id
                  AND s.status = 'entregada'
                  AND s.created_at >= :mes_ini AND s.created_at < :mes_fin
            )
            SELECT r.id, r.name,
                   COUNT(v.restaurant_id) AS total_ventas,
                   COALESCE(SUM(v.total), 0) AS ingresos,
                   COALESCE(SUM(v.costo), 0) AS costo,
                   COALESCE(SUM(v.total), 0) - COALESCE(SUM(v.costo), 0) AS ganancia,
                   RANK() OVER (ORDER BY COALESCE(SUM(v.total), 0) DESC) AS ranking
            FROM restaurants r
            LEFT JOIN ventas v ON v.restaurant_id = r.id
            WHERE r.owner_id = :owner_id
            GROUP BY r.id, r.name
            ORDER BY ingresos DESC, r.name
        """),
        {"owner_id": current_user.id, "mes_ini": mes_ini, "mes_fin": mes_fin},
    ).fetchall()

    etiqueta = mes_ini.strftime("%Y-%m")
    return [
        LocalComparativoResponse(
            restaurant_id=r[0], restaurant_name=r[1], mes=etiqueta,
            total_ventas=int(r[2] or 0), ingresos_brutos=_f(r[3]),
            costo_estimado=_f(r[4]), ganancia_estimada=_f(r[5]),
            ranking_cadena=int(r[6] or 1),
        )
        for r in rows
    ]


# ─────────────────────────────────────────────────────────────────────────────
# TOP PLATOS DE LA CADENA (antes PKG_OWNER.PRC_TOP_PLATOS_CADENA)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/top-dishes", response_model=List[TopPlatoResponse])
def get_top_dishes(
    top_n: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """Ranking de los N platos con más ingresos (ventas entregadas) en toda la cadena."""
    _require_owner(current_user)

    rows = db.execute(
        text(f"""
            WITH {_RECIPE_COST_CTE},
            vendidos AS (
                SELECT sd.product_id,
                       SUM(sd.quantity)   AS unidades,
                       SUM(sd.line_total) AS ingresos
                FROM sale_details sd
                JOIN sales s       ON s.id = sd.sale_id AND s.status = 'entregada'
                JOIN restaurants r ON r.id = s.restaurant_id AND r.owner_id = :owner_id
                GROUP BY sd.product_id
            ),
            ranked AS (
                SELECT p.name AS producto, r.name AS restaurante,
                       p.price AS precio_venta,
                       COALESCE(p.cost_price, 0) AS costo,
                       {_MARGIN_EXPR} AS margen_pct,
                       COALESCE(v.unidades, 0) AS unidades,
                       COALESCE(v.ingresos, 0) AS ingresos,
                       -- ROW_NUMBER y no RANK: con RANK todos los platos sin
                       -- ventas empatan y "top N" devolvería el menú entero.
                       ROW_NUMBER() OVER (ORDER BY COALESCE(v.ingresos, 0) DESC, p.id) AS ranking
                FROM products p
                JOIN restaurants r       ON r.id = p.restaurant_id AND r.owner_id = :owner_id
                LEFT JOIN vendidos v     ON v.product_id = p.id
                LEFT JOIN recipe_cost rc ON rc.product_id = p.id
                WHERE p.active
            )
            SELECT producto, restaurante, precio_venta, costo, margen_pct,
                   unidades, ingresos, ranking
            FROM ranked
            WHERE ranking <= :top_n
            ORDER BY ranking, producto
        """),
        {"owner_id": current_user.id, "top_n": top_n},
    ).fetchall()

    return [
        TopPlatoResponse(
            producto=r[0], restaurante=r[1],
            precio_venta=_f(r[2]), costo=_f(r[3]),
            margen_pct=_opt_f(r[4]),
            unidades_vendidas=int(r[5] or 0),
            ingresos_totales=_f(r[6]),
            ranking=int(r[7] or 1),
        )
        for r in rows
    ]


# ─────────────────────────────────────────────────────────────────────────────
# RENTABILIDAD POR PLATO (antes PRC_REPORTE_RENTABILIDAD)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/profitability", response_model=List[RentabilidadPlatoResponse])
def get_profitability_report(
    restaurant_id: int = Query(...),
    fecha_ini: date = Query(default_factory=lambda: local_today().replace(day=1),
                            description="Fecha inicio del período (YYYY-MM-DD)"),
    fecha_fin: date = Query(default_factory=lambda: local_today(),
                            description="Fecha fin del período, inclusive (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Rentabilidad por plato en un período (solo ventas entregadas).
    El costo vendido usa el snapshot de costo de cada venta (lo que costaba
    el plato ese día), con el costo actual como respaldo.
    Clasificación por margen: ESTRELLA ≥60% | RENTABLE ≥35% | MARGINAL ≥10% | CRITICO <10%
    """
    _require_owner(current_user)
    assert_restaurant_access(db, restaurant_id, current_user, "ver rentabilidad")
    fi, ff = _period_bounds(fecha_ini, fecha_fin)

    rows = db.execute(
        text(f"""
            WITH {_RECIPE_COST_CTE},
            vendidos AS (
                SELECT sd.product_id,
                       SUM(sd.quantity)   AS unidades,
                       SUM(sd.line_total) AS ingresos,
                       SUM(sd.quantity * COALESCE(sd.cost_price_snapshot, p.cost_price, 0)) AS costo
                FROM sale_details sd
                JOIN sales s    ON s.id = sd.sale_id
                JOIN products p ON p.id = sd.product_id
                WHERE s.restaurant_id = :rid
                  AND s.status = 'entregada'
                  AND s.created_at >= :fi AND s.created_at < :ff
                GROUP BY sd.product_id
            ),
            base AS (
                SELECT p.id, p.name, p.category, p.price,
                       COALESCE(p.cost_price, 0) AS costo_produccion,
                       {_MARGIN_EXPR} AS margen_pct,
                       COALESCE(v.unidades, 0) AS unidades,
                       COALESCE(v.ingresos, 0) AS ingresos,
                       COALESCE(v.costo, 0)    AS costo_vendido
                FROM products p
                LEFT JOIN vendidos v     ON v.product_id = p.id
                LEFT JOIN recipe_cost rc ON rc.product_id = p.id
                WHERE p.restaurant_id = :rid AND p.active
            )
            SELECT id, name, category, price, costo_produccion, margen_pct,
                   unidades, ingresos, costo_vendido,
                   ingresos - costo_vendido AS ganancia_neta,
                   CASE
                       WHEN margen_pct IS NULL THEN 'SIN_DATOS'
                       WHEN margen_pct >= 60 THEN 'ESTRELLA'
                       WHEN margen_pct >= 35 THEN 'RENTABLE'
                       WHEN margen_pct >= 10 THEN 'MARGINAL'
                       ELSE 'CRITICO'
                   END AS clasificacion
            FROM base
            ORDER BY ganancia_neta DESC NULLS LAST, name
        """),
        {"rid": restaurant_id, "fi": fi, "ff": ff},
    ).fetchall()

    return [
        RentabilidadPlatoResponse(
            product_id=r[0], producto=r[1], categoria=r[2],
            precio_venta=_f(r[3]), costo_produccion=_f(r[4]),
            margen_pct=_opt_f(r[5]),
            unidades_vendidas=int(r[6] or 0), ingresos_brutos=_f(r[7]),
            costo_total_vendido=_f(r[8]), ganancia_neta=_f(r[9]),
            clasificacion=r[10] or "SIN_DATOS",
        )
        for r in rows
    ]


# ─────────────────────────────────────────────────────────────────────────────
# ANÁLISIS DE PAGOS (antes PRC_ANALISIS_PAGOS)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/payment-analysis", response_model=List[PagosAnalisisResponse])
def get_payment_analysis(
    restaurant_id: int = Query(...),
    fecha_ini: date = Query(default_factory=lambda: local_today().replace(day=1)),
    fecha_fin: date = Query(default_factory=lambda: local_today()),
    db: Session = Depends(get_db),
    current_user=Depends(require_manager)
):
    """
    Análisis de pagos por método en un período (ventas no canceladas).
    La última fila, con metodo_pago = null, es el total del período.
    """
    _require_owner(current_user)
    assert_restaurant_access(db, restaurant_id, current_user, "ver análisis de pagos")
    fi, ff = _period_bounds(fecha_ini, fecha_fin)

    rows = db.execute(
        text("""
            WITH pagos AS (
                SELECT sp.payment_method, sp.amount, sp.card_type, sp.bank_name,
                       sp.cash_received, sp.cash_change
                FROM sale_payments sp
                JOIN sales s ON s.id = sp.sale_id
                WHERE s.restaurant_id = :rid
                  AND s.status <> 'cancelada'
                  AND sp.created_at >= :fi AND sp.created_at < :ff
            ),
            gran_total AS (SELECT SUM(amount) AS total FROM pagos)
            SELECT payment_method,
                   COUNT(*) AS num_transacciones,
                   COALESCE(SUM(amount), 0) AS total_recaudado,
                   ROUND(COALESCE(AVG(amount), 0), 2) AS ticket_promedio,
                   ROUND(COALESCE(SUM(amount), 0) * 100
                         / NULLIF((SELECT total FROM gran_total), 0), 2) AS pct_del_total,
                   COUNT(*) FILTER (WHERE card_type = 'credit') AS pagos_credito,
                   COUNT(*) FILTER (WHERE card_type = 'debit')  AS pagos_debito,
                   MODE() WITHIN GROUP (ORDER BY bank_name) AS banco_mas_frecuente,
                   COALESCE(SUM(cash_received), 0) AS total_efectivo_recibido,
                   COALESCE(SUM(cash_change), 0)   AS total_cambio_devuelto
            FROM pagos
            GROUP BY ROLLUP(payment_method)
            ORDER BY GROUPING(payment_method), total_recaudado DESC
        """),
        {"rid": restaurant_id, "fi": fi, "ff": ff},
    ).fetchall()

    return [
        PagosAnalisisResponse(
            metodo_pago=r[0],
            num_transacciones=int(r[1] or 0),
            total_recaudado=_f(r[2]),
            ticket_promedio=_f(r[3]),
            pct_del_total=_opt_f(r[4]),
            pagos_credito=int(r[5] or 0),
            pagos_debito=int(r[6] or 0),
            banco_mas_frecuente=r[7],
            total_efectivo_recibido=_f(r[8]),
            total_cambio_devuelto=_f(r[9]),
        )
        for r in rows
    ]
