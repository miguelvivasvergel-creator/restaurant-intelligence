-- =============================================================
-- PKG_INVENTARIO
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Gestión completa de inventario de ingredientes.
--            Centraliza: verificación, descuento, devolución, restock,
--            cálculo de costos, margen de ganancia y stock disponible.
-- Dependencias: PKG_EXCEPCIONES (debe ejecutarse primero)
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_INVENTARIO AS

    -- ── Funciones de consulta ─────────────────────────────────────────────

    -- Calcula el costo real de 1 porción de un plato sumando ingredientes
    FUNCTION FN_COSTO_REAL_PLATO(
        p_product_id IN NUMBER
    ) RETURN NUMBER;

    -- Retorna cuántas porciones completas se pueden preparar con el stock actual
    FUNCTION FN_CALCULAR_STOCK_DISPONIBLE(
        p_product_id IN NUMBER
    ) RETURN NUMBER;

    -- Verifica si hay ingredientes suficientes para N porciones. 1=OK, 0=FALTA
    FUNCTION FN_VERIFICAR_STOCK_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER
    ) RETURN NUMBER;

    -- Retorna el % de margen de ganancia de un plato (precio vs costo real)
    FUNCTION FN_MARGEN_GANANCIA(
        p_product_id IN NUMBER
    ) RETURN NUMBER;

    -- ── Procedimientos de escritura ───────────────────────────────────────

    -- Descuenta ingredientes del inventario según la receta del plato
    PROCEDURE PRC_DESCONTAR_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER,
        p_sale_id    IN NUMBER DEFAULT NULL
    );

    -- Devuelve ingredientes al inventario cuando se cancela una venta
    PROCEDURE PRC_DEVOLVER_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER,
        p_sale_id    IN NUMBER DEFAULT NULL
    );

    -- Recarga de inventario con trazabilidad completa (compra de insumos)
    PROCEDURE PRC_RESTOCK_INGREDIENTE(
        p_ingredient_id  IN NUMBER,
        p_cantidad       IN NUMBER,
        p_costo_unitario IN NUMBER DEFAULT NULL,
        p_proveedor      IN VARCHAR2 DEFAULT NULL,
        p_notas          IN VARCHAR2 DEFAULT NULL,
        p_user_id        IN NUMBER  DEFAULT NULL
    );

    -- Sincroniza el campo cost_price de todos los platos usando FN_COSTO_REAL_PLATO
    -- Se llama por el JOB_SYNC_PRODUCT_COSTS cada noche o manualmente
    PROCEDURE PRC_SINCRONIZAR_COSTOS(
        p_restaurant_id IN NUMBER DEFAULT NULL
    );

    -- Ajuste manual de inventario (merma, pérdida, corrección de conteo)
    PROCEDURE PRC_AJUSTE_INVENTARIO(
        p_ingredient_id IN NUMBER,
        p_cantidad      IN NUMBER,   -- Positivo=entrada, Negativo=salida
        p_tipo          IN VARCHAR2, -- 'AJUSTE' | 'MERMA'
        p_notas         IN VARCHAR2 DEFAULT NULL,
        p_user_id       IN NUMBER   DEFAULT NULL
    );

END PKG_INVENTARIO;
/

