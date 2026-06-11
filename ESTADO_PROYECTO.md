# Estado del Proyecto Rivelis

> Documento de contexto para retomar el trabajo en cualquier sesión.
> Última actualización: 2026-06-11 · Rama activa: `audit/seguridad-y-bugfixes`

## Qué es

SaaS multi-tenant de gestión de restaurantes (Colombia). FastAPI + SQLAlchemy 2.0 + **Oracle XE** + Redis en el backend; React 19 + Vite en el frontend. Dueños, gerentes, cajeros, meseros (PIN), cocina (KDS por WebSocket) y domiciliarios. Bot de pedidos por WhatsApp con Gemini. Visión: universal para todo restaurante, el mejor en pizzerías.

## Estado actual (todo implementado, verificado y pusheado)

### Núcleo operativo (estable)
- POS, caja (abrir/cerrar con PL/SQL + fallback), órdenes con máquina de estados, KDS en tiempo real, inventario por ingredientes/recetas (stock calculado, nunca almacenado), CRM de clientes, gastos, nómina básica de staff, portal de meseros y domiciliarios, multi-sede (`/owner/kpi`).

### Monetización (listo, falta pasarela en vivo)
- **Planes COP**: Esencial $99.000 / Pro $199.000 / Multi-sede $329.000 al mes. Cuentas existentes = plan `fundador` (todo incluido, oculto del catálogo) — nada se rompe.
- **Feature gating**: `core/plans.py` (puro) + `core/feature_gate.py` → 402 suscripción vencida (modo solo-lectura: bloquea POS y pedidos públicos), 403 feature fuera de plan.
- **Webhook Wompi** `POST /subscription/webhook/wompi`: checksum SHA-256 con `WOMPI_EVENTS_SECRET` (inerte sin configurar), referencia `rivelis-sub-{id}-{plan}`, valida monto vs precio, extiende vigencia +30 días. **Falta**: generar el link de checkout desde la página Suscripción (requiere cuenta de comercio Wompi).
- Páginas frontend: `/subscription` (planes + cambio manual por admin) y banner global de trial/suspensión.

### Auditoría anti-fraude
- Tabla `audit_logs` solo-inserción + `audit_service.log_event` (jamás rompe el flujo). Eventos: venta cancelada, caja abierta/cerrada, cambio de precio, producto eliminado, cambio de plan, pago de suscripción. Visor `/audit` (admin/gerente).

### Factura fiscal (documento equivalente POS)
- `core/fiscal.py`: impuesto INCLUIDO en el precio discriminado hacia atrás (`none`/`inc8`/`iva19`; default `none` porque el usuario aún no define su régimen). Consecutivo real por restaurante (`POS-00000001`) bajo FOR UPDATE.
- Tirilla térmica 80mm B/N (`utils/printFactura.js`): NIT, razón social, leyenda de régimen, propina sugerida "(voluntaria)", cambio, QR de seguimiento (`/menu/:id?pedido=`).
- Configuración en Ajustes → "Datos de Facturación". 8 columnas nuevas verificadas en Oracle.
- Comanda de cocina térmica (`utils/printComanda.js`) con botón en cada tarjeta del KDS.

### Menú público (rediseñado completo, "estilo Rappi/Uber Eats")
- Filas con foto a la derecha + botón `+` en color de marca (quick add); bottom sheet de detalle con cantidad; pizza builder intacto para configurables.
- **Responsive**: móvil = lista 1 col + barra flotante; tablet ≥768 = grid 2 col; PC ≥1024 = lienzo 1200px con **carrito integrado como columna sticky** (no flotante — el usuario rechazó el panel flotante) y modales centrados.
- **Fondo cálido** `#F6F4F0` (no blanco clínico) con tinte degradado del color de marca; chips activos, precios y hero teñidos con el color del restaurante.
- **Animaciones**: fly-to-cart (la foto vuela al carrito, WAAPI), rebote del contador, zoom hover de foto, Ken Burns en el hero, pulso del paso activo del tracker. Todo transform/opacity + prefers-reduced-motion.
- **Placeholders 3D estilo Rappi**: productos sin foto muestran Fluent Emoji 3D de Microsoft (MIT, CDN jsDelivr, 21 categorías mapeadas y verificadas; fallback a icono SVG).
- QR por mesa: `/menu/:id?mesa=N` pre-asigna mesa; generador imprimible en Ajustes.

