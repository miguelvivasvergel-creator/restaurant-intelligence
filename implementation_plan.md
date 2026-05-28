# 🚀 Rivelis DB — Plan Senior Completo para Exposoftware

## ¿Qué tiene este sistema actualmente?

Antes de decir qué falta, reconocemos lo que YA existe y está bien hecho:

| ✅ Ya implementado | Nivel |
|---|---|
| Oracle Identity Columns + FK constraints | ✅ Correcto |
| Paquetes: PKG_VENTAS, PKG_CAJA, PKG_INVENTARIO, PKG_AUDITORIA, PKG_EXCEPCIONES | ✅ Existe |
| Triggers: TRG_AUDIT_SALES, TRG_DESCUENTO_STOCK, TRG_INIT_CUSTOMER, TRG_UPDATE_CUSTOMER | ✅ Existen |
| Funciones: FN_GANANCIA_NETA, FN_TOTAL_VENTAS, FN_VERIFICAR_STOCK | ✅ Existen |
| Procedimientos: PRC_ABRIR_CAJA, PRC_CERRAR_CAJA, PRC_AJUSTAR_STOCK | ✅ Existen |
| Vistas: VW_PRODUCTOS_BAJO_STOCK, VW_RESUMEN_CAJA, VW_RESUMEN_CLIENTES, VW_VENTAS_DEL_DIA | ✅ Existen |
| JWT con RTR (Refresh Token Rotation) + Replay Attack Detection en Oracle | ✅ Production-ready |
| Pessimistic Locking (`SELECT FOR UPDATE`) en ventas y productos | ✅ Correcto |
| Multi-tenant con aislamiento por `restaurant_id` | ✅ Correcto |
| WebSocket con JWT + aislamiento tenant | ✅ Avanzado |
| Rate limiting, CORS hardening, security headers | ✅ Production-ready |

**El sistema ya es más avanzado que el promedio académico.** Las correcciones del profesor no son porque esté mal, sino porque hay 4 agujeros conceptuales específicos que, al cerrarlos, hacen la diferencia entre una base de datos de clase y una base de datos real de producción.

---

## Las 4 Correcciones — Por qué el profesor tiene razón

### ❌ Corrección 1: Sin margen de ganancia
`products.price` existe pero `products.cost_price` no. La función `FN_GANANCIA_NETA` calcula ingresos menos gastos operativos, pero **no sabe si un plato específico es rentable**. Un restaurante puede vender 100 hamburguesas y aun así perder dinero si el costo de la carne subió.

### ❌ Corrección 2: La app no piensa en dueños con múltiples restaurantes
Toda la lógica asume `restaurant_id` fijo. Un dueño con 3 locales tiene que entrar 3 veces a ver 3 dashboards separados. No hay vista consolidada, no hay `PKG_OWNER`, no hay comparativo entre locales.

### ❌ Corrección 3: Stock por plato es conceptualmente incorrecto ← **La más importante**
`products.stock = 50` implica que el restaurante tiene 50 hamburguesas terminadas en un estante. **Eso no existe en gastronomía.** Lo que existe es: 8 kg de carne, 30 panes, 2 kg de queso. El stock debe ser de **ingredientes**, y los platos deben tener **recetas** que definan cuánto de cada ingrediente consumen.

`TRG_DESCUENTO_STOCK` y `PRC_AJUSTAR_STOCK` actuales son una solución de parche a un modelo de datos incorrecto. El trigger dispara pero descuenta lo equivocado.

### ❌ Corrección 4: Pagos sin datos de transacción
`sale_payments.payment_method = 'card'` no dice nada útil. Para el dueño, para contabilidad, para reconciliación bancaria, necesitas: código de autorización del datáfono, banco, últimos 4 dígitos, si fue crédito o débito, referencia de transferencia, etc.

---

> [!IMPORTANT]
> **APROBACIÓN REQUERIDA.** Este plan modifica tablas existentes y agrega 18 nuevos objetos Oracle. Nada se ejecuta hasta que lo apruebes. Lee especialmente el Módulo 3 (inventario) porque reemplaza lógica existente.

---

## Arquitectura General — Esquema Completo

```
┌─────────────────────────────────────────────────────────────────────┐
│                         RIVELIS DATABASE                             │
│                                                                       │
│  ┌──────────┐    ┌─────────────────────────────────────────────┐    │
│  │  USERS   │───▶│              RESTAURANTS                     │    │
│  │  (owner) │    │  + subscription_plan  + max_locations        │    │
│  └──────────┘    └──────────────┬──────────────────────────────┘    │
│                                  │                                   │
│         ┌────────────────────────┼──────────────────────────┐       │
│         ▼                        ▼                           ▼       │
│  ┌────────────┐         ┌──────────────┐           ┌──────────────┐ │
│  │  PRODUCTS  │         │    SALES     │           │    STAFF     │ │
│  │ +cost_price│◀──┐     │              │           │              │ │
│  └─────┬──────┘   │     └──────┬───────┘           └──────────────┘ │
│        │          │            │                                     │
│        │    ┌─────┴──────┐  ┌──┴──────────┐ ┌───────────────────┐  │
│        │    │SALE_DETAILS│  │SALE_PAYMENTS│ │  CASH_SESSIONS    │  │
│        │    │+cost_snap  │  │+card_last4  │ │                   │  │
│        │    │+margin_snap│  │+auth_code   │ │                   │  │
│        │    └────────────┘  │+bank_name   │ └───────────────────┘  │
│        │                    │+card_type   │                         │
│        │                    │+trans_ref   │                         │
│        ▼                    └─────────────┘                         │
│  ┌──────────────┐                                                    │
│  │ RECIPE_ITEMS │────▶ ┌─────────────────┐  ┌──────────────────┐   │
│  │ (NUEVA)      │      │  INGREDIENTS    │  │INVENTORY_ALERTS  │   │
│  └──────────────┘      │  (NUEVA)        │  │(NUEVA)           │   │
│                         │  stock_qty/unit │  │                  │   │
│                         └─────────────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## MÓDULO 1 — Margen de Ganancia por Plato

### Problema técnico exacto

`FN_GANANCIA_NETA` calcula: `SUM(ventas) - SUM(gastos_operativos)`.  
Eso mide si el restaurante es rentable, pero **no por plato individual**.

El dueño necesita saber: *"¿La Pizza Margarita me da margen o la estoy vendiendo a pérdida?"*

### Solución

---

#### [MODIFY] `products` — Añadir columna `cost_price`

```sql
-- Añadir a tabla products existente
ALTER TABLE products ADD (
    cost_price  NUMBER(12,4) DEFAULT 0 NOT NULL,
    -- Costo estimado de producción por porción (ingredientes + mano de obra directa)
    -- Se calcula automáticamente desde FN_COSTO_REAL_PLATO cuando hay receta
    -- O se ingresa manualmente si no se usa el módulo de recetas
    
    CONSTRAINT chk_cost_price CHECK (cost_price >= 0)
);

-- Índice para consultas de análisis de rentabilidad
CREATE INDEX idx_products_cost ON products (restaurant_id, cost_price, price);
```

#### [MODIFY] [product_model.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/models/product_model.py)

```python
# Añadir a clase Product (después de price):
cost_price = Column(
    Numeric(12, 4),      # Más preciso que Float para dinero
    nullable=False,
    default=0.0,
    comment="Costo de producción estimado por porción"
)
```

#### [MODIFY] [product_schema.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/schemas/product_schema.py)

```python
class ProductCreate(BaseModel):
    # ... campos existentes ...
    cost_price: float = Field(ge=0, default=0.0)

class ProductResponse(BaseModel):
    # ... campos existentes ...
    cost_price: float
    # Campos calculados que añadiremos al response:
    margin_pct: Optional[float] = None      # (price - cost) / price * 100
    margin_abs: Optional[float] = None      # price - cost (ganancia por unidad)
```

---

#### [NEW] Función Oracle: `FN_MARGEN_GANANCIA`

```sql
CREATE OR REPLACE FUNCTION FN_MARGEN_GANANCIA(
    p_product_id IN NUMBER
) RETURN NUMBER IS
/*
    Retorna el margen de ganancia en % para un producto.
    
    Lógica:
    - Si hay receta: usa FN_COSTO_REAL_PLATO (costo real por ingredientes)
    - Si no hay receta: usa cost_price manual del producto
    - Si cost_price = 0: retorna NULL (sin datos suficientes)
    
    Fórmula: (precio_venta - costo) / precio_venta * 100
    Ejemplo: precio=$15, costo=$6 → margen = 60%
*/
    v_price      products.price%TYPE;
    v_cost       products.cost_price%TYPE;
    v_has_recipe NUMBER;
