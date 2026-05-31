-- =============================================================
-- PKG_AUDITORIA
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Centraliza el registro de eventos de auditoría del sistema.
--            Registra acciones críticas: cambios de precios, cancelaciones,
--            accesos a datos sensibles, errores de seguridad.
--            Diseñado con AUTONOMOUS_TRANSACTION para no interferir
--            con las transacciones de negocio principales.
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_AUDITORIA AS

    -- Tipos de eventos auditables
    C_CANCELACION    CONSTANT VARCHAR2(30) := 'CANCELACION_VENTA';
    C_CAMBIO_PRECIO  CONSTANT VARCHAR2(30) := 'CAMBIO_PRECIO';
    C_AJUSTE_STOCK   CONSTANT VARCHAR2(30) := 'AJUSTE_STOCK';
    C_ACCESO_NEGADO  CONSTANT VARCHAR2(30) := 'ACCESO_NEGADO';
    C_CIERRE_CAJA    CONSTANT VARCHAR2(30) := 'CIERRE_CAJA';
    C_ERROR_SISTEMA  CONSTANT VARCHAR2(30) := 'ERROR_SISTEMA';

    -- Registra un evento de auditoría genérico
    PROCEDURE PRC_REGISTRAR(
        p_event_type    IN VARCHAR2,
        p_table_name    IN VARCHAR2 DEFAULT NULL,
        p_record_id     IN NUMBER   DEFAULT NULL,
        p_old_value     IN VARCHAR2 DEFAULT NULL,
        p_new_value     IN VARCHAR2 DEFAULT NULL,
        p_user_id       IN NUMBER   DEFAULT NULL,
        p_restaurant_id IN NUMBER   DEFAULT NULL,
        p_descripcion   IN VARCHAR2 DEFAULT NULL
    );

    -- Registra específicamente la cancelación de una venta
    PROCEDURE PRC_AUDITAR_CANCELACION(
        p_sale_id       IN NUMBER,
        p_user_id       IN NUMBER,
        p_restaurant_id IN NUMBER,
        p_motivo        IN VARCHAR2 DEFAULT NULL
    );

    -- Registra un cambio de precio en un producto
    PROCEDURE PRC_AUDITAR_CAMBIO_PRECIO(
        p_product_id    IN NUMBER,
        p_precio_antes  IN NUMBER,
        p_precio_nuevo  IN NUMBER,
        p_user_id       IN NUMBER DEFAULT NULL
    );

    -- Limpia registros de auditoría anteriores a N días
    PROCEDURE PRC_LIMPIAR_AUDITORIA(
        p_dias_antiguedad IN NUMBER DEFAULT 365
    );

END PKG_AUDITORIA;
/

