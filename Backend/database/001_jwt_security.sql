-- =============================================================
-- MIGRACIÓN 001: JWT SECURITY TABLES
-- Base de datos: Oracle XE / Oracle 19c+
-- Ejecutar como: rivelis_user o DBA
-- =============================================================

-- ---------------------------------------------------------------
-- TABLA: refresh_tokens
-- Almacena refresh tokens activos con soporte para rotación y
-- detección de replay attacks (token reuse detection).
-- ---------------------------------------------------------------
CREATE TABLE refresh_tokens (
    id           NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    jti          VARCHAR2(100) NOT NULL,          -- UUID del refresh token
    user_id      NUMBER(10)    NULL,              -- FK a users (si aplica)
    staff_id     NUMBER(10)    NULL,              -- FK a staff (si aplica)
    restaurant_id NUMBER(10)   NOT NULL,          -- Tenant isolation
    token_hash   VARCHAR2(255) NOT NULL,          -- SHA-256 del token (no guardar en claro)
    is_revoked   NUMBER(1)     DEFAULT 0 NOT NULL CHECK (is_revoked IN (0, 1)),
    reuse_detected NUMBER(1)   DEFAULT 0 NOT NULL CHECK (reuse_detected IN (0, 1)),
    issued_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at   TIMESTAMP     NOT NULL,
    revoked_at   TIMESTAMP     NULL,
    user_agent   VARCHAR2(500) NULL,              -- Para auditoría de dispositivos
    ip_address   VARCHAR2(45)  NULL               -- IPv4/IPv6
);

-- Índices para búsqueda eficiente en Oracle
CREATE UNIQUE INDEX uix_rt_jti ON refresh_tokens (jti);
CREATE INDEX idx_rt_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_rt_staff_id ON refresh_tokens (staff_id);
CREATE INDEX idx_rt_expires ON refresh_tokens (expires_at);
CREATE INDEX idx_rt_revoked ON refresh_tokens (is_revoked);

-- ---------------------------------------------------------------
-- TABLA: token_blacklist
-- Almacena JTIs de access tokens revocados antes de expirar.
-- Se usa para logout real e invalidación por admin.
-- Oracle limpiará entradas expiradas vía scheduled job.
-- ---------------------------------------------------------------
CREATE TABLE token_blacklist (
    id           NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    jti          VARCHAR2(100) NOT NULL,          -- UUID del access token
    user_id      NUMBER(10)    NULL,
    staff_id     NUMBER(10)    NULL,
    reason       VARCHAR2(100) DEFAULT 'logout' NOT NULL,
    revoked_at   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at   TIMESTAMP     NOT NULL           -- Para limpiar entradas vencidas
);

CREATE UNIQUE INDEX uix_bl_jti ON token_blacklist (jti);
CREATE INDEX idx_bl_expires ON token_blacklist (expires_at);

-- ---------------------------------------------------------------
-- JOB DE LIMPIEZA AUTOMÁTICA (Oracle DBMS_SCHEDULER)
-- Elimina tokens expirados cada hora para mantener las tablas limpias.
-- ---------------------------------------------------------------
BEGIN
    DBMS_SCHEDULER.CREATE_JOB(
        job_name        => 'JOB_CLEAN_EXPIRED_TOKENS',
        job_type        => 'PLSQL_BLOCK',
        job_action      => '
            BEGIN
                DELETE FROM token_blacklist  WHERE expires_at < CURRENT_TIMESTAMP;
                DELETE FROM refresh_tokens   WHERE expires_at < CURRENT_TIMESTAMP AND is_revoked = 1;
                COMMIT;
            END;
        ',
        start_date      => SYSTIMESTAMP,
        repeat_interval => 'FREQ=HOURLY;INTERVAL=1',
        enabled         => TRUE,
        comments        => 'Limpieza de tokens JWT expirados'
    );
END;
/

-- ---------------------------------------------------------------
-- GRANTS mínimos para rivelis_user
-- ---------------------------------------------------------------
-- (Ejecutar como DBA si rivelis_user no es el dueño del schema)
-- GRANT SELECT, INSERT, UPDATE ON token_blacklist TO rivelis_user;
-- GRANT SELECT, INSERT, UPDATE ON refresh_tokens TO rivelis_user;

COMMIT;