BEGIN
    SELECT price, NVL(cost_price, 0)
    INTO v_price, v_cost
    FROM products
    WHERE id = p_product_id;

    -- Verificar si tiene receta de ingredientes registrada
    SELECT COUNT(*) INTO v_has_recipe
    FROM recipe_items WHERE product_id = p_product_id;

    -- Prioridad: costo real de receta sobre costo manual
    IF v_has_recipe > 0 THEN
        v_cost := FN_COSTO_REAL_PLATO(p_product_id);
    END IF;

    IF v_cost = 0 OR v_price = 0 THEN
        RETURN NULL;
    END IF;

    -- Retornar margen redondeado a 2 decimales
    RETURN ROUND(((v_price - v_cost) / v_price) * 100, 2);

EXCEPTION
    WHEN NO_DATA_FOUND THEN RETURN NULL;
    WHEN ZERO_DIVIDE   THEN RETURN NULL;
END FN_MARGEN_GANANCIA;
/
```

#### [NEW] Trigger: `TRG_VALIDATE_MARGIN`

```sql
CREATE OR REPLACE TRIGGER TRG_VALIDATE_MARGIN
    BEFORE INSERT OR UPDATE OF price, cost_price ON products
    FOR EACH ROW
/*
    Protege contra registrar platos donde el precio de venta
    sea MENOR o IGUAL al costo. Eso garantiza pérdida asegurada.
    
    Solo aplica cuando cost_price > 0 (ya fue registrado).
    Lanza error de Oracle (-20010) que FastAPI captura como HTTP 500.
*/
DECLARE
    v_margin NUMBER;
BEGIN
    IF :NEW.cost_price IS NOT NULL 
       AND :NEW.cost_price > 0 
       AND :NEW.price > 0 THEN

        v_margin := ((:NEW.price - :NEW.cost_price) / :NEW.price) * 100;

        IF v_margin <= 0 THEN
            PKG_EXCEPCIONES.LANZAR_ERROR(
                -20010,
                'Margen negativo: El precio (' || :NEW.price ||
                ') no puede ser <= al costo (' || :NEW.cost_price || '). ' ||
                'Margen calculado: ' || ROUND(v_margin, 2) || '%'
            );
        END IF;

        -- Advertencia si el margen es peligrosamente bajo (< 10%)
        IF v_margin < 10 THEN
            -- No bloqueamos pero registramos en auditoría
            INSERT INTO audit_log (
                table_name, record_id, action, old_value, new_value, changed_at
            ) VALUES (
                'PRODUCTS', :NEW.id, 'LOW_MARGIN_WARNING',
                'margin_prev=' || FN_MARGEN_GANANCIA(:OLD.id),
                'margin_new=' || ROUND(v_margin, 2) || '%',
                SYSDATE
            );
        END IF;
    END IF;
END TRG_VALIDATE_MARGIN;
/
```

#### [MODIFY] `PKG_VENTAS` — Añadir `PRC_REPORTE_RENTABILIDAD`

```sql
-- En el PACKAGE BODY de PKG_VENTAS, añadir:
PROCEDURE PRC_REPORTE_RENTABILIDAD(
    p_restaurant_id IN  NUMBER,
    p_fecha_ini     IN  DATE,
    p_fecha_fin     IN  DATE,
    p_cursor        OUT SYS_REFCURSOR
) IS
/*
    Reporte de rentabilidad por plato en un período.
    Ordena de mayor a menor ganancia neta generada.
    
    Integra con:
    - FN_MARGEN_GANANCIA: margen % del plato
    - sale_details: unidades vendidas y revenues
    - products.cost_price: costo base
*/
BEGIN
    OPEN p_cursor FOR
        SELECT
            p.id                                            AS product_id,
            p.name                                          AS producto,
            p.category                                      AS categoria,
            p.price                                         AS precio_venta,
            NVL(p.cost_price, 0)                            AS costo_produccion,
            FN_MARGEN_GANANCIA(p.id)                        AS margen_pct,
            -- Análisis de ventas
            NVL(SUM(sd.quantity), 0)                        AS unidades_vendidas,
            NVL(SUM(sd.line_total), 0)                      AS ingresos_brutos,
            NVL(SUM(sd.quantity * NVL(p.cost_price, 0)), 0) AS costo_total_vendido,
            -- Ganancia neta = ingresos - costos directos
            NVL(SUM(sd.line_total), 0) - 
              NVL(SUM(sd.quantity * NVL(p.cost_price, 0)), 0) AS ganancia_neta,
            -- Clasificación por rentabilidad
            CASE
                WHEN FN_MARGEN_GANANCIA(p.id) >= 60 THEN 'ESTRELLA'
                WHEN FN_MARGEN_GANANCIA(p.id) >= 35 THEN 'RENTABLE'
                WHEN FN_MARGEN_GANANCIA(p.id) >= 10 THEN 'MARGINAL'
                WHEN FN_MARGEN_GANANCIA(p.id) < 10  THEN 'CRÍTICO'
                ELSE 'SIN_DATOS'
            END                                             AS clasificacion
        FROM products p
        LEFT JOIN sale_details sd ON sd.product_id = p.id
        LEFT JOIN sales s         ON s.id = sd.sale_id
            AND s.restaurant_id = p_restaurant_id
            AND s.status        = 'entregada'
            AND TRUNC(s.created_at) BETWEEN p_fecha_ini AND p_fecha_fin
        WHERE p.restaurant_id = p_restaurant_id
          AND p.active = 1
        GROUP BY p.id, p.name, p.category, p.price, p.cost_price
        ORDER BY ganancia_neta DESC NULLS LAST;
END PRC_REPORTE_RENTABILIDAD;
```

#### [MODIFY] `SaleDetail` — Snapshot de costo al momento de venta

```python
# En sale_model.py, añadir a SaleDetail:
cost_price_snapshot = Column(Numeric(12, 4), nullable=True, default=0)
# Guarda el costo del ingrediente en el momento de la venta.
# Crítico: el costo_price puede cambiar pero el registro histórico debe ser inmutable.

margin_pct_snapshot  = Column(Numeric(6, 2), nullable=True)
# Margen % calculado en el momento de la venta para análisis histórico preciso.
```

```sql
ALTER TABLE sale_details ADD (
    cost_price_snapshot NUMBER(12,4) DEFAULT 0,
    margin_pct_snapshot NUMBER(6,2)
);
```

> [!TIP]
> El "snapshot" es una práctica senior clave: cuando el precio del ingrediente sube mañana, los reportes históricos de hoy deben conservar el margen real de entonces. Sin snapshot, el historial queda contaminado.

---

## MÓDULO 2 — Visión Multi-Restaurante (Para el Dueño)

### Problema técnico exacto

`restaurant_id` en JWT → aísla correctamente por tenant.  
Pero un `User` con `role='owner'` puede tener `owned_restaurants` (ya existe la FK).  
Sin embargo, no hay **ningún endpoint ni vista** que consolide sus múltiples locales.

### Solución

---

#### [NEW] Tabla: `RESTAURANT_SUBSCRIPTION` — Plan del dueño

```sql
CREATE TABLE restaurant_subscription (
    id              NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    owner_id        NUMBER NOT NULL REFERENCES users(id),
    plan_type       VARCHAR2(20) DEFAULT 'basic'
                    CONSTRAINT chk_plan CHECK (plan_type IN ('basic','pro','enterprise')),
    max_locations   NUMBER DEFAULT 1,
    billing_date    DATE,
    active          NUMBER(1) DEFAULT 1,
    created_at      DATE DEFAULT SYSDATE
);
-- Permite al sistema saber cuántos restaurantes puede tener cada dueño
-- y monetizar la plataforma (SaaS multi-tenant)
```

#### [NEW] Vista: `VW_OWNER_DASHBOARD`

```sql
CREATE OR REPLACE VIEW VW_OWNER_DASHBOARD AS
/*
    Vista consolidada para dueños multi-restaurante.
    Muestra KPIs del mes actual por cada local del dueño.
    
    Diseño: LEFT JOIN para que aparezcan restaurantes sin ventas (inactividad visible).
*/
SELECT
    u.id                                    AS owner_id,
    u.username                              AS owner_name,
    u.email                                 AS owner_email,
    r.id                                    AS restaurant_id,
    r.name                                  AS restaurant_name,
    r.active                                AS local_activo,
    -- Ventas del día actual
    COUNT(DISTINCT CASE
        WHEN TRUNC(s.created_at) = TRUNC(SYSDATE)
             AND s.status != 'cancelada'
        THEN s.id END)                      AS ventas_hoy,
    -- Ingresos del mes actual
    NVL(SUM(CASE
        WHEN TRUNC(s.created_at, 'MM') = TRUNC(SYSDATE, 'MM')
             AND s.status = 'entregada'
        THEN s.total ELSE 0 END), 0)        AS ingresos_mes,
    -- Costo estimado del mes (requiere Módulo 3 para ser real)
    NVL(SUM(CASE
        WHEN TRUNC(s.created_at, 'MM') = TRUNC(SYSDATE, 'MM')
             AND s.status = 'entregada'
        THEN NVL(snap.costo_venta, 0) ELSE 0 END), 0) AS costo_mes,
    -- Ganancia neta estimada
    NVL(SUM(CASE
        WHEN TRUNC(s.created_at, 'MM') = TRUNC(SYSDATE, 'MM')
             AND s.status = 'entregada'
        THEN s.total - NVL(snap.costo_venta, 0) ELSE 0 END), 0) AS ganancia_mes,
    -- Staff activo en el local
    (SELECT COUNT(*) FROM staff st
     WHERE st.restaurant_id = r.id AND st.active = 1) AS staff_activo,
    -- Ticket promedio del mes
    ROUND(
        NVL(SUM(CASE
            WHEN TRUNC(s.created_at, 'MM') = TRUNC(SYSDATE, 'MM')
                 AND s.status = 'entregada'
            THEN s.total END), 0)
        / NULLIF(COUNT(DISTINCT CASE
            WHEN TRUNC(s.created_at, 'MM') = TRUNC(SYSDATE, 'MM')
                 AND s.status = 'entregada'
            THEN s.id END), 0),
    2)                                      AS ticket_promedio_mes
