# Checklist de Migración a PostgreSQL

[x] Fase 1: Resguardo (base del proyecto)
[x] Commit del código actual en audit/seguridad-y-bugfixes.
[x] Crear y cambiar a la rama feature/despliegue-postgres.

[x] Fase 0: Correcciones pendientes
[x] Confirmar orden de bloqueo de Productos vs Ingredientes en el código.
[x] Agregar restricción única condicional (Index con postgresql_where) en cash_sessions (status = 'open').
[x] Manejar error de Postgres (IntegrityError) en open_cash_session_service con mensaje claro.
[x] Crear app/tests/test_concurrency.py con pruebas para ventas simultáneas (inventario) y apertura de caja duplicada.

[x] Fase 2: Migración de la lógica de negocio
[x] Eliminar PRC_DESCONTAR_INGREDIENTES e implementar bloqueo consolidado en sale_service.py. (Completado: 2026-08-08)
    - Sin rastros de oracledb / PRC_DESCONTAR / PKG_INVENTARIO en sale_service.py (confirmado con grep).
    - Bloqueo de Product con .with_for_update() sigue activo en create_sale (línea ~460), ordenado por product_id ASC (sorted_items). Luego _descontar_stock_ingredientes bloquea Ingredient por ID ASC. Orden global: Producto → Ingrediente, ambos ascendentes. ✓
    - BUG CORREGIDO (2026-08-09): extras_assignments sin slice_assignments dejaba is_pizza=False, sumando receta base + extras. Ahora is_pizza=True si hay extras_assignments, aunque slice_assignments esté vacío.
    - TEST 3 AGREGADO (2026-08-09): test_pizza_extras_only_no_base_recipe_double_count — valida en BD real que extras-sin-slices descuenta solo el extra. PASA en verde.
    - Suite completa: 3 passed, 44 warnings in 25.10s ✓
[x] Eliminar FN_CALCULAR_STOCK_DISPONIBLE e implementar en products.py. (Completado: 2026-08-09)
    - Aparecía en 2 archivos: products.py (línea 39, bloque try/except Oracle) y whatsapp_service.py (línea 281, query SQL inline con FROM DUAL + active=1).
    - Confirmación: NO aparecía en product_service.py (verificado con búsqueda de texto).
    - Ambos archivos fueron limpiados de llamadas a Oracle.
    - En whatsapp_service.py, se implementó el cálculo en Python puro sobre get_active_menu y se corrigieron los modelos faltantes (RecipeItem, Ingredient) para evitar NameError.
    - 4 pruebas unitarias en test_stock_disponible.py (mock DB) y 1 prueba unitaria en test_whatsapp_service.py (para get_active_menu con mock DB).
    - Suite completa: 8 passed (5 unitarios + 3 concurrencia), 40 warnings in 39.40s. ✓
[x] Eliminar FN_COSTO_REAL_PLATO e implementar en product_service.py. (Completado: 2026-08-09)
    - Se creó la función compartida `calcular_costo_real_plato` en `product_service.py` para evitar duplicación.
    - Se eliminaron todas las llamadas a la función Oracle en `product_service.py`, `sale_service.py` (evitando duplicar lógica en el snapshot del costo de venta), e `ingredients.py`.
    - La lógica suma `quantity_needed * cost_per_unit` y maneja costos nulos (None) o cero sin romperse.
    - 2 pruebas unitarias nuevas en test_costo_real.py (receta simple y receta con ingrediente sin costo definido).
    - Suite completa: 10 passed, 40 warnings. ✓
[x] Eliminar PRC_ABRIR_CAJA y dejar solo la lógica de SQLAlchemy. (Completado: 2026-11-27)
[x] Eliminar PRC_CERRAR_CAJA, PRC_DEVOLVER_INGREDIENTES, PRC_RESTOCK_INGREDIENTE y VW_INVENTARIO_ESTADO. (2026-11-27)
    - Nuevo app/services/inventory_service.py: restock, alertas de stock (ex TRG_ALERT_LOW_INGREDIENT_STOCK),
      sincronización de costo de platos (ex TRG_SYNC_PRODUCT_COST), semáforo de inventario.
    - Cancelar una venta revierte los movimientos VENTA registrados (libro de movimientos), no recalcula recetas.
    - Cierre de caja: FOR UPDATE + arqueo (esperado/declarado/diferencia) en auditoría.
    - BUG CORREGIDO: confirmar un pedido por transferencia (y add-product) llamaban a
      _descontar_stock_ingredientes con la firma vieja -> TypeError (500).
    - BUG CORREGIDO: cancelar pizza solo-extras devolvía la receta base (inflaba inventario).
    - BUG CORREGIDO: try/except de Oracle tragaban errores; en Postgres eso aborta la transacción.
