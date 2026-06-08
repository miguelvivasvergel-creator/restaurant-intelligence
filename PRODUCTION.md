# 🚀 Guía de Puesta en Producción — Rivelis

Documento honesto de "listo para producción". Marca cada casilla antes de manejar
plata real. Lo que **ya quedó hecho** está ✅; lo que **depende de ti** está ⬜.

---

## 0. Resumen del estado

Rivelis es un sistema completo y con buena base de seguridad. Está **listo para un
restaurante (early adopter, con supervisión)** una vez completes la sección 1.
Para venderlo como SaaS a muchos clientes, completa además las secciones 5–6.

---

## 1. Antes de ir en vivo (BLOQUEANTE)

### 1.1 Legal / Fiscal 🇨🇴
- ⬜ **Facturación electrónica DIAN.** En Colombia muchos restaurantes están
  **obligados**. El sistema genera un `invoice_number` interno, **no** factura
  electrónica con DIAN. Consulta con tu contador y, si aplica, integra un
  proveedor tecnológico autorizado. **Esto es legal, no opcional.**

### 1.2 Secretos y entorno
- ⬜ Generar `SECRET_KEY` fuerte: `openssl rand -hex 32` (64+ caracteres).
- ⬜ Crear `.env.prod` SOLO en el servidor, `chmod 600`. Nunca commitearlo.
- ⬜ Verificar que NO hay `.env` real en git (ya está en `.gitignore`).
- ⬜ Definir `ENVIRONMENT=production` (desactiva `/docs`, `/redoc`).
- ⬜ `ALLOWED_ORIGINS` = dominio real del frontend (sin `*`).

### 1.3 Dependencias de infraestructura
- ⬜ **Oracle** accesible y con backups (ver §3). Dependencia DURA.
- ⬜ **Redis CORRIENDO.** ⚠️ Detectado: en el entorno actual Redis **no está
  activo**, así que el bot usa un fallback en memoria que **se fragmenta entre
  los 4 workers de producción** (conversaciones rotas). **Redis es obligatorio
  en producción.** Verifícalo con `GET /health/ready`.

### 1.4 Migraciones
- ✅ Se aplican **automáticamente al arrancar** (`run_manual_migrations`), de
  forma idempotente. Incluye las columnas nuevas (`users.active`,
  `restaurants.theme_config`). No requiere acción manual.

---

## 2. Despliegue

- ✅ `Dockerfile` multi-stage, usuario no-root (`fastapiuser`), slim.
- ✅ `docker-compose.prod.yml` endurecido: `read_only`, `no-new-privileges`,
  `cap_drop: ALL`, límites de CPU/memoria.
- ✅ **Volumen persistente** para comprobantes de WhatsApp (arreglado: con
  `read_only` las subidas fallaban; ahora hay `uploads_data`).
- ✅ **Healthcheck** en el contenedor (reinicia si deja de responder).
- ✅ Gunicorn con **reciclado de workers** (`--max-requests`) para evitar fugas
  de memoria.

```bash
cd Backend
docker compose -f docker-compose.prod.yml up -d --build
docker logs restaurant-api-prod        # revisar arranque sin errores
curl http://localhost:8000/health/ready # debe dar 200 con database: ok
```

### Endpoints de salud
| Endpoint | Uso |
|---|---|
| `GET /health` | Liveness (¿el proceso vive?) — barato |
| `GET /health/ready` | Readiness (¿BD lista?) — úsalo en el balanceador/k8s. 503 si la BD falla |

---

## 3. Backups (INNEGOCIABLE)

- ✅ Script de respaldo lógico portable: `Backend/scripts/backup_oracle.py`
  (no necesita RMAN/expdp; funciona en Oracle Cloud Free Tier). Probado: respalda
  todas las tablas de negocio a un `.json.gz` con rotación.

```bash
cd Backend && python scripts/backup_oracle.py     # crea backups/rivelis_backup_*.json.gz
```

- ⬜ **Programarlo a diario.**
  - Linux (cron, 3am): `0 3 * * * cd /ruta/Backend && /opt/venv/bin/python scripts/backup_oracle.py >> backups/backup.log 2>&1`
  - Windows: Task Scheduler → tarea diaria que ejecute el script.
- ⬜ **Copiar los backups fuera del servidor** (otro disco / nube privada).
- ⬜ Proteger los archivos (contienen hashes y tokens cifrados): `chmod 600` (el
  script ya lo intenta) y almacenamiento privado.
- ⬜ **Probar una restauración** al menos una vez (un backup que no se restaura no
  es un backup).

---

## 4. Monitoreo de errores (recomendado)

- ✅ Integración **opcional con Sentry** ya cableada (inerte si no se configura).
- ⬜ Crear proyecto en Sentry y definir `SENTRY_DSN` en `.env.prod`. Opcional:
  `SENTRY_TRACES_SAMPLE_RATE` (def. 0.1).
- ⬜ Configurar alerta si `/health/ready` devuelve 503 (BD caída) o si Redis cae.

---

## 5. Calidad y datos (antes de escalar)

- ⬜ **Dinero como `Float`.** Se aplicó **redondeo defensivo** en todos los
  cálculos (mitiga errores de centavos). La corrección de fondo es migrar
  `Sale.subtotal/total/delivery_fee` y `SaleDetail.unit_price/line_total` a
  `Numeric(12,2)` (los pagos ya son `Numeric`). Es una migración de esquema que
  conviene hacer con revisión y respaldo previo.
- ✅ **Tests automatizados** de la lógica más crítica (precios de pizza, roles
  RBAC, normalización de pagos): `cd Backend && python -m pytest app/tests/test_pizza_pricing.py app/tests/test_rbac_roles.py -v`
- ⬜ Ampliar tests a los flujos de caja/ventas (requiere una BD de prueba).
- ⬜ **QA manual en dispositivos reales** (teléfono y tablet) de POS, KDS, menú
  público y panel. La responsividad se validó por análisis + build, no en
  hardware real.

---

## 6. Rendimiento (medido)

- El servidor escala bien (~170 req/s por worker en endpoints livianos) y **hace
  cola sin caerse** bajo presión (0 errores en la prueba de carga).
- El **bot de WhatsApp** soporta ~60 conversaciones "pensando" en paralelo por
  worker tras la mejora de liberar la conexión de BD durante las llamadas a la IA.
- Pool de BD subido a 30 conexiones/worker. Ajusta según los límites de tu Oracle.
- ⬜ Si esperas picos masivos (cientos de pedidos en segundos), considera batchear
  el cálculo de stock de Oracle también en las vistas de detalle.

---

## 7. Lo que NO puedo automatizar por ti

- Integración DIAN (requiere proveedor autorizado + certificados).
- Cuenta de Sentry / monitoreo externo (requiere tus credenciales).
- Pruebas en dispositivos físicos reales.
- Política de backups fuera del servidor (depende de tu infraestructura).

---

## 8. Runbook rápido (operación diaria)

| Necesito… | Comando |
|---|---|
| Ver si está vivo | `curl https://api.tu-dominio/health/ready` |
| Ver logs | `docker logs -f restaurant-api-prod` |
| Reiniciar | `docker compose -f docker-compose.prod.yml restart api` |
| Respaldar ya | `python scripts/backup_oracle.py` |
| Correr tests | `python -m pytest app/tests/test_pizza_pricing.py app/tests/test_rbac_roles.py -v` |