CREATE OR REPLACE PACKAGE BODY PKG_AUDITORIA AS

    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_REGISTRAR
    -- Inserta un evento en la tabla de auditoría de forma autónoma.
    -- AUTONOMOUS_TRANSACTION garantiza que el registro persiste incluso si
    -- la transacción principal hace ROLLBACK.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_REGISTRAR(
        p_event_type    IN VARCHAR2,
        p_table_name    IN VARCHAR2 DEFAULT NULL,
        p_record_id     IN NUMBER   DEFAULT NULL,
        p_old_value     IN VARCHAR2 DEFAULT NULL,
        p_new_value     IN VARCHAR2 DEFAULT NULL,
        p_user_id       IN NUMBER   DEFAULT NULL,
        p_restaurant_id IN NUMBER   DEFAULT NULL,
        p_descripcion   IN VARCHAR2 DEFAULT NULL
    ) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
    BEGIN
        INSERT INTO audit_log (
            event_type,
            table_name,
            record_id,
            old_value,
            new_value,
            user_id,
            restaurant_id,
            descripcion,
            created_at
        ) VALUES (
            SUBSTR(p_event_type, 1, 50),
            SUBSTR(p_table_name, 1, 50),
            p_record_id,
            SUBSTR(p_old_value, 1, 500),
            SUBSTR(p_new_value, 1, 500),
            p_user_id,
            p_restaurant_id,
            SUBSTR(p_descripcion, 1, 500),
            SYSDATE
        );
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN
            -- Si la tabla no existe o hay error, no fallar silenciosamente
            ROLLBACK;
    END PRC_REGISTRAR;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_AUDITAR_CANCELACION
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_AUDITAR_CANCELACION(
        p_sale_id       IN NUMBER,
        p_user_id       IN NUMBER,
        p_restaurant_id IN NUMBER,
        p_motivo        IN VARCHAR2 DEFAULT NULL
    ) IS
        v_invoice VARCHAR2(50);
        v_total   NUMBER;
    BEGIN
        BEGIN
            SELECT invoice_number, total
            INTO v_invoice, v_total
            FROM sales WHERE id = p_sale_id;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                v_invoice := 'DESCONOCIDA';
                v_total   := 0;
        END;

        PRC_REGISTRAR(
            p_event_type    => C_CANCELACION,
            p_table_name    => 'SALES',
            p_record_id     => p_sale_id,
            p_old_value     => 'ACTIVA',
            p_new_value     => 'CANCELADA',
            p_user_id       => p_user_id,
            p_restaurant_id => p_restaurant_id,
            p_descripcion   => 'Cancelación de venta ' || v_invoice ||
                               ' | Total: ' || v_total ||
                               NVL(' | Motivo: ' || p_motivo, '')
        );
    END PRC_AUDITAR_CANCELACION;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_AUDITAR_CAMBIO_PRECIO
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_AUDITAR_CAMBIO_PRECIO(
        p_product_id    IN NUMBER,
        p_precio_antes  IN NUMBER,
        p_precio_nuevo  IN NUMBER,
        p_user_id       IN NUMBER DEFAULT NULL
    ) IS
        v_product_name  VARCHAR2(150);
        v_rest_id       NUMBER;
    BEGIN
        BEGIN
            SELECT name, restaurant_id
            INTO v_product_name, v_rest_id
            FROM products WHERE id = p_product_id;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                v_product_name := 'DESCONOCIDO';
                v_rest_id      := NULL;
        END;

        PRC_REGISTRAR(
            p_event_type    => C_CAMBIO_PRECIO,
            p_table_name    => 'PRODUCTS',
            p_record_id     => p_product_id,
            p_old_value     => TO_CHAR(p_precio_antes),
            p_new_value     => TO_CHAR(p_precio_nuevo),
            p_user_id       => p_user_id,
            p_restaurant_id => v_rest_id,
            p_descripcion   => 'Cambio de precio en "' || v_product_name || '"'
        );
    END PRC_AUDITAR_CAMBIO_PRECIO;


    -- ═══════════════════════════════════════════════════════════════════════
    -- PROCEDIMIENTO: PRC_LIMPIAR_AUDITORIA
    -- Elimina registros de auditoría más antiguos que N días.
    -- Por defecto conserva 1 año de historial.
    -- ═══════════════════════════════════════════════════════════════════════
    PROCEDURE PRC_LIMPIAR_AUDITORIA(
        p_dias_antiguedad IN NUMBER DEFAULT 365
    ) IS
        v_deleted NUMBER;
    BEGIN
        DELETE FROM audit_log
        WHERE created_at < SYSDATE - p_dias_antiguedad;

        v_deleted := SQL%ROWCOUNT;
        COMMIT;

        -- Registrar la limpieza misma (meta-auditoría)
        PRC_REGISTRAR(
            p_event_type  => 'LIMPIEZA_AUDITORIA',
            p_descripcion => 'Se eliminaron ' || v_deleted ||
                             ' registros con más de ' || p_dias_antiguedad || ' días'
        );
    END PRC_LIMPIAR_AUDITORIA;

END PKG_AUDITORIA;
/
