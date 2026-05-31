-- =============================================================
-- PKG_OWNER
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Dashboard y analítica multi-restaurante para dueños.
--            KPIs globales, comparativos entre locales,
--            top platos de la cadena y detección de pérdidas.
-- Dependencias: PKG_INVENTARIO, VW_OWNER_DASHBOARD
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_OWNER AS

    -- Dashboard consolidado de todos los restaurantes del dueño
    PROCEDURE PRC_DASHBOARD_DUENO(
        p_owner_id IN  NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    );

    -- KPIs globales del dueño (1 registro consolidado de toda la cadena)
    PROCEDURE PRC_KPI_GLOBAL(
        p_owner_id IN  NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    );

    -- Comparativo mensual entre locales del dueño
    PROCEDURE PRC_COMPARAR_LOCALES(
        p_owner_id IN  NUMBER,
        p_mes      IN  DATE DEFAULT NULL,
        p_cursor   OUT SYS_REFCURSOR
    );

    -- Top N platos más rentables en toda la cadena
    PROCEDURE PRC_TOP_PLATOS_CADENA(
        p_owner_id IN  NUMBER,
        p_top_n    IN  NUMBER DEFAULT 10,
        p_cursor   OUT SYS_REFCURSOR
    );

    -- Retorna 1 si algún restaurante del dueño opera en pérdidas este mes
    FUNCTION FN_TIENE_PERDIDAS_CADENA(
        p_owner_id IN NUMBER
    ) RETURN NUMBER;

    -- Retorna el número de locales activos del dueño
    FUNCTION FN_TOTAL_LOCALES(
        p_owner_id IN NUMBER
    ) RETURN NUMBER;

END PKG_OWNER;
/

CREATE OR REPLACE PACKAGE BODY PKG_OWNER AS

    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_DASHBOARD_DUENO
    -- Usa la vista VW_OWNER_DASHBOARD para devolver KPIs por restaurante.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_DASHBOARD_DUENO(
        p_owner_id IN  NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT *
            FROM VW_OWNER_DASHBOARD
            WHERE owner_id = p_owner_id
            ORDER BY ingresos_mes DESC;
    END PRC_DASHBOARD_DUENO;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_KPI_GLOBAL
    -- Agrega los KPIs de todos los locales en un único registro.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_KPI_GLOBAL(
        p_owner_id IN  NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT
                COUNT(DISTINCT restaurant_id)        AS total_locales,
                NVL(SUM(ventas_hoy), 0)              AS ventas_hoy_cadena,
                NVL(SUM(ingresos_mes), 0)            AS ingresos_cadena_mes,
                NVL(SUM(ganancia_mes), 0)            AS ganancia_cadena_mes,
                ROUND(AVG(ticket_promedio_mes), 2)   AS ticket_promedio_cadena,
                FN_TIENE_PERDIDAS_CADENA(p_owner_id) AS alerta_perdidas
            FROM VW_OWNER_DASHBOARD
            WHERE owner_id = p_owner_id;
    END PRC_KPI_GLOBAL;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_COMPARAR_LOCALES
    -- Compara ingresos, costos, ganancia y ranking entre locales en un mes.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_COMPARAR_LOCALES(
        p_owner_id IN  NUMBER,
        p_mes      IN  DATE,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
        v_mes DATE := NVL(TRUNC(p_mes, 'MM'), TRUNC(SYSDATE, 'MM'));
    BEGIN
        OPEN p_cursor FOR
            SELECT
                r.id                               AS restaurant_id,
                r.name                             AS restaurant_name,
                TO_CHAR(v_mes, 'YYYY-MM')          AS mes,
                COUNT(s.id)                        AS total_ventas,
                NVL(SUM(s.total), 0)               AS ingresos_brutos,
                NVL(SUM(
                    (SELECT SUM(NVL(sd.cost_price_snapshot,0) * sd.quantity)
                     FROM sale_details sd WHERE sd.sale_id = s.id)
                ), 0)                              AS costo_estimado,
                NVL(SUM(s.total), 0) - NVL(SUM(
                    (SELECT SUM(NVL(sd.cost_price_snapshot,0) * sd.quantity)
                     FROM sale_details sd WHERE sd.sale_id = s.id)
                ), 0)                              AS ganancia_estimada,
                RANK() OVER (ORDER BY NVL(SUM(s.total), 0) DESC) AS ranking_cadena
            FROM restaurants r
            LEFT JOIN sales s ON s.restaurant_id = r.id
                AND s.status               = 'entregada'
                AND TRUNC(s.created_at, 'MM') = v_mes
            WHERE r.owner_id = p_owner_id
            GROUP BY r.id, r.name
            ORDER BY ingresos_brutos DESC;
    END PRC_COMPARAR_LOCALES;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_TOP_PLATOS_CADENA
    -- Ranking de los N platos más rentables en toda la cadena.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_TOP_PLATOS_CADENA(
        p_owner_id IN  NUMBER,
        p_top_n    IN  NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT *
            FROM (
                SELECT
                    p.name                              AS producto,
                    r.name                              AS restaurante,
                    p.price                             AS precio_venta,
                    NVL(p.cost_price, 0)                AS costo,
                    PKG_INVENTARIO.FN_MARGEN_GANANCIA(p.id) AS margen_pct,
                    NVL(SUM(sd.quantity), 0)            AS unidades_vendidas,
                    NVL(SUM(sd.line_total), 0)          AS ingresos_totales,
                    RANK() OVER (ORDER BY NVL(SUM(sd.line_total), 0) DESC) AS ranking
                FROM products p
                JOIN restaurants r ON r.id = p.restaurant_id
                    AND r.owner_id = p_owner_id
                LEFT JOIN sale_details sd ON sd.product_id = p.id
                LEFT JOIN sales s ON s.id = sd.sale_id AND s.status = 'entregada'
                WHERE p.active = 1
                GROUP BY p.id, p.name, p.price, p.cost_price, r.name
            )
            WHERE ranking <= p_top_n
            ORDER BY ranking;
    END PRC_TOP_PLATOS_CADENA;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_TIENE_PERDIDAS_CADENA
    -- Retorna 1 si algún restaurante del dueño tiene ganancia_mes negativa.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_TIENE_PERDIDAS_CADENA(
        p_owner_id IN NUMBER
    ) RETURN NUMBER IS
        v_count NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_count
        FROM VW_OWNER_DASHBOARD
        WHERE owner_id    = p_owner_id
          AND ganancia_mes < 0;

        RETURN CASE WHEN v_count > 0 THEN 1 ELSE 0 END;
    END FN_TIENE_PERDIDAS_CADENA;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_TOTAL_LOCALES
    -- Retorna cuántos restaurantes activos tiene el dueño.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_TOTAL_LOCALES(
        p_owner_id IN NUMBER
    ) RETURN NUMBER IS
        v_count NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_count
        FROM restaurants
        WHERE owner_id = p_owner_id
          AND active   = 1;

        RETURN v_count;
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_TOTAL_LOCALES;

END PKG_OWNER;
/
