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
import time
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from sqlalchemy import text

from app.db.session import engine, Base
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
)

# Routers
from app.routers import (
    auth, restaurants, products, sales, ai, reports, customers, expenses, staff,
    ingredients, owner, whatsapp, delivery_services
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
# STARTUP EVENT
# ──────────────────────────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup_event():
    import asyncio
    from app.services.cleanup_service import TokenCleanupService

    # --- INICIO DE MIGRACIONES ---
    max_retries = 10
    retry_delay = 5
    for attempt in range(max_retries):
        try:
            with engine.connect() as conn:
                try:
                    result = conn.execute(text(
                        "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                        "WHERE TABLE_NAME = 'RESTAURANTS' AND COLUMN_NAME = 'LOGO_URL'"
                    ))
                    if result.scalar() == 0:
                        conn.execute(text("ALTER TABLE restaurants ADD logo_url VARCHAR2(500)"))
                        conn.commit()
                except Exception:
                    pass

                try:
                    result = conn.execute(text(
                        "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                        "WHERE TABLE_NAME = 'PRODUCTS' AND COLUMN_NAME = 'CATEGORY'"
                    ))
                    if result.scalar() == 0:
                        conn.execute(text("ALTER TABLE products ADD category VARCHAR2(100)"))
                        conn.commit()
                except Exception:
                    pass

                try:
                    result = conn.execute(text(
                        "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                        "WHERE TABLE_NAME = 'PRODUCTS' AND COLUMN_NAME = 'IMAGE_URL'"
                    ))
                    if result.scalar() == 0:
                        conn.execute(text("ALTER TABLE products ADD image_url VARCHAR2(500)"))
                        conn.commit()
                except Exception:
                    pass

                try:
                    result = conn.execute(text(
                        "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                        "WHERE TABLE_NAME = 'RESTAURANTS' AND COLUMN_NAME = 'TRANSFER_INSTRUCTIONS'"
                    ))
                    if result.scalar() == 0:
                        conn.execute(text("ALTER TABLE restaurants ADD transfer_instructions VARCHAR2(1000) NULL"))
                        conn.commit()
                except Exception:
                    pass

                try:
                    result = conn.execute(text(
                        "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                        "WHERE TABLE_NAME = 'SALES' AND COLUMN_NAME = 'DELIVERY_SERVICE_ID'"
                    ))
                    if result.scalar() == 0:
                        conn.execute(text("ALTER TABLE sales ADD delivery_service_id NUMBER NULL"))
                        conn.commit()
                except Exception:
                    pass

            Base.metadata.create_all(bind=engine)
            logger.info("Database connection and migrations completed successfully.")
            break
        except Exception as e:
            if attempt < max_retries - 1:
                logger.warning(
                    f"Database connection failed. Retrying in {retry_delay}s... "
                    f"({attempt + 1}/{max_retries})"
                )
                time.sleep(retry_delay)
            else:
                logger.error("Failed to connect to the database after maximum retries.")
    # --- FIN DE MIGRACIONES ---
    import asyncio
    from app.services.cleanup_service import TokenCleanupService

    # Demonio de limpieza de tokens revocados cada 24 horas
    asyncio.create_task(
        TokenCleanupService.start_periodic_cleanup_loop(interval_hours=24)
    )
    logger.info("DAEMON - CLEANUP: Demonio de limpieza automática iniciado.")
    logger.info(
        f"STARTUP: Aplicación iniciada | env={ENVIRONMENT} | "
        f"cors_origins={len(ALLOWED_ORIGINS)} origins configurados"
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
    """Health check endpoint para load balancers (sin información sensible)."""
    return {"status": "healthy"}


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
