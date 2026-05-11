from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.db.session import engine, Base
from app.models import user_model, restaurant_model, product_model, sale_model, customer_model, expense_model, staff_model

# Routers
from app.routers import auth, restaurants, products, sales, ai, reports, customers, expenses, staff

# Excepciones personalizadas
from app.core.exceptions import (
    NotAuthorizedException,
    ProductNotFoundException,
    InsufficientStockException
)
from app.core.websocket_manager import manager

app = FastAPI()

import os
from dotenv import load_dotenv

load_dotenv()
origins = [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")]

# =========================
# CORS (Configuración de Seguridad) - DEBE IR PRIMERO
# =========================
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# CREAR TABLAS Y MIGRACIONES MANUALES
# =========================
import time
from sqlalchemy import text
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

max_retries = 10
retry_delay = 5

for attempt in range(max_retries):
    try:
        with engine.connect() as conn:
            # Oracle: verificamos si la columna ya existe antes de agregar.
            # ALL_TAB_COLUMNS es el catálogo del sistema de Oracle.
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
            
            # Oracle: verificamos si la columna 'category' ya existe en 'products'.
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

            # Oracle: verificamos si la columna 'image_url' ya existe en 'products'.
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

        Base.metadata.create_all(bind=engine)
        logger.info("Database connection and migrations completed successfully.")
        break
    except Exception as e:
        if attempt < max_retries - 1:
            logger.warning(f"Database connection failed. Retrying in {retry_delay} seconds... ({attempt + 1}/{max_retries})")
            time.sleep(retry_delay)
        else:
            logger.error("Failed to connect to the database after maximum retries.")
            raise e

# =========================
# MANEJO GLOBAL DE ERRORES
# =========================
@app.exception_handler(NotAuthorizedException)
def not_authorized_handler(request, exc):
    return JSONResponse(
        status_code=403,
        content={"error": "Not authorized"}
    )

@app.exception_handler(ProductNotFoundException)
def product_not_found_handler(request, exc):
    return JSONResponse(
        status_code=404,
        content={"error": "Product not found"}
    )

@app.exception_handler(InsufficientStockException)
def insufficient_stock_handler(request, exc):
    return JSONResponse(
        status_code=400,
        content={"error": "Insufficient stock"}
    )

# =========================
# RUTA RAÍZ
# =========================
@app.get("/")
def root():
    return {"message": "API Restaurant conectada a Oracle Database 🚀"}

# =========================
# INCLUIR ROUTERS
# =========================
app.include_router(auth.router, tags=["Auth"])
app.include_router(restaurants.router)
app.include_router(products.router)
app.include_router(sales.router)
app.include_router(ai.router)
app.include_router(reports.router)
app.include_router(customers.router)
app.include_router(expenses.router)
app.include_router(staff.router)

# =========================
# WEBSOCKETS (TIEMPO REAL)
# =========================
@app.websocket("/ws/{restaurant_id}")
async def websocket_endpoint(websocket: WebSocket, restaurant_id: int):
    await manager.connect(websocket, restaurant_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket, restaurant_id)
    except Exception:
        manager.disconnect(websocket, restaurant_id)