[x] Configurar SET LOCAL lock_timeout = '3000ms' (create_sale, cambio de estado, add-product, cierre de caja).
    - Error 55P03 -> HTTP 409 en main.py.
[x] Ejecutar pruebas de concurrencia: 3/3 en Postgres desechable (Docker). Resultado suite: 185 passed.

[x] Fase 3: Adaptación técnica del resto del backend (2026-11-27)
[x] Cambiar oracledb por psycopg2-binary en requirements.txt/Dockerfile (libaio1 eliminado).
[x] Limpiar session.py de configuraciones de Oracle.
[x] Quitar validación de Oracle en config.py. load_dotenv(override=False): el entorno real gana sobre .env.
[x] Eliminar DUAL (health check), NVL/TRUNC/TO_CHAR/PKG_OWNER: owner.py reescrito en SQL Postgres.
    - Además: tenant check en /owner/profitability y /payment-analysis, sin str(e) al cliente,
      top-platos/rentabilidad ya no cuentan ventas canceladas, % de pagos corregido (ROLLUP).
[x] Revisar FETCH FIRST: válido en Postgres; test_oracle_patterns.py eliminado.
[x] Historial Alembic nuevo. Corregido ciclo FK restaurants<->users en 9844bb98f6e1 (antes no aplicaba en BD vacía).
    - Nueva migración b7d3e1f0a2c4: columnas DATE -> TIMESTAMP (inventario perdía la hora). Aplicada en Neon.
    - alembic check: sin diferencias modelo/BD. downgrade base + upgrade head probado.
    - app/db/migrations.py (DDL Oracle al arrancar) y create_all eliminados; entrypoint.sh corre alembic upgrade head.
[x] Actualizar .env y hardcodes en tests. Tests que escriben en BD solo corren con TEST_DATABASE_URL.
[x] Aislamiento de tenant en todos los endpoints de /ingredients (antes cualquier cajero podía leer/editar otro restaurante).
[x] docker-compose.yml de desarrollo: Postgres + Redis locales (nunca escribe en Neon).

[x] Fase 3.5: Correcciones de la revisión (2026-11-27) — .claude/reviews/local-migracion-postgres-review.md
[x] A1 requirements.txt separado; A5 test_cash.py eliminado.
[x] A2 Sabores/adicionales de pizza validados contra el restaurante; FOR UPDATE de ingredientes filtra por restaurante.
[x] A3 Opciones de pizza se interpretan en función pura (_plan_pizza); si son inválidas, receta base UNA vez.
[x] A4 Orden global de bloqueo productos -> ingredientes también en restock/edición de costo (bloquear_productos_que_usan). 40P01 -> 409.
[x] A6 Servicios async de ventas: BD en run_in_threadpool; el event loop solo hace broadcast/WhatsApp.
[x] A7 Neon en b7d3e1f0a2c4 (head) antes de la nueva migración: sin revisiones huérfanas.
[x] M1 Migración 892802aaf304: 23 índices en llaves foráneas (up/down/check probados).
[x] M2 Dueño, ventas, gastos y auditoría usan hora de Colombia (normalize_range / day_bounds_utc); reporte diario agrupa por fecha local.
[x] M3/M4 Despacho: credenciales WhatsApp por restaurante, lock_timeout, caja con FOR UPDATE, no despacha transferencias sin confirmar.
[x] M5 Top platos con ROW_NUMBER. M6 Pool 5+5 configurable + keepalives; Alembic usa DATABASE_URL_DIRECT.
[x] M9/M10 Descuento en lote (sin N+1) y Decimal cuantizado una vez. M11 auditoría con SAVEPOINT. M12 compose en 127.0.0.1.
[x] Fuga: mensaje de tipo de token genérico al cliente. .env.example y .env.production.example pasados a Postgres/Neon.
[x] Pruebas: 197 passed con Postgres desechable (test_inventory_hardening.py, test_business_time.py nuevos).

[ ] Fase 4: Pruebas locales
[x] Conectar a Neon (sslmode=require, conexión agrupada).
[x] Correr todas las pruebas locales (pytest): 185 passed con BD desechable; 175 passed + 10 skipped sin ella.
[ ] Ejecutar seed_menu.py.
[x] Confirmar tablas en base de datos (alembic check limpio contra Neon).

[ ] Fase 5: Despliegue a producción
[ ] Desplegar Base de Datos en Neon (el entrypoint aplica 892802aaf304 al arrancar; definir DATABASE_URL=-pooler y DATABASE_URL_DIRECT).
[ ] Desplegar Backend en Render (variables secretas, CORS).
[ ] Desplegar Frontend en Vercel.
[ ] Validar protecciones de seguridad en prod.