FROM users u
JOIN restaurants r ON r.owner_id = u.id
LEFT JOIN sales s ON s.restaurant_id = r.id
LEFT JOIN (
    -- Sub-query: costo total por venta usando snapshots de sale_details
    SELECT sd.sale_id,
           SUM(NVL(sd.cost_price_snapshot, 0) * sd.quantity) AS costo_venta
    FROM sale_details sd
    GROUP BY sd.sale_id
) snap ON snap.sale_id = s.id
WHERE u.role = 'owner'
GROUP BY u.id, u.username, u.email, r.id, r.name, r.active;
```

#### [NEW] Vista Materializada: `MVW_OWNER_MONTHLY_SUMMARY`

```sql
CREATE MATERIALIZED VIEW MVW_OWNER_MONTHLY_SUMMARY
BUILD DEFERRED
REFRESH COMPLETE ON DEMAND
START WITH SYSDATE
NEXT TRUNC(SYSDATE + 1)  -- Refresco automático cada noche a medianoche
AS
SELECT
    r.owner_id,
    r.id                            AS restaurant_id,
    r.name                          AS restaurant_name,
    TRUNC(s.created_at, 'MM')       AS mes,
    TO_CHAR(TRUNC(s.created_at, 'MM'), 'YYYY-MM') AS mes_label,
    COUNT(s.id)                     AS total_ventas,
    SUM(s.total)                    AS ingresos_brutos,
    -- Comparativo con mes anterior (LAG analítica)
    LAG(SUM(s.total)) OVER (
        PARTITION BY r.id
        ORDER BY TRUNC(s.created_at, 'MM')
    )                               AS ingresos_mes_anterior,
    -- Variación %
    ROUND(
        (SUM(s.total) - LAG(SUM(s.total)) OVER (
            PARTITION BY r.id
            ORDER BY TRUNC(s.created_at, 'MM')
        )) / NULLIF(LAG(SUM(s.total)) OVER (
            PARTITION BY r.id
            ORDER BY TRUNC(s.created_at, 'MM')
        ), 0) * 100
    , 2)                            AS variacion_pct_vs_mes_ant,
    -- Costo total del mes
    NVL(SUM(
        (SELECT SUM(NVL(sd2.cost_price_snapshot, 0) * sd2.quantity)
         FROM sale_details sd2 WHERE sd2.sale_id = s.id)
    ), 0)                           AS costo_total_mes,
    -- Ganancia
    SUM(s.total) - NVL(SUM(
        (SELECT SUM(NVL(sd2.cost_price_snapshot, 0) * sd2.quantity)
         FROM sale_details sd2 WHERE sd2.sale_id = s.id)
    ), 0)                           AS ganancia_estimada_mes
FROM restaurants r
JOIN sales s ON s.restaurant_id = r.id AND s.status = 'entregada'
GROUP BY r.owner_id, r.id, r.name, TRUNC(s.created_at, 'MM');

-- Job para refrescar la vista materializada cada noche
BEGIN
    DBMS_SCHEDULER.CREATE_JOB(
        job_name        => 'JOB_REFRESH_MVW_OWNER',
        job_type        => 'PLSQL_BLOCK',
        job_action      => 'BEGIN DBMS_MVIEW.REFRESH(''MVW_OWNER_MONTHLY_SUMMARY'',''C''); COMMIT; END;',
        start_date      => TRUNC(SYSDATE + 1),  -- Mañana a medianoche
        repeat_interval => 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
        enabled         => TRUE,
        comments        => 'Refresco nocturno del dashboard de dueños'
    );
END;
/
```

#### [NEW] Paquete: `PKG_OWNER`

```sql
CREATE OR REPLACE PACKAGE PKG_OWNER AS
/*
    Paquete para operaciones del dueño multi-restaurante.
    Encapsula toda la lógica de negocio que compete al owner,
    separada de la lógica operativa (PKG_VENTAS, PKG_CAJA).
*/

    -- Dashboard consolidado: todos sus restaurantes en un cursor
    PROCEDURE PRC_DASHBOARD_DUENO(
        p_owner_id  IN  NUMBER,
        p_cursor    OUT SYS_REFCURSOR
    );

    -- Comparativo mensual entre sus restaurantes
    PROCEDURE PRC_COMPARAR_LOCALES(
        p_owner_id  IN  NUMBER,
        p_mes       IN  DATE DEFAULT TRUNC(SYSDATE, 'MM'),
        p_cursor    OUT SYS_REFCURSOR
    );

    -- Ranking de platos más rentables a nivel de cadena (todos sus restaurantes)
    PROCEDURE PRC_TOP_PLATOS_CADENA(
        p_owner_id  IN  NUMBER,
        p_top_n     IN  NUMBER DEFAULT 10,
        p_cursor    OUT SYS_REFCURSOR
    );

    -- Retorna 1 si algún restaurante del dueño opera con pérdidas este mes
    FUNCTION FN_TIENE_PERDIDAS_CADENA(
        p_owner_id IN NUMBER
    ) RETURN NUMBER;  -- 1 = sí, 0 = no

    -- KPI global del dueño (ingresos totales, restaurantes activos, ticket promedio cadena)
    FUNCTION FN_KPI_GLOBAL(
        p_owner_id IN NUMBER
    ) RETURN SYS_REFCURSOR;

END PKG_OWNER;
/