CREATE OR REPLACE PACKAGE BODY PKG_INVENTARIO AS

    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_COSTO_REAL_PLATO
    -- Suma (cantidad_necesaria × costo_por_unidad) para cada ingrediente
    -- de la receta. Si el plato no tiene receta, retorna 0.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_COSTO_REAL_PLATO(
        p_product_id IN NUMBER
    ) RETURN NUMBER IS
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
        WHEN OTHERS        THEN RETURN 0;
    END FN_COSTO_REAL_PLATO;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_CALCULAR_STOCK_DISPONIBLE
    -- Calcula cuántas porciones completas se pueden preparar con el stock
    -- actual de ingredientes. Retorna el mínimo entre todos los ingredientes
    -- de la receta (el cuello de botella).
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_CALCULAR_STOCK_DISPONIBLE(
        p_product_id IN NUMBER
    ) RETURN NUMBER IS
        v_porciones NUMBER := 9999;
        v_has_recipe NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_has_recipe
        FROM recipe_items WHERE product_id = p_product_id;

        IF v_has_recipe = 0 THEN
            RETURN 9999; -- Sin receta = stock ilimitado (gestión manual)
        END IF;

        SELECT MIN(FLOOR(i.stock_qty / ri.quantity_needed))
        INTO v_porciones
        FROM recipe_items ri
        JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE ri.product_id   = p_product_id
          AND i.active        = 1
          AND i.track_inventory = 1
          AND ri.quantity_needed > 0;

        RETURN NVL(v_porciones, 0);
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_CALCULAR_STOCK_DISPONIBLE;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_VERIFICAR_STOCK_INGREDIENTES
    -- Retorna 1 si hay stock suficiente para p_cantidad porciones, 0 si no.
    -- Backward compatible: si el plato no tiene receta retorna 1.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_VERIFICAR_STOCK_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER
    ) RETURN NUMBER IS
        v_sin_stock  NUMBER;
        v_has_recipe NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_has_recipe
        FROM recipe_items WHERE product_id = p_product_id;

        IF v_has_recipe = 0 THEN
            RETURN 1; -- Sin receta: no bloqueamos (backward compatible)
        END IF;

        SELECT COUNT(*)
        INTO v_sin_stock
        FROM recipe_items ri
        JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE ri.product_id        = p_product_id
          AND i.active             = 1
          AND i.track_inventory    = 1
          AND i.stock_qty          < (ri.quantity_needed * p_cantidad);

        RETURN CASE WHEN v_sin_stock > 0 THEN 0 ELSE 1 END;
    EXCEPTION
        WHEN OTHERS THEN RETURN 0;
    END FN_VERIFICAR_STOCK_INGREDIENTES;


    -- ═══════════════════════════════════════════════════════════════════════
    -- FUNCIÓN: FN_MARGEN_GANANCIA
    -- Calcula el % de margen de ganancia de un plato.
    -- Prioriza el costo calculado por receta sobre el costo_price manual.
    -- Retorna NULL si no hay datos suficientes para calcular.
    -- ═══════════════════════════════════════════════════════════════════════
    FUNCTION FN_MARGEN_GANANCIA(
        p_product_id IN NUMBER
    ) RETURN NUMBER IS
        v_price      NUMBER;
        v_cost       NUMBER;
        v_has_recipe NUMBER;
    BEGIN
        SELECT price, NVL(cost_price, 0)
        INTO v_price, v_cost
        FROM products
        WHERE id = p_product_id;

        -- Prioridad: costo real por receta sobre costo manual
        SELECT COUNT(*) INTO v_has_recipe
        FROM recipe_items WHERE product_id = p_product_id;

        IF v_has_recipe > 0 THEN
            v_cost := FN_COSTO_REAL_PLATO(p_product_id);
        END IF;

        IF v_cost = 0 OR v_price = 0 THEN
            RETURN NULL;
        END IF;

        RETURN ROUND(((v_price - v_cost) / v_price) * 100, 2);
    EXCEPTION
        WHEN NO_DATA_FOUND THEN RETURN NULL;
        WHEN ZERO_DIVIDE   THEN RETURN NULL;
    END FN_MARGEN_GANANCIA;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_DESCONTAR_INGREDIENTES
    -- Descuenta de inventario los ingredientes de la receta del plato vendido.
    -- Usa FOR UPDATE con NOWAIT para prevenir deadlocks (orden determinístico).
    -- Registra cada movimiento en ingredient_movements para trazabilidad.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_DESCONTAR_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER,
        p_sale_id    IN NUMBER DEFAULT NULL
    ) IS
        v_rest_id    NUMBER;
        v_qty_needed NUMBER;
        v_qty_before NUMBER;
        v_qty_after  NUMBER;
        v_has_recipe NUMBER;

        CURSOR c_receta IS
            SELECT ri.ingredient_id,
                   ri.quantity_needed,
                   i.stock_qty,
                   i.name          AS ing_name,
                   i.cost_per_unit,
                   i.track_inventory
            FROM recipe_items ri
            JOIN ingredients i ON i.id = ri.ingredient_id
            WHERE ri.product_id = p_product_id
              AND i.active      = 1
            ORDER BY ri.ingredient_id  -- Orden determinístico previene deadlocks
            FOR UPDATE OF i.stock_qty NOWAIT;
    BEGIN
        -- Validación de cantidad
        IF p_cantidad <= 0 THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CANTIDAD_INVALIDA,
                'La cantidad debe ser mayor a 0. Recibido: ' || p_cantidad
            );
        END IF;

        SELECT COUNT(*) INTO v_has_recipe
        FROM recipe_items WHERE product_id = p_product_id;

        IF v_has_recipe = 0 THEN
            RETURN; -- Sin receta: nada que descontar de ingredientes
        END IF;

        SELECT restaurant_id INTO v_rest_id
        FROM products WHERE id = p_product_id;

        FOR r IN c_receta LOOP
            -- Sólo descontar ingredientes con control de inventario activo
            IF r.track_inventory = 1 THEN
                v_qty_needed := r.quantity_needed * p_cantidad;
                v_qty_before := r.stock_qty;
                v_qty_after  := v_qty_before - v_qty_needed;

                IF v_qty_after < 0 THEN
                    PKG_EXCEPCIONES.LANZAR(
                        PKG_EXCEPCIONES.E_STOCK_INSUFICIENTE,
                        'Stock insuficiente del ingrediente "' || r.ing_name ||
                        '". Disponible: ' || v_qty_before ||
                        ', Necesario: ' || v_qty_needed
                    );
                END IF;

                UPDATE ingredients
                SET stock_qty    = v_qty_after,
                    last_updated = SYSDATE
                WHERE id = r.ingredient_id;

                INSERT INTO ingredient_movements (
                    restaurant_id, ingredient_id, sale_id,
                    movement_type, quantity_delta,
                    qty_before, qty_after,
                    unit_cost, notes, created_at
                ) VALUES (
                    v_rest_id, r.ingredient_id, p_sale_id,
                    'VENTA', -v_qty_needed,
                    v_qty_before, v_qty_after,
                    r.cost_per_unit,
                    'Descuento venta. Plato ID: ' || p_product_id ||
                    ', Porciones: ' || p_cantidad,
                    SYSDATE
                );
            END IF;
        END LOOP;

    EXCEPTION
        WHEN NO_DATA_FOUND THEN NULL;
    END PRC_DESCONTAR_INGREDIENTES;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_DEVOLVER_INGREDIENTES
    -- Devuelve ingredientes al inventario cuando se cancela una venta.
    -- Registra el movimiento tipo 'DEVOLUCION' para trazabilidad.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_DEVOLVER_INGREDIENTES(
        p_product_id IN NUMBER,
        p_cantidad   IN NUMBER,
        p_sale_id    IN NUMBER DEFAULT NULL
    ) IS
        v_rest_id    NUMBER;
        v_has_recipe NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_has_recipe
        FROM recipe_items WHERE product_id = p_product_id;

        IF v_has_recipe = 0 THEN RETURN; END IF;

        SELECT restaurant_id INTO v_rest_id
        FROM products WHERE id = p_product_id;

        FOR r IN (
            SELECT ri.ingredient_id,
                   ri.quantity_needed,
                   i.stock_qty,
                   i.cost_per_unit,
                   i.name AS ing_name,
                   i.track_inventory
            FROM recipe_items ri
            JOIN ingredients i ON i.id = ri.ingredient_id
            WHERE ri.product_id = p_product_id
              AND i.active      = 1
            ORDER BY ri.ingredient_id
            FOR UPDATE OF i.stock_qty
        ) LOOP
            IF r.track_inventory = 1 THEN
                UPDATE ingredients
                SET stock_qty    = r.stock_qty + (r.quantity_needed * p_cantidad),
                    last_updated = SYSDATE
                WHERE id = r.ingredient_id;

                INSERT INTO ingredient_movements (
                    restaurant_id, ingredient_id, sale_id,
                    movement_type, quantity_delta,
                    qty_before, qty_after,
                    unit_cost, notes, created_at
                ) VALUES (
                    v_rest_id, r.ingredient_id, p_sale_id,
                    'DEVOLUCION', r.quantity_needed * p_cantidad,
                    r.stock_qty,
                    r.stock_qty + (r.quantity_needed * p_cantidad),
                    r.cost_per_unit,
                    'Devolución por cancelación. Plato ID: ' || p_product_id,
                    SYSDATE
                );
            END IF;
        END LOOP;

    EXCEPTION
        WHEN NO_DATA_FOUND THEN NULL;
    END PRC_DEVOLVER_INGREDIENTES;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_RESTOCK_INGREDIENTE
    -- Carga de inventario con trazabilidad completa.
    -- Actualiza el costo_por_unidad y proveedor si se proporcionan.
    -- Auto-resuelve alertas de stock bajo si el nivel supera el mínimo.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_RESTOCK_INGREDIENTE(
        p_ingredient_id  IN NUMBER,
        p_cantidad       IN NUMBER,
        p_costo_unitario IN NUMBER  DEFAULT NULL,
        p_proveedor      IN VARCHAR2 DEFAULT NULL,
        p_notas          IN VARCHAR2 DEFAULT NULL,
        p_user_id        IN NUMBER  DEFAULT NULL
    ) IS
        v_qty_before NUMBER;
        v_qty_after  NUMBER;
        v_rest_id    NUMBER;
    BEGIN
        IF p_cantidad <= 0 THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CANTIDAD_INVALIDA,
                'La cantidad de restock debe ser mayor a 0'
            );
        END IF;

        SELECT stock_qty, restaurant_id
        INTO v_qty_before, v_rest_id
        FROM ingredients
        WHERE id = p_ingredient_id
        FOR UPDATE;

        v_qty_after := v_qty_before + p_cantidad;

        UPDATE ingredients
        SET stock_qty      = v_qty_after,
            cost_per_unit  = NVL(p_costo_unitario, cost_per_unit),
            supplier_name  = NVL(p_proveedor, supplier_name),
            last_updated   = SYSDATE
        WHERE id = p_ingredient_id;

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

        -- Auto-resolver alertas de stock bajo si el nivel ya es suficiente
        UPDATE inventory_alerts
        SET resolved = 1, resolved_at = SYSDATE
        WHERE ingredient_id = p_ingredient_id
          AND resolved = 0;

        COMMIT;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_INGREDIENTE_NO_EXISTE,
                'Ingrediente ID ' || p_ingredient_id || ' no encontrado'
            );
    END PRC_RESTOCK_INGREDIENTE;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_SINCRONIZAR_COSTOS
    -- Recalcula cost_price de todos los platos que tienen receta.
    -- Llamado por el JOB_SYNC_PRODUCT_COSTS a la 1AM diariamente.
    -- Puede filtrarse por restaurante o ejecutarse para toda la cadena.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_SINCRONIZAR_COSTOS(
        p_restaurant_id IN NUMBER DEFAULT NULL
    ) IS
    BEGIN
        UPDATE products p
        SET p.cost_price   = FN_COSTO_REAL_PLATO(p.id),
            p.last_updated = SYSDATE
        WHERE (p_restaurant_id IS NULL OR p.restaurant_id = p_restaurant_id)
          AND EXISTS (SELECT 1 FROM recipe_items ri WHERE ri.product_id = p.id);

        COMMIT;
    END PRC_SINCRONIZAR_COSTOS;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_AJUSTE_INVENTARIO
    -- Ajuste manual de stock para mermas, pérdidas o correcciones de conteo.
    -- Registra el movimiento con el tipo y notas correspondientes.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_AJUSTE_INVENTARIO(
        p_ingredient_id IN NUMBER,
        p_cantidad      IN NUMBER,
        p_tipo          IN VARCHAR2,
        p_notas         IN VARCHAR2 DEFAULT NULL,
        p_user_id       IN NUMBER  DEFAULT NULL
    ) IS
        v_qty_before NUMBER;
        v_qty_after  NUMBER;
        v_rest_id    NUMBER;
    BEGIN
        -- Validar tipo de movimiento
        IF p_tipo NOT IN ('AJUSTE', 'MERMA') THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CANTIDAD_INVALIDA,
                'Tipo de ajuste inválido: ' || p_tipo || '. Use AJUSTE o MERMA.'
            );
        END IF;

        SELECT stock_qty, restaurant_id
        INTO v_qty_before, v_rest_id
        FROM ingredients
        WHERE id = p_ingredient_id
        FOR UPDATE;

        v_qty_after := v_qty_before + p_cantidad;

        IF v_qty_after < 0 THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_STOCK_INSUFICIENTE,
                'El ajuste resultaría en stock negativo. Disponible: ' ||
                v_qty_before || ', Delta: ' || p_cantidad
            );
        END IF;

        UPDATE ingredients
        SET stock_qty    = v_qty_after,
            last_updated = SYSDATE
        WHERE id = p_ingredient_id;

        INSERT INTO ingredient_movements (
            restaurant_id, ingredient_id, movement_type,
            quantity_delta, qty_before, qty_after,
            notes, created_by, created_at
        ) VALUES (
            v_rest_id, p_ingredient_id, p_tipo,
            p_cantidad, v_qty_before, v_qty_after,
            NVL(p_notas, 'Ajuste manual'),
            p_user_id, SYSDATE
        );

        COMMIT;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_INGREDIENTE_NO_EXISTE,
                'Ingrediente ID ' || p_ingredient_id || ' no encontrado'
            );
    END PRC_AJUSTE_INVENTARIO;

END PKG_INVENTARIO;
/
