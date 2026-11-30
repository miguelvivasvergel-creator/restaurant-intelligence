"""
app/main.py

Aplicación FastAPI con arquitectura de seguridad completa:
- CORS hardening (origins estrictos, headers/methods limitados)
- Security headers (CSP, HSTS, X-Frame-Options, etc.)
- Anti-abuse rate limiting global por IP
- Request validation (payload size, content-type, path traversal)
- Structured secure logging (sin PII, sin tokens)
- WebSocket con autenticación JWT + aislamiento multi-tenant
- Exception handlers seguros (sin information disclosure)
"""
import os
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.db.session import engine
from app.models import (
    user_model,
    restaurant_model,
    product_model,
    sale_model,
    customer_model,
    expense_model,
    staff_model,
    refresh_token_model,
    revoked_token_model,
    audit_model,
)

# Routers
from app.routers import (
    auth, restaurants, products, sales, ai, reports, customers, expenses, staff,
    ingredients, owner, whatsapp, delivery_services, subscriptions, audit
)

# Core: seguridad y excepciones
from app.core.exceptions import (
    NotAuthorizedException,
    ProductNotFoundException,
    InsufficientStockException,
    TokenExpiredException,
    InvalidTokenException,
    ReplayAttackException,
    TenantMismatchException,
    RateLimitExceededException,
)

# Middlewares de seguridad
from app.core.security_middleware import (
    SecurityHeadersMiddleware,
    AntiAbuseMiddleware,
    RequestValidationMiddleware,
    StructuredLoggingMiddleware,
)

# WebSocket Manager con autenticación JWT
from app.core.websocket_manager import manager

# Logging seguro y estructurado
from app.core.secure_logger import configure_secure_logging, audit_log

# ──────────────────────────────────────────────────────────────────────────────
# CARGAR VARIABLES DE ENTORNO
# ──────────────────────────────────────────────────────────────────────────────
load_dotenv(override=True)

# ──────────────────────────────────────────────────────────────────────────────
# CONFIGURAR LOGGING SEGURO (ANTES DE CUALQUIER OTRA COSA)
# ──────────────────────────────────────────────────────────────────────────────
ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
LOG_TO_FILE = os.getenv("LOG_TO_FILE", "false").lower() == "true"

configure_secure_logging(
    log_level=LOG_LEVEL,
    log_to_file=LOG_TO_FILE,
    log_dir="logs",
    app_name="rivelis",
)

logger = logging.getLogger("app.main")

# ──────────────────────────────────────────────────────────────────────────────
# MONITOREO DE ERRORES (OPCIONAL) — Sentry
# Se activa SOLO si SENTRY_DSN está definido y el paquete está instalado.
# Sin configurar, no hace absolutamente nada (cero impacto).
# ──────────────────────────────────────────────────────────────────────────────
_SENTRY_DSN = os.getenv("SENTRY_DSN", "").strip()
if _SENTRY_DSN:
    try:
        import sentry_sdk
        sentry_sdk.init(
            dsn=_SENTRY_DSN,
            environment=ENVIRONMENT,
            # Muestreo de trazas conservador para no inflar costo/volumen
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.1")),
            send_default_pii=False,  # No enviar PII (coherente con secure_logger)
        )
        logger.info("MONITORING: Sentry inicializado.")
    except Exception as e:
        logger.warning(f"MONITORING: SENTRY_DSN definido pero no se pudo iniciar Sentry: {e}")

# ──────────────────────────────────────────────────────────────────────────────
# CORS HARDENING — origins estrictos, headers y métodos limitados
# ──────────────────────────────────────────────────────────────────────────────
_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://localhost:3000"
)
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

# Headers permitidos explícitamente (sin wildcard *)
ALLOWED_HEADERS = [
    "Content-Type",
    "Authorization",
    "X-Device-ID",
    "X-Requested-With",
    "Accept",
    "Accept-Language",
    "Cache-Control",
]

# Métodos permitidos explícitamente (sin wildcard *)
ALLOWED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]