### Calidad
- **Suite backend: 168 passed** (tests puros de precios, pizza, planes, billing, fiscal, RBAC, seguridad JWT/RTR, API security) + guarda de regresión Oracle (`test_oracle_patterns.py` prohíbe `with_for_update().first()` → ORA-02014, bug real que tumbaba pedidos de pizza).
- **Lint frontend: 0 errores** (eslint-plugin-react + jsx-uses-vars; reglas react-hooks v7 nuevas en warning). Build OK.
- **Cero emojis en la UI** (~30 reemplazados por SVG Lucide en `ui/Icons.jsx`; los del bot de WhatsApp se conservan adrede). MetricCard con tabular-nums y prop `delta` (sin alambrar a datos aún).

## Preferencias del usuario (respetar SIEMPRE)
1. **Sin emojis en la interfaz** — iconos SVG Lucide. (Excepción: chat de WhatsApp y placeholders 3D de comida pedidos explícitamente.)
2. **Sin iconos en los botones de acción de fila** (Despachar, Ver comprobante, etc.) — texto plano, estilo tranquilo (blanco/borde gris; el neón morado/azul del tema oscuro viejo se eliminó).
3. **Lenguaje simple** para usuarios no técnicos ("Código de tu restaurante", no "Identificador UUID").
4. **Color con disciplina**: paleta light premium actual; el color de marca de cada restaurante como protagonista en el menú público; dorado `--premium` solo en plan/VIP/recomendado.
5. Commits por fase con tests + build verificados antes de commitear; mensajes en español sin tildes; push a `origin/audit/seguridad-y-bugfixes`.

## Evaluación honesta (2026-06-11)
- **Producto: ~8/10** para su etapa — nivel Fudo/Loggro en varias áreas, diferenciado en pizzerías, seguridad superior al promedio local.
- **Negocio: 3/10 — no por malo, por no nacido**: cero clientes reales aún.
- **Riesgos principales**: (1) **Oracle XE** es caro/raro para un SaaS barato — migrar a PostgreSQL ANTES de tener datos de clientes; (2) nunca ha operado un día real con usuarios (validación end-to-end del pizza builder sigue pendiente); (3) factor bus = 1, restauración de backup nunca ensayada, deploy manual.
- **Conclusión**: dejar de añadir features. Siguiente hito = **un restaurante piloto real 30 días**.

## Pendientes priorizados
1. **Piloto real**: deploy estable, restauración de backup ensayada, datos semilla de onboarding, 30 días de operación con un restaurante.
2. **Decisión Oracle → PostgreSQL** (antes de tener datos de clientes).
3. Checkout de Wompi en la página Suscripción (cuando exista cuenta de comercio).
4. Menores: deltas/sparklines reales en Dashboard, zebra+sticky en tablas, skeletons, code-splitting (bundle 1.7MB), propinas en el POS, modo oscuro opcional.

## Gotchas técnicos conocidos
- Oracle no permite `FOR UPDATE` + `FETCH FIRST` (usar `.with_for_update().all()` y tomar la primera fila — hay test que lo vigila).
- React 19: no mezclar `padding` atajo con `paddingLeft/Right` condicionales en el mismo elemento.
- `restaurants.gallery_urls/logo_url` rechazan base64 (ORA-01461); imágenes como enlaces (ImgBB).
- El conftest registra todos los modelos (las relaciones por string fallan al instanciar modelos sueltos).
- `test_api_security.py` requiere `httpx` instalado.
- Migraciones manuales idempotentes en `app/db/migrations.py`, corren al arrancar.
