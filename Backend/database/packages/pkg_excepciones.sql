-- =============================================================
-- PKG_EXCEPCIONES
-- Proyecto: Rivelis Restaurant POS
-- Propósito: Centraliza TODOS los códigos de error de la aplicación.
--            En vez de usar números mágicos (-20010) dispersos en el código,
--            cada módulo llama a este package para lanzar errores consistentes.
-- Ejecutar: ANTES que todos los demás packages (dependencia base).
-- =============================================================

CREATE OR REPLACE PACKAGE PKG_EXCEPCIONES AS

    -- ── Errores de Productos / Margen ─────────────────────────────────────
    E_MARGEN_NEGATIVO      CONSTANT NUMBER := -20010;
    E_PRODUCTO_NO_EXISTE   CONSTANT NUMBER := -20011;
    E_PRODUCTO_INACTIVO    CONSTANT NUMBER := -20012;

    -- ── Errores de Inventario / Stock ─────────────────────────────────────
    E_STOCK_INSUFICIENTE   CONSTANT NUMBER := -20020;
    E_INGREDIENTE_NO_EXISTE CONSTANT NUMBER := -20021;
    E_SIN_RECETA           CONSTANT NUMBER := -20022;
    E_CANTIDAD_INVALIDA    CONSTANT NUMBER := -20023;

    -- ── Errores de Pagos / Caja ───────────────────────────────────────────
    E_EFECTIVO_INSUFICIENTE CONSTANT NUMBER := -20030;
    E_CARD_LAST4_INVALIDO   CONSTANT NUMBER := -20031;
    E_CAJA_YA_ABIERTA       CONSTANT NUMBER := -20032;
    E_CAJA_NO_ENCONTRADA    CONSTANT NUMBER := -20033;
    E_VENTAS_PENDIENTES     CONSTANT NUMBER := -20034;

    -- ── Errores de Seguridad / Auth ────────────────────────────────────────
    E_NO_AUTORIZADO        CONSTANT NUMBER := -20040;
    E_TENANT_MISMATCH      CONSTANT NUMBER := -20041;

    -- ── Procedimientos de conveniencia ────────────────────────────────────
    -- Lanza un error con mensaje descriptivo y código del catálogo
    PROCEDURE LANZAR(p_codigo IN NUMBER, p_mensaje IN VARCHAR2);

    -- Registra el error en la tabla de auditoría antes de relanzarlo
    PROCEDURE LANZAR_Y_AUDITAR(
        p_codigo      IN NUMBER,
        p_mensaje     IN VARCHAR2,
        p_contexto    IN VARCHAR2 DEFAULT NULL
    );

END PKG_EXCEPCIONES;
/

CREATE OR REPLACE PACKAGE BODY PKG_EXCEPCIONES AS

    PROCEDURE LANZAR(p_codigo IN NUMBER, p_mensaje IN VARCHAR2) IS
    BEGIN
        RAISE_APPLICATION_ERROR(p_codigo, p_mensaje);
    END LANZAR;

    PROCEDURE LANZAR_Y_AUDITAR(
        p_codigo   IN NUMBER,
        p_mensaje  IN VARCHAR2,
        p_contexto IN VARCHAR2 DEFAULT NULL
    ) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
    BEGIN
        -- Intentar registrar en tabla de errores si existe
        BEGIN
            INSERT INTO audit_errors (
                error_code, error_message, context_info, created_at
            ) VALUES (
                p_codigo,
                SUBSTR(p_mensaje, 1, 500),
                SUBSTR(p_contexto, 1, 200),
                SYSDATE
            );
            COMMIT;
        EXCEPTION
            WHEN OTHERS THEN NULL; -- Si la tabla no existe, no falla
        END;

        RAISE_APPLICATION_ERROR(p_codigo, p_mensaje);
    END LANZAR_Y_AUDITAR;

END PKG_EXCEPCIONES;
/