# ──────────────────────────────────────────────────────────────────────────────
# LIFESPAN (reemplaza el deprecado @app.on_event)
# ──────────────────────────────────────────────────────────────────────────────
from contextlib import asynccontextmanager
import asyncio


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── STARTUP ───────────────────────────────────────────────────────────────
    from app.services.cleanup_service import TokenCleanupService

    # El esquema lo gestiona Alembic (`alembic upgrade head` en entrypoint.sh,
    # antes de levantar los workers). Aquí solo se espera a que la BD responda,
    # útil cuando Neon está "dormida" y tarda unos segundos en despertar.
    max_retries = 10
    retry_delay = 5
    for attempt in range(max_retries):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Database connection verified.")
            break
        except Exception:
            if attempt < max_retries - 1:
                logger.warning(
                    f"Database connection failed. Retrying in {retry_delay}s... "
                    f"({attempt + 1}/{max_retries})"
                )
                await asyncio.sleep(retry_delay)
            else:
                logger.error("Failed to connect to the database after maximum retries.")

    # Demonio de limpieza de tokens revocados cada 24 horas
    asyncio.create_task(
        TokenCleanupService.start_periodic_cleanup_loop(interval_hours=24)
    )
    logger.info("DAEMON - CLEANUP: Demonio de limpieza automática iniciado.")

    # Listener de Redis Pub/Sub para fan-out de WebSocket entre workers.
    # Cada worker se suscribe al canal compartido y reparte a sus conexiones.
    await manager.start_pubsub_listener()
    logger.info(
        f"STARTUP: Aplicación iniciada | env={ENVIRONMENT} | "
        f"cors_origins={len(ALLOWED_ORIGINS)} origins configurados"
    )

    yield
    # ── SHUTDOWN ──────────────────────────────────────────────────────────────
    await manager.stop_pubsub_listener()
    logger.info("SHUTDOWN: Aplicación finalizando.")


# ──────────────────────────────────────────────────────────────────────────────
# INSTANCIA FASTAPI
# ──────────────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Rivelis Restaurant API",
    version="2.0.0",
    description="API de gestión para restaurantes con seguridad production-ready.",
    # Desactivar Swagger/Redoc en producción para evitar information disclosure
    docs_url="/docs" if ENVIRONMENT != "production" else None,
    redoc_url="/redoc" if ENVIRONMENT != "production" else None,
    openapi_url="/openapi.json" if ENVIRONMENT != "production" else None,
    lifespan=lifespan,
)

# Montar archivos estáticos para comprobantes de pago de WhatsApp
os.makedirs("app/static/uploads/proofs", exist_ok=True)
app.mount("/static", StaticFiles(directory="app/static"), name="static")

# ──────────────────────────────────────────────────────────────────────────────
# MIDDLEWARES — ORDEN CRÍTICO
# En Starlette, add_middleware() envuelve la app existente:
#   - El ÚLTIMO registrado es el más EXTERNO (procesa requests primero).
#   - El PRIMERO registrado es el más INTERNO (más cerca de la app).
# Por eso CORS se registra AL FINAL para ser el wrapper más externo
# y poder agregar headers CORS a TODAS las respuestas (incluidas las de error).
# ──────────────────────────────────────────────────────────────────────────────

# 1. Security headers HTTP (interno — aplica headers a todas las respuestas)
app.add_middleware(SecurityHeadersMiddleware)

# 2. Validación de requests (tamaño, content-type, path traversal)
app.add_middleware(RequestValidationMiddleware)

# 3. Anti-abuso y rate limiting global por IP
app.add_middleware(AntiAbuseMiddleware)

# 4. Logging estructurado y seguro (mide tiempo completo del request)
app.add_middleware(StructuredLoggingMiddleware)

# 5. CORS — DEBE ser el ÚLTIMO registrado para ser el más EXTERNO.
#    Así maneja preflight OPTIONS y agrega headers CORS a TODAS las respuestas,
#    incluyendo errores 4xx/5xx de los middlewares internos.
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,        # Lista explícita, NO wildcard
    allow_credentials=True,
    allow_methods=ALLOWED_METHODS,        # Lista explícita, NO ["*"]
    allow_headers=ALLOWED_HEADERS,        # Lista explícita, NO ["*"]
    expose_headers=[                       # Headers que el cliente puede leer
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Window",
        "Retry-After",
    ],
    max_age=600,                          # Cachear preflight 10 minutos
)