CREATE OR REPLACE PACKAGE BODY PKG_OWNER AS

    PROCEDURE PRC_DASHBOARD_DUENO(
        p_owner_id IN NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT * FROM VW_OWNER_DASHBOARD
            WHERE owner_id = p_owner_id
            ORDER BY ingresos_mes DESC;
    END;

    PROCEDURE PRC_COMPARAR_LOCALES(
        p_owner_id IN NUMBER,
        p_mes      IN DATE,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT
                restaurant_id,
                restaurant_name,
                mes_label,
                total_ventas,
                ingresos_brutos,
                ingresos_mes_anterior,
                variacion_pct_vs_mes_ant,
                ganancia_estimada_mes,
                -- Ranking en la cadena
                RANK() OVER (ORDER BY ingresos_brutos DESC) AS ranking_cadena
            FROM MVW_OWNER_MONTHLY_SUMMARY
            WHERE owner_id    = p_owner_id
              AND mes         = TRUNC(p_mes, 'MM')
            ORDER BY ingresos_brutos DESC;
    END;

    PROCEDURE PRC_TOP_PLATOS_CADENA(
        p_owner_id IN NUMBER,
        p_top_n    IN NUMBER,
        p_cursor   OUT SYS_REFCURSOR
    ) IS
    BEGIN
        OPEN p_cursor FOR
            SELECT *
            FROM (
                SELECT
                    p.name              AS producto,
                    r.name              AS restaurante,
                    p.price             AS precio_venta,
                    p.cost_price        AS costo,
                    FN_MARGEN_GANANCIA(p.id) AS margen_pct,
                    SUM(sd.quantity)    AS unidades_vendidas,
                    SUM(sd.line_total)  AS ingresos_totales,
                    RANK() OVER (ORDER BY SUM(sd.line_total) DESC) AS ranking
                FROM products p
                JOIN restaurants r ON r.id = p.restaurant_id AND r.owner_id = p_owner_id
                LEFT JOIN sale_details sd ON sd.product_id = p.id
                LEFT JOIN sales s ON s.id = sd.sale_id AND s.status = 'entregada'
                WHERE p.active = 1
                GROUP BY p.id, p.name, p.price, p.cost_price, r.name
            )
            WHERE ranking <= p_top_n;
    END;

    FUNCTION FN_TIENE_PERDIDAS_CADENA(p_owner_id IN NUMBER) RETURN NUMBER IS
        v_count NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_count
        FROM VW_OWNER_DASHBOARD
        WHERE owner_id    = p_owner_id
          AND ganancia_mes < 0;
        RETURN CASE WHEN v_count > 0 THEN 1 ELSE 0 END;
    END;

    FUNCTION FN_KPI_GLOBAL(p_owner_id IN NUMBER) RETURN SYS_REFCURSOR IS
        v_cursor SYS_REFCURSOR;
    BEGIN
        OPEN v_cursor FOR
            SELECT
                COUNT(DISTINCT restaurant_id)   AS total_locales,
                SUM(ingresos_mes)               AS ingresos_cadena_mes,
                SUM(ganancia_mes)               AS ganancia_cadena_mes,
                ROUND(AVG(ticket_promedio_mes), 2) AS ticket_promedio_cadena,
                FN_TIENE_PERDIDAS_CADENA(p_owner_id) AS alerta_perdidas
            FROM VW_OWNER_DASHBOARD
            WHERE owner_id = p_owner_id;
        RETURN v_cursor;
    END;

END PKG_OWNER;
/
```

---

## MÓDULO 3 — Inventario Real por Ingredientes ← CORRECCIÓN MAYOR

### El argumento técnico completo

El modelo actual hace:
```
Venta de 1 Hamburguesa → TRG_DESCUENTO_STOCK → products.stock -= 1
```

Esto implica que `products.stock` representa **unidades del plato terminado almacenadas**.
En un restaurante eso sería: hamburguesas precocinadas en el freezer = irracional.

La realidad operativa de cualquier restaurante es:
```
Inventario: [Carne 8kg] [Pan 30u] [Queso 2kg] [Lechuga 1.5kg]
Receta Hamburguesa: 0.200kg carne + 1 pan + 0.050kg queso
Venta de 3 Hamburguesas: descuenta [0.600kg carne] [3 panes] [0.150kg queso]
```

`PRC_AJUSTAR_STOCK` y `TRG_DESCUENTO_STOCK` deben ser **reemplazados**, no parcheados.

---

#### [NEW] Tabla: `INGREDIENTS`

```sql
CREATE TABLE ingredients (
    id              NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    restaurant_id   NUMBER NOT NULL REFERENCES restaurants(id),
    name            VARCHAR2(150) NOT NULL,
    description     VARCHAR2(500),
    unit            VARCHAR2(20) NOT NULL
                    CONSTRAINT chk_unit_ing CHECK (
                        unit IN ('kg','g','litros','ml','unidades','porciones','docena')
                    ),
    stock_qty       NUMBER(12,4) NOT NULL DEFAULT 0,
    min_stock_qty   NUMBER(12,4) NOT NULL DEFAULT 0,
    -- Costo por unidad para calcular costo real del plato
    cost_per_unit   NUMBER(12,4) NOT NULL DEFAULT 0,
    -- Proveedor habitual
    supplier_name   VARCHAR2(200),
    supplier_phone  VARCHAR2(50),
    active          NUMBER(1) DEFAULT 1 CONSTRAINT chk_ing_active CHECK (active IN (0,1)),
    last_updated    DATE DEFAULT SYSDATE,
    created_at      DATE DEFAULT SYSDATE,

    CONSTRAINT chk_stock_qty_pos   CHECK (stock_qty >= 0),
    CONSTRAINT chk_min_stock_pos   CHECK (min_stock_qty >= 0),
    CONSTRAINT chk_cost_per_unit   CHECK (cost_per_unit >= 0),
    CONSTRAINT uq_ingredient_name  UNIQUE (restaurant_id, name)
);

CREATE INDEX idx_ingredients_restaurant ON ingredients (restaurant_id, active);
CREATE INDEX idx_ingredients_low_stock
    ON ingredients (restaurant_id, stock_qty, min_stock_qty);
```

#### [NEW] Tabla: `RECIPE_ITEMS`

```sql
CREATE TABLE recipe_items (
    id               NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    product_id       NUMBER NOT NULL REFERENCES products(id),
    ingredient_id    NUMBER NOT NULL REFERENCES ingredients(id),
    quantity_needed  NUMBER(12,4) NOT NULL,
    -- Cuánto de este ingrediente necesita 1 porción del plato
    -- Ejemplo: Hamburguesa necesita 0.200 kg de carne

    notes            VARCHAR2(200),  -- "Carne molida al 80/20", "Queso en láminas"

    CONSTRAINT chk_qty_needed CHECK (quantity_needed > 0),
    CONSTRAINT uq_recipe      UNIQUE (product_id, ingredient_id)
);

CREATE INDEX idx_recipe_product     ON recipe_items (product_id);
CREATE INDEX idx_recipe_ingredient  ON recipe_items (ingredient_id);
```

#### [NEW] Tabla: `INVENTORY_ALERTS`

```sql
CREATE TABLE inventory_alerts (
    id              NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    restaurant_id   NUMBER NOT NULL REFERENCES restaurants(id),
    ingredient_id   NUMBER REFERENCES ingredients(id),
    ingredient_name VARCHAR2(150) NOT NULL,
    current_qty     NUMBER(12,4),
    min_qty         NUMBER(12,4),
    alert_type      VARCHAR2(30)
                    CONSTRAINT chk_alert_type CHECK (
                        alert_type IN ('LOW_STOCK','OUT_OF_STOCK','NEGATIVE_BLOCKED')
                    ),
    resolved        NUMBER(1) DEFAULT 0,
    resolved_at     DATE,
    created_at      DATE DEFAULT SYSDATE,
    notes           VARCHAR2(500)
);

CREATE INDEX idx_inv_alerts_restaurant ON inventory_alerts (restaurant_id, resolved, created_at);
```

#### [NEW] Tabla: `INGREDIENT_MOVEMENTS` — Historial de movimientos

```sql
CREATE TABLE ingredient_movements (
    id              NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    restaurant_id   NUMBER NOT NULL REFERENCES restaurants(id),
    ingredient_id   NUMBER NOT NULL REFERENCES ingredients(id),
    sale_id         NUMBER REFERENCES sales(id),  -- NULL si es restock manual
    movement_type   VARCHAR2(20) NOT NULL
                    CONSTRAINT chk_mov_type CHECK (
                        movement_type IN ('VENTA','RESTOCK','AJUSTE','MERMA','DEVOLUCION')
                    ),
    quantity_delta  NUMBER(12,4) NOT NULL,  -- Negativo = salida, Positivo = entrada
    qty_before      NUMBER(12,4) NOT NULL,
    qty_after       NUMBER(12,4) NOT NULL,
    unit_cost       NUMBER(12,4),
    supplier_name   VARCHAR2(200),
    notes           VARCHAR2(500),
    created_by      NUMBER REFERENCES users(id),
    created_at      DATE DEFAULT SYSDATE
);

CREATE INDEX idx_ing_movements_rest ON ingredient_movements (restaurant_id, created_at);
CREATE INDEX idx_ing_movements_ing  ON ingredient_movements (ingredient_id, created_at);
-- Este historial permite: trazabilidad, auditoría, proyecciones de compra
```

---

#### [NEW] Función: `FN_COSTO_REAL_PLATO`

```sql
CREATE OR REPLACE FUNCTION FN_COSTO_REAL_PLATO(
    p_product_id IN NUMBER
) RETURN NUMBER IS
/*
    Calcula el costo REAL de producción de 1 porción del plato,
    sumando: quantity_needed * cost_per_unit de cada ingrediente en la receta.
    
    Retorna 0 si el plato no tiene receta registrada.
    
    Ejemplo:
    - Hamburguesa: 0.200kg carne × $25/kg + 1 pan × $0.80 + 0.050kg queso × $18/kg
    - = $5.00 + $0.80 + $0.90 = $6.70 costo por plato
*/
    v_costo NUMBER := 0;
BEGIN
    SELECT NVL(SUM(ri.quantity_needed * i.cost_per_unit), 0)
    INTO v_costo
    FROM recipe_items ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    WHERE ri.product_id = p_product_id
      AND i.active      = 1;

    RETURN ROUND(v_costo, 4);

EXCEPTION
    WHEN NO_DATA_FOUND THEN RETURN 0;
END FN_COSTO_REAL_PLATO;
/
```

#### [NEW] Función: `FN_VERIFICAR_STOCK_INGREDIENTES`

```sql
CREATE OR REPLACE FUNCTION FN_VERIFICAR_STOCK_INGREDIENTES(
    p_product_id IN NUMBER,
    p_cantidad   IN NUMBER  -- Número de porciones a preparar
) RETURN NUMBER IS          -- 1 = OK, 0 = Sin stock suficiente
/*
    Verifica si hay suficientes ingredientes para preparar p_cantidad porciones.
    
    REEMPLAZA a FN_VERIFICAR_STOCK que solo miraba products.stock.
    
    Regresa 0 si CUALQUIER ingrediente de la receta es insuficiente.
    Regresa 1 solo si TODOS los ingredientes tienen stock >= lo necesario.
    Regresa 1 también si el plato no tiene receta (backward compatibility).
*/
    v_sin_stock NUMBER;
    v_has_recipe NUMBER;
BEGIN
    -- Si no hay receta, backward compat: no bloqueamos
    SELECT COUNT(*) INTO v_has_recipe
    FROM recipe_items WHERE product_id = p_product_id;

    IF v_has_recipe = 0 THEN
        RETURN 1;  -- Sin receta: no podemos verificar, asumimos OK
    END IF;

    -- Contar ingredientes con stock insuficiente
    SELECT COUNT(*)
    INTO v_sin_stock
    FROM recipe_items ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    WHERE ri.product_id = p_product_id
      AND i.active      = 1
      AND i.stock_qty   < (ri.quantity_needed * p_cantidad);

    RETURN CASE WHEN v_sin_stock > 0 THEN 0 ELSE 1 END;

EXCEPTION
    WHEN OTHERS THEN RETURN 0;  -- En caso de duda, negar
END FN_VERIFICAR_STOCK_INGREDIENTES;
/
```

#### [NEW] Procedimiento: `PRC_DESCONTAR_INGREDIENTES`

```sql
CREATE OR REPLACE PROCEDURE PRC_DESCONTAR_INGREDIENTES(
    p_product_id  IN NUMBER,
    p_cantidad    IN NUMBER,
    p_sale_id     IN NUMBER DEFAULT NULL,
    p_staff_id    IN NUMBER DEFAULT NULL
) IS
/*
    Descuenta ingredientes del inventario cuando se confirma una venta.
    
    REEMPLAZA a PRC_AJUSTAR_STOCK.
    
    Pasos:
    1. Verificar stock antes de descontar (doble validación defensiva)
    2. Descontar de cada ingrediente en la receta
    3. Registrar movimiento en ingredient_movements (trazabilidad)
    4. Actualizar last_updated del ingrediente
    
    Usa CURSOR FOR UPDATE para bloqueo pesimista de ingredientes
    y prevención de deadlocks (via orden por ingredient_id).
*/
    CURSOR c_receta IS
        SELECT ri.ingredient_id, ri.quantity_needed,
               i.stock_qty, i.name AS ing_name
        FROM recipe_items ri
        JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE ri.product_id = p_product_id
          AND i.active = 1
        ORDER BY ri.ingredient_id  -- Orden determinístico previene deadlocks
        FOR UPDATE OF i.stock_qty NOWAIT;  -- NOWAIT: falla rápido si hay lock

    v_qty_needed  NUMBER;
    v_qty_before  NUMBER;
    v_qty_after   NUMBER;
    v_rest_id     NUMBER;
BEGIN
    -- Obtener restaurant_id del producto
    SELECT restaurant_id INTO v_rest_id
    FROM products WHERE id = p_product_id;

    FOR r IN c_receta LOOP
        v_qty_needed := r.quantity_needed * p_cantidad;
        v_qty_before := r.stock_qty;
        v_qty_after  := v_qty_before - v_qty_needed;

        -- Validación defensiva: no puede quedar negativo
        IF v_qty_after < 0 THEN
            PKG_EXCEPCIONES.LANZAR_ERROR(
                -20020,
                'Stock insuficiente del ingrediente "' || r.ing_name ||
                '". Disponible: ' || v_qty_before ||
                ', Necesario: ' || v_qty_needed
            );
        END IF;

        -- Descontar del ingrediente
        UPDATE ingredients
        SET stock_qty    = v_qty_after,
            last_updated = SYSDATE
        WHERE id = r.ingredient_id;

        -- Registrar movimiento (trazabilidad completa)
        INSERT INTO ingredient_movements (
            restaurant_id, ingredient_id, sale_id,
            movement_type, quantity_delta,
            qty_before, qty_after,
            unit_cost, notes, created_at
        ) VALUES (
            v_rest_id, r.ingredient_id, p_sale_id,
            'VENTA', -v_qty_needed,
            v_qty_before, v_qty_after,
            (SELECT cost_per_unit FROM ingredients WHERE id = r.ingredient_id),
            'Descuento por venta. Plato ID: ' || p_product_id ||
            ', Porciones: ' || p_cantidad,
            SYSDATE
        );
    END LOOP;

    -- Si la venta no tiene receta, no hay nada que descontar
    -- (backward compatible con productos sin receta)
    IF SQL%ROWCOUNT = 0 THEN
        NULL;  -- No es un error, simplemente no hay ingredientes configurados
    END IF;

EXCEPTION
    WHEN NO_DATA_FOUND THEN NULL;  -- Producto sin receta: OK
    WHEN OTHERS THEN
        PKG_EXCEPCIONES.LANZAR_ERROR(SQLCODE, SQLERRM);
END PRC_DESCONTAR_INGREDIENTES;
/
```

#### [NEW] Procedimiento: `PRC_RESTOCK_INGREDIENTE`

```sql
-- En PKG_INVENTARIO añadir:
PROCEDURE PRC_RESTOCK_INGREDIENTE(
    p_ingredient_id  IN NUMBER,
    p_cantidad       IN NUMBER,
    p_costo_unitario IN NUMBER DEFAULT NULL,
    p_proveedor      IN VARCHAR2 DEFAULT NULL,
    p_notas          IN VARCHAR2 DEFAULT NULL,
    p_user_id        IN NUMBER  DEFAULT NULL
) IS
    v_qty_before NUMBER;
    v_qty_after  NUMBER;
    v_rest_id    NUMBER;
BEGIN
    -- Leer estado actual con lock
    SELECT stock_qty, restaurant_id
    INTO v_qty_before, v_rest_id
    FROM ingredients
    WHERE id = p_ingredient_id
    FOR UPDATE;

    v_qty_after := v_qty_before + p_cantidad;

    -- Actualizar stock y opcionalmente el costo
    UPDATE ingredients
    SET stock_qty      = v_qty_after,
        cost_per_unit  = NVL(p_costo_unitario, cost_per_unit),
        supplier_name  = NVL(p_proveedor, supplier_name),
        last_updated   = SYSDATE
    WHERE id = p_ingredient_id;

    -- Registrar movimiento
    INSERT INTO ingredient_movements (
        restaurant_id, ingredient_id, movement_type,
        quantity_delta, qty_before, qty_after,
        unit_cost, supplier_name, notes,
        created_by, created_at
    ) VALUES (
        v_rest_id, p_ingredient_id, 'RESTOCK',
        p_cantidad, v_qty_before, v_qty_after,
        p_costo_unitario, p_proveedor,
        NVL(p_notas, 'Restock manual'),
        p_user_id, SYSDATE
    );

    -- Si había alerta de low stock, marcarla como resuelta
    UPDATE inventory_alerts
    SET resolved = 1, resolved_at = SYSDATE
    WHERE ingredient_id = p_ingredient_id
      AND resolved = 0;

    COMMIT;
END PRC_RESTOCK_INGREDIENTE;
```

#### [NEW] Trigger: `TRG_ALERT_LOW_INGREDIENT_STOCK`

```sql
CREATE OR REPLACE TRIGGER TRG_ALERT_LOW_INGREDIENT_STOCK
    AFTER UPDATE OF stock_qty ON ingredients
    FOR EACH ROW
/*
    Genera alertas automáticas cuando un ingrediente baja del mínimo.
    
    Detecta 2 condiciones:
    1. BAJO MÍNIMO: stock < min_stock (primera vez que cruza el umbral)
    2. SIN STOCK:   stock = 0 (crítico)
    
    Diseño: usa PRAGMA AUTONOMOUS_TRANSACTION para que el INSERT
    en inventory_alerts no afecte la transacción principal de la venta.
    Esto evita el problema de "mutating table" en Oracle.
*/
PRAGMA AUTONOMOUS_TRANSACTION;
BEGIN
    -- Condición 1: Cruzó el umbral de mínimo (solo al bajar, no al subir)
    IF :NEW.stock_qty < :NEW.min_stock_qty
       AND :OLD.stock_qty >= :OLD.min_stock_qty THEN

        INSERT INTO inventory_alerts (
            restaurant_id, ingredient_id, ingredient_name,
            current_qty, min_qty, alert_type, created_at, notes
        ) VALUES (
            :NEW.restaurant_id, :NEW.id, :NEW.name,
            :NEW.stock_qty, :NEW.min_stock_qty,
            'LOW_STOCK', SYSDATE,
            'Stock bajó de ' || :OLD.stock_qty || ' a ' || :NEW.stock_qty ||
            ' ' || :NEW.unit || '. Mínimo: ' || :NEW.min_stock_qty
        );
        COMMIT;
    END IF;

    -- Condición 2: Se agotó completamente
    IF :NEW.stock_qty = 0 AND :OLD.stock_qty > 0 THEN
        INSERT INTO inventory_alerts (
            restaurant_id, ingredient_id, ingredient_name,
            current_qty, min_qty, alert_type, created_at, notes
        ) VALUES (
            :NEW.restaurant_id, :NEW.id, :NEW.name,
            0, :NEW.min_stock_qty,
            'OUT_OF_STOCK', SYSDATE,
            '⚠️ INGREDIENTE AGOTADO: ' || :NEW.name
        );
        COMMIT;
    END IF;
END TRG_ALERT_LOW_INGREDIENT_STOCK;
/
```

#### [MODIFY] `PKG_INVENTARIO` — Añadir vista completa de estado

```sql
-- Nueva función en PKG_INVENTARIO:
FUNCTION FN_ESTADO_INVENTARIO(p_restaurant_id IN NUMBER) RETURN SYS_REFCURSOR IS
    v_cursor SYS_REFCURSOR;
BEGIN
    OPEN v_cursor FOR
        SELECT
            i.id, i.name, i.unit,
            i.stock_qty,
            i.min_stock_qty,
            i.cost_per_unit,
            i.stock_qty * i.cost_per_unit   AS valor_inventario,
            i.supplier_name,
            i.last_updated,
            -- Estado semáforo
            CASE
                WHEN i.stock_qty = 0                    THEN 'AGOTADO'
                WHEN i.stock_qty < i.min_stock_qty      THEN 'BAJO'
                WHEN i.stock_qty < i.min_stock_qty * 2  THEN 'PRECAUCIÓN'
                ELSE                                         'OK'
            END                              AS estado,
            -- Cuántos platos puedo preparar con este ingrediente
            (SELECT MIN(FLOOR(i.stock_qty / ri2.quantity_needed))
             FROM recipe_items ri2
             WHERE ri2.ingredient_id = i.id) AS porciones_posibles,
            -- Alertas activas
            (SELECT COUNT(*) FROM inventory_alerts ia
             WHERE ia.ingredient_id = i.id AND ia.resolved = 0) AS alertas_activas
        FROM ingredients i
        WHERE i.restaurant_id = p_restaurant_id
          AND i.active = 1
        ORDER BY
            CASE WHEN i.stock_qty = 0 THEN 0
                 WHEN i.stock_qty < i.min_stock_qty THEN 1
                 ELSE 2 END,
            i.name;
    RETURN v_cursor;
END FN_ESTADO_INVENTARIO;
```

---

## MÓDULO 4 — Pagos con Detalle Completo de Transacción

### El problema real

`sale_payments.payment_method = 'card'` es inútil para:
- **Contabilidad**: ¿Cuánto entró de Bancolombia vs Davivienda?
- **Reconciliación**: ¿El código de autorización `AUTH-482931` corresponde a qué venta?
- **Fraude**: ¿Alguien usó la misma tarjeta en 5 ventas seguidas?
- **Reportes regulatorios**: Separar crédito vs débito para declaración de impuestos.

---

#### [MODIFY] `sale_payments` — 10 nuevas columnas de detalle

```sql
ALTER TABLE sale_payments ADD (
    -- ── TARJETA (credit/debit card) ─────────────────────────────
    card_last4       VARCHAR2(4),
    -- Últimos 4 dígitos del PAN. NUNCA guardar el número completo (PCI-DSS)
    
    card_brand       VARCHAR2(30),
    -- Visa | Mastercard | Amex | Diners | Discover
    
    card_type        VARCHAR2(10)
                     CONSTRAINT chk_card_type CHECK (card_type IN ('credit','debit') OR card_type IS NULL),
    -- crédito o débito
    
    bank_name        VARCHAR2(100),
    -- Bancolombia, Davivienda, BBVA, Nequi (banco emisor)
    
    auth_code        VARCHAR2(50),
    -- Código de autorización del datáfono/pasarela. Ej: "AUTH-48293"
    -- Este código es el que relaciona la transacción con el banco
    
    terminal_id      VARCHAR2(50),
    -- ID del datáfono. Útil para reconciliación si hay múltiples terminales
    
    -- ── TRANSFERENCIA / NEQUI / DAVIPLATA ───────────────────────
    transaction_ref  VARCHAR2(100),
    -- Número de referencia/confirmación de la transferencia. Ej: "8472918374"
    
    sender_phone     VARCHAR2(20),
    -- Número de celular que envió el pago (Nequi, DaviPlata)
    
    -- ── EFECTIVO ────────────────────────────────────────────────
    cash_received    NUMBER(12,2),
    -- Cuánto pagó el cliente. Ej: cliente paga $50.000 una cuenta de $37.500
    
    cash_change      NUMBER(12,2)
    -- Cambio devuelto. Calculado automáticamente por trigger: received - amount
    -- Ej: $50.000 - $37.500 = $12.500 de cambio
);
```

#### [MODIFY] [sale_model.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/models/sale_model.py) — Clase `SalePayment`

```python
class SalePayment(Base):
    __tablename__ = "sale_payments"

    id             = Column(Integer, Identity(start=1), primary_key=True)
    sale_id        = Column(Integer, ForeignKey("sales.id"), nullable=False)
    payment_method = Column(String(20), nullable=False)
    amount         = Column(Numeric(12, 2), nullable=False)
    created_at     = Column(DateTime, default=datetime.utcnow)

    # ── Tarjeta ─────────────────────────────────────────────────────
    card_last4     = Column(String(4),   nullable=True)
    card_brand     = Column(String(30),  nullable=True)   # Visa, Mastercard, Amex
    card_type      = Column(String(10),  nullable=True)   # credit / debit
    bank_name      = Column(String(100), nullable=True)   # Bancolombia, Davivienda...
    auth_code      = Column(String(50),  nullable=True)   # Código del datáfono
    terminal_id    = Column(String(50),  nullable=True)   # ID del datáfono

    # ── Transferencia / Nequi / DaviPlata ────────────────────────────
    transaction_ref = Column(String(100), nullable=True)  # Referencia de confirmación
    sender_phone    = Column(String(20),  nullable=True)  # Número que envió

    # ── Efectivo ─────────────────────────────────────────────────────
    cash_received  = Column(Numeric(12, 2), nullable=True)  # Lo que dio el cliente
    cash_change    = Column(Numeric(12, 2), nullable=True)  # Cambio devuelto

    sale = relationship("Sale", back_populates="payments")
```

#### [NEW] Trigger: `TRG_VALIDATE_PAYMENT_DETAIL`

```sql
CREATE OR REPLACE TRIGGER TRG_VALIDATE_PAYMENT_DETAIL
    BEFORE INSERT OR UPDATE ON sale_payments
    FOR EACH ROW
/*
    Valida coherencia de datos según el método de pago:
    
    1. EFECTIVO: calcula cambio automáticamente si no se proveyó
    2. TARJETA: normaliza card_type, valida que last4 sean 4 dígitos
    3. TRANSFERENCIA/NEQUI/DAVIPLATA: limpia y valida referencia
    
    No bloquea (no lanza errores) para maximizar compatibilidad,
    pero normaliza y auto-completa los datos cuando es posible.
*/
BEGIN
    -- === NORMALIZAR payment_method ===
    :NEW.payment_method := LOWER(TRIM(:NEW.payment_method));

    -- === EFECTIVO: calcular cambio automáticamente ===
    IF :NEW.payment_method = 'cash' THEN
        IF :NEW.cash_received IS NOT NULL AND :NEW.cash_change IS NULL THEN
            :NEW.cash_change := :NEW.cash_received - :NEW.amount;
        END IF;
        -- Sanidad: cambio no puede ser negativo
        IF :NEW.cash_change IS NOT NULL AND :NEW.cash_change < 0 THEN
            PKG_EXCEPCIONES.LANZAR_ERROR(
                -20030,
                'El efectivo recibido (' || :NEW.cash_received ||
                ') es menor al monto cobrado (' || :NEW.amount || ')'
            );
        END IF;

    -- === TARJETA: validar y normalizar ===
    ELSIF :NEW.payment_method IN ('card', 'card_credit', 'card_debit') THEN
        -- Validar que last4 sea exactamente 4 dígitos si se proporcionó
        IF :NEW.card_last4 IS NOT NULL
           AND NOT REGEXP_LIKE(:NEW.card_last4, '^\d{4}$') THEN
            PKG_EXCEPCIONES.LANZAR_ERROR(
                -20031,
                'card_last4 debe ser exactamente 4 dígitos numéricos'
            );
        END IF;
        -- Normalizar card_brand
        :NEW.card_brand := INITCAP(TRIM(:NEW.card_brand));
        -- Normalizar card_type
        :NEW.card_type := LOWER(TRIM(:NEW.card_type));

    -- === NEQUI / DAVIPLATA: limpiar referencia ===
    ELSIF :NEW.payment_method IN ('nequi', 'daviplata') THEN
        IF :NEW.sender_phone IS NOT NULL THEN
            -- Remover caracteres no numéricos del teléfono
            :NEW.sender_phone := REGEXP_REPLACE(:NEW.sender_phone, '[^0-9]', '');
        END IF;

    -- === TRANSFERENCIA: normalizar referencia ===
    ELSIF :NEW.payment_method = 'transfer' THEN
        IF :NEW.transaction_ref IS NOT NULL THEN
            :NEW.transaction_ref := UPPER(TRIM(:NEW.transaction_ref));
        END IF;
    END IF;

END TRG_VALIDATE_PAYMENT_DETAIL;
/
```

#### [MODIFY] `PKG_CAJA` — `PRC_ANALISIS_PAGOS`

```sql
-- En PKG_CAJA añadir:
PROCEDURE PRC_ANALISIS_PAGOS(
    p_restaurant_id IN  NUMBER,
    p_fecha_ini     IN  DATE,
    p_fecha_fin     IN  DATE,
    p_cursor        OUT SYS_REFCURSOR
) IS
BEGIN
    OPEN p_cursor FOR
        SELECT
            sp.payment_method                           AS metodo_pago,
            COUNT(*)                                    AS num_transacciones,
            SUM(sp.amount)                              AS total_recaudado,
            ROUND(AVG(sp.amount), 2)                    AS ticket_promedio,
            ROUND(SUM(sp.amount) / SUM(SUM(sp.amount)) OVER() * 100, 2) AS pct_del_total,
            -- Detalle tarjeta
            COUNT(CASE WHEN sp.card_type = 'credit' THEN 1 END) AS pagos_credito,
            COUNT(CASE WHEN sp.card_type = 'debit'  THEN 1 END) AS pagos_debito,
            -- Banco más frecuente
            STATS_MODE(sp.bank_name)                    AS banco_mas_frecuente,
            -- Brand más frecuente
            STATS_MODE(sp.card_brand)                   AS marca_tarjeta_frecuente,
            -- Efectivo: total dado y cambio entregado
            SUM(NVL(sp.cash_received, 0))               AS total_efectivo_recibido,
            SUM(NVL(sp.cash_change,   0))               AS total_cambio_devuelto
        FROM sale_payments sp
        JOIN sales s ON s.id = sp.sale_id
        WHERE s.restaurant_id = p_restaurant_id
          AND TRUNC(sp.created_at) BETWEEN p_fecha_ini AND p_fecha_fin
          AND s.status != 'cancelada'
        GROUP BY ROLLUP(sp.payment_method)
        -- ROLLUP añade una fila de totales generales al final
        ORDER BY total_recaudado DESC NULLS LAST;
END PRC_ANALISIS_PAGOS;
```

---

## MÓDULO 5 — Trigger de Auditoría de Precios *(Bonus Senior)*

```sql
CREATE OR REPLACE TRIGGER TRG_AUDIT_PRICE_CHANGE
    AFTER UPDATE OF price, cost_price ON products
    FOR EACH ROW
/*
    Registra cambios de precio y costo en audit_log.
    
    Esto es crítico para:
    - Detectar si un empleado bajó precios sin autorización
    - Tener evidencia del margen histórico de cada plato
    - Compliance y auditoría contable
    
    Integra con PKG_AUDITORIA existente.
*/
PRAGMA AUTONOMOUS_TRANSACTION;
BEGIN
    IF :OLD.price != :NEW.price OR NVL(:OLD.cost_price, 0) != NVL(:NEW.cost_price, 0) THEN
        INSERT INTO audit_log (
            table_name, record_id, action,
            old_value, new_value,
            changed_at, changed_by
        ) VALUES (
            'PRODUCTS', :NEW.id,
            CASE
                WHEN :OLD.price != :NEW.price AND NVL(:OLD.cost_price,0) != NVL(:NEW.cost_price,0)
                THEN 'PRICE_AND_COST_CHANGE'
                WHEN :OLD.price != :NEW.price THEN 'PRICE_CHANGE'
                ELSE 'COST_CHANGE'
            END,
            JSON_OBJECT(
                'price'      VALUE :OLD.price,
                'cost_price' VALUE :OLD.cost_price,
                'margin_pct' VALUE FN_MARGEN_GANANCIA(:OLD.id)
            ),
            JSON_OBJECT(
                'price'      VALUE :NEW.price,
                'cost_price' VALUE :NEW.cost_price,
                'margin_pct' VALUE ((:NEW.price - :NEW.cost_price) / NULLIF(:NEW.price, 0) * 100)
            ),
            SYSDATE,
            SYS_CONTEXT('USERENV', 'SESSION_USER')
        );
        COMMIT;
    END IF;
END TRG_AUDIT_PRICE_CHANGE;
/
```

---

## MÓDULO 6 — Job Scheduler Oracle *(Ya tienes uno — añadir 2 más)*

```sql
-- Job 2: Sincronizar cost_price de products con FN_COSTO_REAL_PLATO cada noche
BEGIN
    DBMS_SCHEDULER.CREATE_JOB(
        job_name        => 'JOB_SYNC_PRODUCT_COSTS',
        job_type        => 'PLSQL_BLOCK',
        job_action      => '
            BEGIN
                UPDATE products p
                SET cost_price = FN_COSTO_REAL_PLATO(p.id),
                    last_updated = SYSDATE
                WHERE EXISTS (
                    SELECT 1 FROM recipe_items ri WHERE ri.product_id = p.id
                );
                COMMIT;
            END;
        ',
        start_date      => TRUNC(SYSDATE + 1) + 1/24,  -- 1:00 AM
        repeat_interval => 'FREQ=DAILY;BYHOUR=1;BYMINUTE=0',
        enabled         => TRUE,
        comments        => 'Sincroniza costo de platos con recetas actualizadas'
    );
END;
/

-- Job 3: Expirar alertas de inventario resueltas automáticamente
BEGIN
    DBMS_SCHEDULER.CREATE_JOB(
        job_name        => 'JOB_CLEANUP_INV_ALERTS',
        job_type        => 'PLSQL_BLOCK',
        job_action      => '
            BEGIN
                -- Auto-resolver alertas LOW_STOCK donde el stock ya superó el mínimo
                UPDATE inventory_alerts ia
                SET resolved = 1, resolved_at = SYSDATE
                WHERE resolved = 0
                  AND alert_type = ''LOW_STOCK''
                  AND EXISTS (
                    SELECT 1 FROM ingredients i
                    WHERE i.id = ia.ingredient_id
                      AND i.stock_qty >= i.min_stock_qty
                  );
                COMMIT;
            END;
        ',
        start_date      => TRUNC(SYSDATE + 1) + 2/24,  -- 2:00 AM
        repeat_interval => 'FREQ=DAILY;BYHOUR=2;BYMINUTE=0',
        enabled         => TRUE,
        comments        => 'Auto-resuelve alertas de inventario cuando el stock se recuperó'
    );
END;
/
```

---

## Resumen de Objetos Oracle — Tabla Completa

| # | Tipo | Nombre | Estado | Módulo |
|---|------|--------|--------|--------|
| 1 | **Tabla** | `ingredients` | 🆕 NUEVA | Inventario |
| 2 | **Tabla** | `recipe_items` | 🆕 NUEVA | Inventario |
| 3 | **Tabla** | `inventory_alerts` | 🆕 NUEVA | Inventario |
| 4 | **Tabla** | `ingredient_movements` | 🆕 NUEVA | Inventario |
| 5 | **Tabla** | `restaurant_subscription` | 🆕 NUEVA | Multi-restaurante |
| 6 | **Función** | `FN_MARGEN_GANANCIA` | 🆕 NUEVA | Rentabilidad |
| 7 | **Función** | `FN_COSTO_REAL_PLATO` | 🆕 NUEVA | Inventario |
| 8 | **Función** | `FN_VERIFICAR_STOCK_INGREDIENTES` | 🆕 NUEVA | Inventario |
| 9 | **Procedimiento** | `PRC_DESCONTAR_INGREDIENTES` | 🆕 NUEVA | Inventario |
| 10 | **Paquete** | `PKG_OWNER` (completo) | 🆕 NUEVO | Multi-restaurante |
| 11 | **Vista** | `VW_OWNER_DASHBOARD` | 🆕 NUEVA | Multi-restaurante |
| 12 | **Vista Mat.** | `MVW_OWNER_MONTHLY_SUMMARY` | 🆕 NUEVA | Multi-restaurante |
| 13 | **Trigger** | `TRG_VALIDATE_MARGIN` | 🆕 NUEVO | Rentabilidad |
| 14 | **Trigger** | `TRG_ALERT_LOW_INGREDIENT_STOCK` | 🆕 NUEVO | Inventario |
| 15 | **Trigger** | `TRG_VALIDATE_PAYMENT_DETAIL` | 🆕 NUEVO | Pagos |
| 16 | **Trigger** | `TRG_AUDIT_PRICE_CHANGE` | 🆕 NUEVO | Auditoría |
| 17 | **Job** | `JOB_SYNC_PRODUCT_COSTS` | 🆕 NUEVO | Automatización |
| 18 | **Job** | `JOB_CLEANUP_INV_ALERTS` | 🆕 NUEVO | Automatización |
| 19 | **PKG_VENTAS** | + `PRC_REPORTE_RENTABILIDAD` | ✏️ MODIFICADO | Rentabilidad |
| 20 | **PKG_CAJA** | + `PRC_ANALISIS_PAGOS` | ✏️ MODIFICADO | Pagos |
| 21 | **PKG_INVENTARIO** | + `PRC_RESTOCK_INGREDIENTE` + `FN_ESTADO_INVENTARIO` | ✏️ MODIFICADO | Inventario |
| 22 | **products** | + `cost_price` | ✏️ ALTER TABLE | Rentabilidad |
| 23 | **sale_payments** | + 10 columnas de transacción | ✏️ ALTER TABLE | Pagos |
| 24 | **sale_details** | + `cost_price_snapshot`, `margin_pct_snapshot` | ✏️ ALTER TABLE | Rentabilidad |

**Total: 18 nuevos objetos Oracle, 3 tablas nuevas, 3 paquetes modificados, 3 tablas con ALTER.**

---

## Diagrama ERD — Cambios al Modelo de Datos

```
USERS (owner)
  │
  ├──▶ RESTAURANTS ◀─── RESTAURANT_SUBSCRIPTION (plan SaaS)
  │         │
  │    ┌────┴────────────────────────────────────────┐
  │    ▼                                             ▼
  │  PRODUCTS                                      SALES
  │  ├── price                                     ├── sale_details
  │  ├── cost_price ◀── (sync JOB nocturno)        │   ├── cost_price_snapshot ◀ KEY
  │  └── [recipe via RECIPE_ITEMS]                 │   └── margin_pct_snapshot
  │         │                                      └── sale_payments (enriquecido)
  │         ▼                                              ├── auth_code
  │   RECIPE_ITEMS                                         ├── card_last4
  │         │                                              ├── card_brand
  │         ▼                                              ├── bank_name
  │   INGREDIENTS                                          ├── transaction_ref
  │   ├── stock_qty (en KG/L/U)                            ├── cash_received
  │   ├── min_stock_qty                                    └── cash_change
  │   └── cost_per_unit
  │         │
  │    ┌────┴─────────────────────┐
  │    ▼                          ▼
  │ INVENTORY_ALERTS      INGREDIENT_MOVEMENTS
  │ (automáticas)         (trazabilidad completa)
  │
  └──▶ VW_OWNER_DASHBOARD (vista consolidada)
       MVW_OWNER_MONTHLY_SUMMARY (vista materializada mensual)
```

---

## Orden de Ejecución (crítico — no cambiar el orden)

```
FASE 1 — DDL: Nuevas tablas (sin depende de código nuevo)
  ├─ CREATE TABLE ingredients
  ├─ CREATE TABLE recipe_items
  ├─ CREATE TABLE inventory_alerts
  ├─ CREATE TABLE ingredient_movements
  └─ CREATE TABLE restaurant_subscription

FASE 2 — DDL: ALTER de tablas existentes
  ├─ ALTER TABLE products ADD cost_price
  ├─ ALTER TABLE sale_payments ADD (10 columnas)
  └─ ALTER TABLE sale_details ADD (cost_price_snapshot, margin_pct_snapshot)

FASE 3 — Funciones Oracle (no dependen de triggers)
  ├─ FN_COSTO_REAL_PLATO
  ├─ FN_VERIFICAR_STOCK_INGREDIENTES
  └─ FN_MARGEN_GANANCIA (depende de FN_COSTO_REAL_PLATO)

FASE 4 — Procedimientos
  ├─ PRC_DESCONTAR_INGREDIENTES
  └─ PRC_RESTOCK_INGREDIENTE (en PKG_INVENTARIO)

FASE 5 — Triggers
  ├─ TRG_VALIDATE_MARGIN
  ├─ TRG_ALERT_LOW_INGREDIENT_STOCK
  ├─ TRG_VALIDATE_PAYMENT_DETAIL
  └─ TRG_AUDIT_PRICE_CHANGE

FASE 6 — Paquetes y vistas
  ├─ PKG_OWNER (nuevo)
  ├─ VW_OWNER_DASHBOARD
  ├─ MVW_OWNER_MONTHLY_SUMMARY
  ├─ Añadir PRC_REPORTE_RENTABILIDAD a PKG_VENTAS
  └─ Añadir PRC_ANALISIS_PAGOS a PKG_CAJA

FASE 7 — Jobs Oracle Scheduler
  ├─ JOB_SYNC_PRODUCT_COSTS
  └─ JOB_CLEANUP_INV_ALERTS

FASE 8 — Python / SQLAlchemy
  ├─ product_model.py → + cost_price
  ├─ sale_model.py → + columnas SalePayment y SaleDetail
  ├─ ingredient_model.py (nuevo)
  ├─ product_schema.py → + cost_price, margin_pct en response
  └─ sale_schema.py → + SalePaymentCreate con campos opcionales de tarjeta

FASE 9 — Datos demo para exposoftware
  └─ Script SQL con ingredientes y recetas de ejemplo (5 platos con receta completa)
```

---

## Plan de Verificación

### Oracle SQL — qué probar
```sql
-- Verificar que no hay errores de compilación en todos los objetos
SELECT object_name, object_type, status
FROM user_objects
WHERE status = 'INVALID';
-- Resultado esperado: 0 filas

-- Probar FN_COSTO_REAL_PLATO (requiere datos de demo)
SELECT FN_COSTO_REAL_PLATO(1) AS costo_plato_1 FROM DUAL;

-- Probar FN_MARGEN_GANANCIA
SELECT FN_MARGEN_GANANCIA(1) AS margen_pct FROM DUAL;

-- Probar TRG_VALIDATE_MARGIN (debe fallar con error -20010)
UPDATE products SET price = 5.00, cost_price = 8.00 WHERE id = 1;
-- Esperado: ORA-20010: Margen negativo...

-- Probar la vista del dueño
SELECT * FROM VW_OWNER_DASHBOARD;

-- Probar PKG_OWNER
DECLARE v_cursor SYS_REFCURSOR;
BEGIN PKG_OWNER.PRC_DASHBOARD_DUENO(1, v_cursor); END;
/
```

### Python/FastAPI
```bash
# Verificar que los modelos compilan
python -c "from app.models.product_model import Product; print('OK')"

# Verificar migration de Alembic no rompe nada
alembic check

# Test del endpoint de producto (debe incluir cost_price en response)
curl GET /products?restaurant_id=1
```
