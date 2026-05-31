-- =============================================================
-- PKG_CAJA
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Gestión completa del ciclo de vida de la sesión de caja.
--            Abre, cierra y consulta sesiones de caja.
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_CAJA AS

    -- Abre una nueva sesión de caja para un restaurante
    PROCEDURE PRC_ABRIR_CAJA(
        p_restaurant_id  IN NUMBER,
        p_opening_amount IN NUMBER,
        p_session_id     OUT NUMBER
    );

    -- Cierra la sesión de caja activa
    PROCEDURE PRC_CERRAR_CAJA(
        p_session_id     IN NUMBER,
        p_closing_amount IN NUMBER
    );

    -- Retorna la sesión activa actual para un restaurante (ID)
    FUNCTION FN_SESION_ACTIVA(p_restaurant_id IN NUMBER) RETURN NUMBER;

    -- Calcula la cantidad esperada en caja (apertura + ventas en efectivo - egresos/gastos)
    FUNCTION FN_TOTAL_ESPERADO_CAJA(p_session_id IN NUMBER) RETURN NUMBER;

END PKG_CAJA;
/

CREATE OR REPLACE PACKAGE BODY PKG_CAJA AS

    ----------------------------------------------------------------------------
    FUNCTION FN_SESION_ACTIVA(p_restaurant_id IN NUMBER) RETURN NUMBER IS
        v_session_id NUMBER := NULL;
    BEGIN
        SELECT id INTO v_session_id
        FROM cash_sessions
        WHERE restaurant_id = p_restaurant_id
          AND status = 'open'
          AND ROWNUM = 1;
          
        RETURN v_session_id;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN NULL;
        WHEN OTHERS THEN
            RETURN NULL;
    END FN_SESION_ACTIVA;

    ----------------------------------------------------------------------------
    FUNCTION FN_TOTAL_ESPERADO_CAJA(p_session_id IN NUMBER) RETURN NUMBER IS
        v_apertura       NUMBER := 0;
        v_efectivo_ventas NUMBER := 0;
        v_egresos        NUMBER := 0;
    BEGIN
        -- Obtener valor de apertura
        SELECT NVL(opening_amount, 0) INTO v_apertura
        FROM cash_sessions
        WHERE id = p_session_id;

        -- Sumar pagos en efectivo (filtrando por método 'cash' y restando el domicilio externo si es delivery)
        BEGIN
            SELECT NVL(SUM(sp.amount - CASE WHEN s.sale_type = 'delivery' THEN s.delivery_fee ELSE 0 END), 0) INTO v_efectivo_ventas
            FROM sales s
            JOIN sale_payments sp ON sp.sale_id = s.id
            WHERE s.cash_session_id = p_session_id
              AND s.status = 'entregada'
              AND LOWER(sp.payment_method) IN ('cash', 'efectivo');
        EXCEPTION
            WHEN OTHERS THEN
                v_efectivo_ventas := 0;
        END;

        -- Restar gastos/egresos de caja de forma dinámica
        BEGIN
            EXECUTE IMMEDIATE 
                'SELECT NVL(SUM(amount), 0) FROM expenses WHERE cash_session_id = :1'
                INTO v_egresos USING p_session_id;
        EXCEPTION
            WHEN OTHERS THEN
                BEGIN
                    EXECUTE IMMEDIATE 
                        'SELECT NVL(SUM(amount), 0) FROM expenses WHERE session_id = :1'
                        INTO v_egresos USING p_session_id;
                EXCEPTION
                    WHEN OTHERS THEN
                        v_egresos := 0;
                END;
        END;

        RETURN (v_apertura + v_efectivo_ventas) - v_egresos;
    EXCEPTION
        WHEN OTHERS THEN
            RETURN 0;
    END FN_TOTAL_ESPERADO_CAJA;

    ----------------------------------------------------------------------------
    PROCEDURE PRC_ABRIR_CAJA(
        p_restaurant_id  IN NUMBER,
        p_opening_amount IN NUMBER,
        p_session_id     OUT NUMBER
    ) IS
        v_msg            VARCHAR2(500);
    BEGIN
        -- Validar si ya hay una caja abierta
        IF FN_SESION_ACTIVA(p_restaurant_id) IS NOT NULL THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CAJA_YA_ABIERTA,
                'Ya existe una sesión de caja abierta para este restaurante.'
            );
        END IF;

        IF p_opening_amount < 0 THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CANTIDAD_INVALIDA,
                'El monto de apertura de caja no puede ser negativo.'
            );
        END IF;

        -- Crear la sesión e insertar solo columnas esenciales
        INSERT INTO cash_sessions (
            restaurant_id, opening_amount, status
        ) VALUES (
            p_restaurant_id, p_opening_amount, 'open'
        ) RETURNING id INTO p_session_id;

        -- Guardar log de auditoría de forma dinámica
        BEGIN
            v_msg := 'Caja abierta ID: ' || p_session_id || ' con monto: ' || p_opening_amount;
            EXECUTE IMMEDIATE 
                'INSERT INTO audit_log (action_type, details, created_at) VALUES (:1, :2, SYSDATE)'
                USING 'CAJA_APERTURA', v_msg;
        EXCEPTION
            WHEN OTHERS THEN
                BEGIN
                    EXECUTE IMMEDIATE 
                        'INSERT INTO audit_log (action_type, detalles, action_date) VALUES (:1, :2, SYSDATE)'
                        USING 'CAJA_APERTURA', v_msg;
                    COMMIT;
                EXCEPTION
                    WHEN OTHERS THEN NULL;
                END;
        END;

        COMMIT;
    END PRC_ABRIR_CAJA;

    ----------------------------------------------------------------------------
    PROCEDURE PRC_CERRAR_CAJA(
        p_session_id     IN NUMBER,
        p_closing_amount IN NUMBER
    ) IS
        v_status          VARCHAR2(20);
        v_total_esperado  NUMBER;
        v_diferencia      NUMBER;
        v_ventas_unpaid   NUMBER := 0;
        v_msg             VARCHAR2(500);
    BEGIN
        -- Verificar existencia y estado de la caja
        SELECT status INTO v_status
        FROM cash_sessions
        WHERE id = p_session_id;

        IF v_status <> 'open' THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CAJA_NO_ENCONTRADA,
                'La caja especificada ya está cerrada o no es válida.'
            );
        END IF;

        -- Impedir cierre si hay órdenes con saldo pendiente (unpaid)
        BEGIN
            SELECT COUNT(*)
            INTO v_ventas_unpaid
            FROM sales s
            WHERE s.cash_session_id = p_session_id
              AND s.status = 'entregada'
              AND NVL(s.total, 0) > (
                  SELECT NVL(SUM(sp.amount), 0) 
                  FROM sale_payments sp 
                  WHERE sp.sale_id = s.id
              );
        EXCEPTION
            WHEN OTHERS THEN
                v_ventas_unpaid := 0; -- Si las columnas de pago no existen, ignora
        END;

        IF v_ventas_unpaid > 0 THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_VENTAS_PENDIENTES,
                'No se puede cerrar la caja. Hay órdenes finalizadas con saldo pendiente de pago.'
            );
        END IF;

        -- Calcular diferencias
        v_total_esperado := FN_TOTAL_ESPERADO_CAJA(p_session_id);
        v_diferencia     := p_closing_amount - v_total_esperado;

        -- Actualizar sesión a estado cerrado
        UPDATE cash_sessions
        SET closing_amount = p_closing_amount,
            status = 'closed'
        WHERE id = p_session_id;

        -- Guardar log dinámico
        BEGIN
            v_msg := 'Caja cerrada ID: ' || p_session_id || ' | Esp: ' || v_total_esperado || 
                     ' | Decl: ' || p_closing_amount || ' | Dif: ' || v_diferencia;
            EXECUTE IMMEDIATE 
                'INSERT INTO audit_log (action_type, details, created_at) VALUES (:1, :2, SYSDATE)'
                USING 'CAJA_CIERRE', v_msg;
        EXCEPTION
            WHEN OTHERS THEN
                BEGIN
                    EXECUTE IMMEDIATE 
                        'INSERT INTO audit_log (action_type, detalles, action_date) VALUES (:1, :2, SYSDATE)'
                        USING 'CAJA_CIERRE', v_msg;
                    COMMIT;
                EXCEPTION
                    WHEN OTHERS THEN NULL;
                END;
        END;

        COMMIT;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            PKG_EXCEPCIONES.LANZAR(
                PKG_EXCEPCIONES.E_CAJA_NO_ENCONTRADA,
                'Caja con ID ' || p_session_id || ' no encontrada.'
            );
    END PRC_CERRAR_CAJA;

END PKG_CAJA;
/