# ──────────────────────────────────────────────────────────────────────────────
# EXCEPTION HANDLERS SEGUROS (sin information disclosure)
# ──────────────────────────────────────────────────────────────────────────────

@app.exception_handler(NotAuthorizedException)
def not_authorized_handler(request, exc):
    return JSONResponse(status_code=403, content={"error": "Acceso no autorizado."})


@app.exception_handler(ProductNotFoundException)
def product_not_found_handler(request, exc):
    return JSONResponse(status_code=404, content={"error": "Recurso no encontrado."})


@app.exception_handler(InsufficientStockException)
def insufficient_stock_handler(request, exc):
    return JSONResponse(status_code=400, content={"error": "Stock insuficiente."})


@app.exception_handler(TokenExpiredException)
def token_expired_handler(request, exc):
    # Solo exponer el tipo de error, no detalles internos
    return JSONResponse(status_code=401, content={"error": "Sesión expirada. Inicie sesión nuevamente."})


@app.exception_handler(InvalidTokenException)
def invalid_token_handler(request, exc):
    return JSONResponse(status_code=401, content={"error": "Credenciales inválidas."})


@app.exception_handler(ReplayAttackException)
def replay_attack_handler(request, exc):
    # Loguear como crítico pero NO revelar detalles al cliente
    logger.critical("SECURITY_EVENT: Replay attack detectado y bloqueado.")
    audit_log.log_replay_attack(
        session_id=getattr(exc, 'detail', 'unknown'),
        ip="[from_request]"
    )
    return JSONResponse(
        status_code=400,
        content={"error": "Solicitud inválida. La sesión ha sido invalidada por seguridad."}
    )


@app.exception_handler(TenantMismatchException)
def tenant_mismatch_handler(request, exc):
    logger.error("SECURITY_EVENT: Tenant mismatch detectado.")
    return JSONResponse(status_code=403, content={"error": "Acceso denegado."})


@app.exception_handler(RateLimitExceededException)
def rate_limit_exceeded_handler(request, exc):
    return JSONResponse(
        status_code=429,
        content={"error": "Demasiadas peticiones. Intente nuevamente más tarde."},
        headers={"Retry-After": "60"}
    )


@app.exception_handler(OperationalError)
async def db_operational_error_handler(request, exc):
    """
    Errores de concurrencia transitorios -> 409 para que el cliente reintente,
    en vez de un 500 genérico:
      - 55P03 lock_timeout: otra transacción tiene bloqueada la fila (stock,
        caja, venta) por más de 3 s.
      - 40P01 deadlock: Postgres abortó esta transacción para romper un ciclo
        de bloqueos. No debería pasar (orden global productos -> ingredientes),
        pero si pasa se registra para investigarlo.
    """
    pgcode = getattr(getattr(exc, "orig", None), "pgcode", None)
    if pgcode in ("55P03", "40P01"):
        kind = "LOCK_TIMEOUT" if pgcode == "55P03" else "DEADLOCK"
        logger.warning(f"{kind} en {request.method} {request.url.path}")
        return JSONResponse(
            status_code=409,
            content={"detail": "El sistema está procesando otra operación sobre estos datos. Intenta de nuevo en unos segundos."},
        )
    return await generic_exception_handler(request, exc)


# Handler genérico para excepciones no manejadas (evita stack traces al cliente)
@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    # Log interno completo para debugging
    logger.error(f"UNHANDLED_EXCEPTION: {type(exc).__name__}: {exc}", exc_info=True)
    # Al cliente, solo mensaje genérico
    response = JSONResponse(
        status_code=500,
        content={"error": "Error interno del servidor."}
    )
    # Safety net: agregar headers CORS explícitos para que el navegador
    # pueda leer la respuesta de error en vez de mostrar solo "CORS blocked"
    origin = request.headers.get("origin")
    if origin and origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
    return response


# ──────────────────────────────────────────────────────────────────────────────
# RUTA RAÍZ
# ──────────────────────────────────────────────────────────────────────────────
@app.get("/")
def root():
    return {"message": "Rivelis Restaurant API", "status": "operational"}


