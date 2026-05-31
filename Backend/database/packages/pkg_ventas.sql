-- =============================================================
-- PKG_VENTAS
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Reportes y analítica financiera de ventas.
--            Centraliza reportes de rentabilidad, análisis de métodos
--            de pago, y funciones de cálculo financiero agregado.
-- Dependencias: PKG_INVENTARIO (usa FN_MARGEN_GANANCIA)
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_VENTAS AS

    -- Reporte de rentabilidad por plato en un período dado
    -- Retorna un cursor para lectura directa
    PROCEDURE PRC_REPORTE_RENTABILIDAD(
        p_restaurant_id IN  NUMBER,
        p_fecha_ini     IN  DATE,
        p_fecha_fin     IN  DATE,
        p_cursor        OUT SYS_REFCURSOR
    );

    -- Análisis desglosado de métodos de pago en un período
    PROCEDURE PRC_ANALISIS_PAGOS(
        p_restaurant_id IN  NUMBER,
        p_fecha_ini     IN  DATE,
        p_fecha_fin     IN  DATE,
        p_cursor        OUT SYS_REFCURSOR
    );

    -- Retorna la ganancia neta (ingresos - costos) de un restaurante en un período
    -- Excluye el cobro externo de domicilios
    FUNCTION FN_GANANCIA_NETA(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER;

    -- Retorna el total de ventas entregadas de un restaurante en un período
    -- Excluye el cobro externo de domicilios
    FUNCTION FN_TOTAL_VENTAS(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER;

    -- Retorna el ticket promedio de un restaurante en un período
    -- Excluye el cobro externo de domicilios
    FUNCTION FN_TICKET_PROMEDIO(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER;

END PKG_VENTAS;
/

CREATE OR REPLACE PACKAGE BODY PKG_VENTAS AS

    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_REPORTE_RENTABILIDAD
    -- Retorna rentabilidad por plato: margen %, unidades vendidas, ganancia.
    -- Clasifica cada plato: ESTRELLA ≥60% | RENTABLE ≥35% | MARGINAL ≥10% | CRITICO <10%
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_REPORTE_RENTABILIDAD(
        p_restaurant_id IN  NUMBER,
        p_fecha_ini     IN  DATE,
        p_fecha_fin     IN  DATE,
        p_cursor        OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT
                p.id                                              AS product_id,
                p.name                                            AS producto,
                p.category                                        AS categoria,
                p.price                                           AS precio_venta,
                NVL(p.cost_price, 0)                              AS costo_produccion,
                PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id)           AS margen_pct,
                NVL(SUM(sd.quantity), 0)                          AS unidades_vendidas,
                NVL(SUM(sd.line_total), 0)                        AS ingresos_brutos,
                NVL(SUM(sd.quantity * NVL(p.cost_price, 0)), 0)   AS costo_total_vendido,
                NVL(SUM(sd.line_total), 0) -
                  NVL(SUM(sd.quantity * NVL(p.cost_price, 0)), 0) AS ganancia_neta,
                CASE
                    WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 60 THEN 'ESTRELLA'
                    WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 35 THEN 'RENTABLE'
                    WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) >= 10 THEN 'MARGINAL'
                    WHEN PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) <  10 THEN 'CRITICO'
                    ELSE 'SIN_DATOS'
                END                                               AS clasificacion
            FROM products p
            LEFT JOIN sale_details sd ON sd.product_id = p.id
            LEFT JOIN sales s ON s.id = sd.sale_id
                AND s.restaurant_id = p_restaurant_id
                AND s.status        = 'entregada'
                AND TRUNC(s.created_at) BETWEEN p_fecha_ini AND p_fecha_fin
            WHERE p.restaurant_id = p_restaurant_id
              AND p.active = 1
            GROUP BY p.id, p.name, p.category, p.price, p.cost_price
            ORDER BY ganancia_neta DESC NULLS LAST;
    END PRC_REPORTE_RENTABILIDAD;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_ANALISIS_PAGOS
    -- Desglose por método de pago con detalles de tarjeta, efectivo y
    -- transferencias. Incluye subtotales con ROLLUP.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_ANALISIS_PAGOS(
        p_restaurant_id IN  NUMBER,
        p_fecha_ini     IN  DATE,
        p_fecha_fin     IN  DATE,
        p_cursor        OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT
                sp.payment_method                                AS metodo_pago,
                COUNT(*)                                         AS num_transacciones,
                NVL(SUM(sp.amount), 0)                           AS total_recaudado,
                ROUND(NVL(AVG(sp.amount), 0), 2)                 AS ticket_promedio,
                ROUND(
                    NVL(SUM(sp.amount), 0) /
                    NULLIF(SUM(SUM(sp.amount)) OVER(), 0) * 100
                , 2)                                             AS pct_del_total,
                COUNT(CASE WHEN sp.card_type = 'credit' THEN 1 END) AS pagos_credito,
                COUNT(CASE WHEN sp.card_type = 'debit'  THEN 1 END) AS pagos_debito,
                MAX(sp.bank_name)                                AS banco_mas_frecuente,
                NVL(SUM(sp.cash_received), 0)                    AS total_efectivo_recibido,
                NVL(SUM(sp.cash_change), 0)                      AS total_cambio_devuelto
            FROM sale_payments sp
            JOIN sales s ON s.id = sp.sale_id
            WHERE s.restaurant_id = p_restaurant_id
              AND TRUNC(sp.created_at) BETWEEN p_fecha_ini AND p_fecha_fin
              AND s.status != 'cancelada'
            GROUP BY ROLLUP(sp.payment_method)
            ORDER BY total_recaudado DESC NULLS LAST;
    END PRC_ANALISIS_PAGOS;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_GANANCIA_NETA
    -- Calcula la ganancia neta estimada en un período, excluyendo el costo de domicilio
    -- (ingresos de ventas entregadas - domicilios) - (costo estimado de esas ventas)
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_GANANCIA_NETA(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER IS
        v_ingresos NUMBER := 0;
        v_costos   NUMBER := 0;
    BEGIN
        SELECT
            NVL(SUM(s.total - s.delivery_fee), 0),
            NVL(SUM(
                (SELECT NVL(SUM(sd.cost_price_snapshot * sd.quantity), 0)
                 FROM sale_details sd WHERE sd.sale_id = s.id)
            ), 0)
        INTO v_ingresos, v_costos
        FROM sales s
        WHERE s.restaurant_id = p_restaurant_id
          AND s.status        = 'entregada'
          AND TRUNC(s.created_at) BETWEEN p_fecha_ini AND p_fecha_fin;

        RETURN ROUND(v_ingresos - v_costos, 2);
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_GANANCIA_NETA;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_TOTAL_VENTAS
    -- Suma el total de ventas entregadas en un período, excluyendo costo de domicilio.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_TOTAL_VENTAS(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER IS
        v_total NUMBER := 0;
    BEGIN
        SELECT NVL(SUM(total - delivery_fee), 0)
        INTO v_total
        FROM sales
        WHERE restaurant_id = p_restaurant_id
          AND status        = 'entregada'
          AND TRUNC(created_at) BETWEEN p_fecha_ini AND p_fecha_fin;

        RETURN ROUND(v_total, 2);
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_TOTAL_VENTAS;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_TICKET_PROMEDIO
    -- Calcula el ticket promedio de ventas en un período, excluyendo costo de domicilio.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_TICKET_PROMEDIO(
        p_restaurant_id IN NUMBER,
        p_fecha_ini     IN DATE,
        p_fecha_fin     IN DATE
    ) RETURN NUMBER IS
        v_promedio NUMBER;
    BEGIN
        SELECT ROUND(AVG(total - delivery_fee), 2)
        INTO v_promedio
        FROM sales
        WHERE restaurant_id = p_restaurant_id
          AND status        = 'entregada'
          AND TRUNC(created_at) BETWEEN p_fecha_ini AND p_fecha_fin;

        RETURN NVL(v_promedio, 0);
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_TICKET_PROMEDIO;

END PKG_VENTAS;
/
