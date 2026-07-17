import logging
from sqlalchemy import text

logger = logging.getLogger("app.db.migrations")

def run_manual_migrations(engine):
    """
    Ejecuta migraciones manuales (Añadir columnas si no existen).
    Esto es necesario porque SQLAlchemy create_all no añade columnas nuevas a tablas existentes.
    """
    migrations = [
        # Nuevas columnas de Customización (Restaurante)
        {
            "table": "RESTAURANTS",
            "column": "PRIMARY_COLOR",
            "sql": "ALTER TABLE restaurants ADD primary_color VARCHAR2(20)"
        },
        {
            "table": "RESTAURANTS",
            "column": "GALLERY_URLS",
            "sql": "ALTER TABLE restaurants ADD gallery_urls VARCHAR2(2000)"
        },
        # Asegurar columnas previas de Logo e Instrucciones
        {
            "table": "RESTAURANTS",
            "column": "LOGO_URL",
            "sql": "ALTER TABLE restaurants ADD logo_url VARCHAR2(500)"
        },
        {
            "table": "RESTAURANTS",
            "column": "TRANSFER_INSTRUCTIONS",
            "sql": "ALTER TABLE restaurants ADD transfer_instructions VARCHAR2(1000) NULL"
        },
        # Asegurar columnas previas de Productos
        {
            "table": "PRODUCTS",
            "column": "CATEGORY",
            "sql": "ALTER TABLE products ADD category VARCHAR2(100)"
        },
        {
            "table": "PRODUCTS",
            "column": "IMAGE_URL",
            "sql": "ALTER TABLE products ADD image_url VARCHAR2(500)"
        },
        # Asegurar columnas previas de Ventas
        {
            "table": "SALES",
            "column": "DELIVERY_SERVICE_ID",
            "sql": "ALTER TABLE sales ADD delivery_service_id NUMBER NULL"
        },
        # Añadido nuevo: Nómina
        {
            "table": "STAFF",
            "column": "SALARY",
            "sql": "ALTER TABLE staff ADD salary FLOAT DEFAULT 0"
        },
        {
            "table": "STAFF",
            "column": "SALARY_TYPE",
            "sql": "ALTER TABLE staff ADD salary_type VARCHAR2(20) DEFAULT 'diario'"
        },
        # Constructor de Pizzas / Productos con modificadores
        {
            "table": "PRODUCTS",
            "column": "MODIFIERS_CONFIG",
            "sql": "ALTER TABLE products ADD modifiers_config CLOB"
        },
        # Capturar las opciones elegidas por el cliente en cada item de venta
        {
            "table": "SALE_DETAILS",
            "column": "SELECTED_OPTIONS",
            "sql": "ALTER TABLE sale_details ADD selected_options VARCHAR2(1000)"
        },
        # M6: estado activo/inactivo de usuarios (dueño/gerente). Default activo
        # para no afectar a las cuentas existentes.
        {
            "table": "USERS",
            "column": "ACTIVE",
            "sql": "ALTER TABLE users ADD active NUMBER(1) DEFAULT 1 NOT NULL"
        },
        # Personalización visual (Apariencia): JSON con la configuración de tema.
        {
            "table": "RESTAURANTS",
            "column": "THEME_CONFIG",
            "sql": "ALTER TABLE restaurants ADD theme_config CLOB"
        },
        # Configuración del bot de WhatsApp por restaurante (app/core/bot_config.py):
        # JSON con domicilio (modo/tarifas/hora pico), tiempo de entrega, moneda y
        # saludo. Null = valores por defecto, así el bot existente no cambia.
        {
            "table": "RESTAURANTS",
            "column": "BOT_CONFIG",
            "sql": "ALTER TABLE restaurants ADD bot_config CLOB"
        },
        # Suscripción SaaS (app/core/plans.py). Defaults 'fundador'/'active'
        # para que los restaurantes existentes conserven acceso completo.
        {
            "table": "RESTAURANTS",
            "column": "PLAN",
            "sql": "ALTER TABLE restaurants ADD plan VARCHAR2(30) DEFAULT 'fundador'"
        },
        {
            "table": "RESTAURANTS",
            "column": "PLAN_STATUS",
            "sql": "ALTER TABLE restaurants ADD plan_status VARCHAR2(20) DEFAULT 'active'"
        },
        {
            "table": "RESTAURANTS",
            "column": "TRIAL_ENDS_AT",
            "sql": "ALTER TABLE restaurants ADD trial_ends_at DATE NULL"
        },
        {
            "table": "RESTAURANTS",
            "column": "PLAN_PERIOD_END",
            "sql": "ALTER TABLE restaurants ADD plan_period_end DATE NULL"
        },
        # Facturación (documento equivalente POS — app/core/fiscal.py).
        # Defaults inofensivos: sin configurar, la tirilla imprime solo el total.
        {
            "table": "RESTAURANTS",
            "column": "LEGAL_NAME",
            "sql": "ALTER TABLE restaurants ADD legal_name VARCHAR2(255) NULL"
        },
        {
            "table": "RESTAURANTS",
            "column": "NIT",
            "sql": "ALTER TABLE restaurants ADD nit VARCHAR2(50) NULL"
        },
        {
            "table": "RESTAURANTS",
            "column": "TAX_MODE",
            "sql": "ALTER TABLE restaurants ADD tax_mode VARCHAR2(10) DEFAULT 'none'"
        },
        {
            "table": "RESTAURANTS",
            "column": "TAX_REGIME_LABEL",
            "sql": "ALTER TABLE restaurants ADD tax_regime_label VARCHAR2(255) NULL"
        },
        {
            "table": "RESTAURANTS",
            "column": "TIP_SUGGESTION_PCT",
            "sql": "ALTER TABLE restaurants ADD tip_suggestion_pct NUMBER(3) DEFAULT 10"
        },
        {
            "table": "RESTAURANTS",
            "column": "INVOICE_PREFIX",
            "sql": "ALTER TABLE restaurants ADD invoice_prefix VARCHAR2(10) DEFAULT 'POS'"
        },
        {
            "table": "RESTAURANTS",
            "column": "NEXT_FISCAL_NUMBER",
            "sql": "ALTER TABLE restaurants ADD next_fiscal_number NUMBER DEFAULT 1"
        },
        # Número fiscal consecutivo asignado a cada venta (DIAN)
        {
            "table": "SALES",
            "column": "FISCAL_NUMBER",
            "sql": "ALTER TABLE sales ADD fiscal_number VARCHAR2(30) NULL"
        }
    ]

    with engine.connect() as conn:
        for m in migrations:
            try:
                result = conn.execute(text(
                    f"SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                    f"WHERE TABLE_NAME = '{m['table']}' AND COLUMN_NAME = '{m['column']}'"
                ))
                if result.scalar() == 0:
                    conn.execute(text(m['sql']))
                    conn.commit()
                    logger.info(f"Columna {m['column']} añadida exitosamente a {m['table']}")
            except Exception as e:
                logger.warning(f"No se pudo añadir columna {m['column']}: {e}")