@app.get("/health")
def health_check():
    """Liveness: ¿el proceso responde? (barato, sin tocar dependencias)."""
    return {"status": "healthy"}


@app.get("/health/ready")
async def readiness_check():
    """
    Readiness: ¿la app puede atender tráfico real? Verifica la base de datos
    (dependencia DURA) y reporta el estado de Redis (informativo: el sistema
    degrada sin Redis pero sigue sirviendo). Úsalo en el balanceador/orquestador.

    Devuelve 200 si la BD responde; 503 si la BD falla.
    """
    import asyncio
    checks = {"database": "ok", "redis": "ok"}
    healthy = True

    def _db_ping():
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))

    try:
        await asyncio.to_thread(_db_ping)
    except Exception:
        checks["database"] = "error"
        healthy = False

    try:
        from app.core.rate_limiter import RedisRateLimiter
        client = await RedisRateLimiter().get_redis()
        if client is None:
            checks["redis"] = "unavailable"
        else:
            await client.ping()
    except Exception:
        checks["redis"] = "unavailable"

    status_code = 200 if healthy else 503
    return JSONResponse(
        status_code=status_code,
        content={"status": "ready" if healthy else "degraded", "checks": checks},
    )


# ──────────────────────────────────────────────────────────────────────────────
# INCLUIR ROUTERS
# ──────────────────────────────────────────────────────────────────────────────
app.include_router(auth.router, tags=["Auth"])
app.include_router(restaurants.router)
app.include_router(products.router)
app.include_router(sales.router)
app.include_router(ai.router)
app.include_router(reports.router)
app.include_router(customers.router)
app.include_router(expenses.router)
app.include_router(staff.router)
app.include_router(ingredients.router)
app.include_router(owner.router)
app.include_router(whatsapp.router)
app.include_router(delivery_services.router)
app.include_router(subscriptions.router)
app.include_router(audit.router)


# ──────────────────────────────────────────────────────────────────────────────
# WEBSOCKET CON AUTENTICACIÓN JWT COMPLETA
# ──────────────────────────────────────────────────────────────────────────────
@app.websocket("/ws/{restaurant_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    restaurant_id: int,
    token: str = Query(..., description="JWT access token para autenticación"),
):
    """
    WebSocket con autenticación JWT obligatoria.

    Requisitos:
    - El parámetro `token` debe ser un access token JWT válido.
    - El restaurant_id del JWT debe coincidir con el restaurant_id de la URL
      (excepto para roles admin que pueden monitorear sus restaurantes).
    - Autenticación realizada en el handshake antes de aceptar la conexión.
    - Aislamiento multi-tenant estricto: solo se reciben mensajes del propio restaurante.

    Ejemplo de conexión:
        ws://api.example.com/ws/1?token=eyJ...

    Cierre de códigos:
        1008 (Policy Violation) — Token inválido o tenant mismatch
        1001 (Going Away)       — Server shutdown o desconexión forzada
    """
    # El manager valida el JWT, verifica tenant y aplica rate limiting
    conn = await manager.connect(
        websocket=websocket,
        restaurant_id=restaurant_id,
        token=token,
    )

    if conn is None:
        # La conexión fue rechazada por el manager (ya cerró el websocket)
        return

    try:
        while True:
            # Escuchar mensajes del cliente (ping/pong o comandos)
            data = await websocket.receive_text()

            # Validar que el mensaje no es excesivamente grande
            if len(data) > 4096:
                logger.warning(
                    f"WS_MESSAGE_TOO_LARGE: {conn} | size={len(data)}"
                )
                await websocket.close(code=status.WS_1009_MESSAGE_TOO_BIG)
                break

            # Por ahora, solo aceptamos pings del cliente
            # El servidor siempre inicia los broadcasts desde los routers
            if data.strip() == "ping":
                await websocket.send_json({"type": "pong"})

    except WebSocketDisconnect:
        logger.info(f"WS_CLEAN_DISCONNECT: {conn}")
    except Exception as exc:
        logger.warning(f"WS_ERROR: {conn} | {type(exc).__name__}: {exc}")
    finally:
        await manager.disconnect(conn)
