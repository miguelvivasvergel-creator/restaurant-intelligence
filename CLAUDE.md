# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Rivelis is a multi-tenant restaurant management SaaS with a FastAPI (Python) backend and a React frontend. It targets restaurant owners managing one or more locations, with role-based access for managers, cashiers, waiters, and kitchen staff.

## Development Commands

### Backend

```bash
cd Backend
# Install dependencies (one-time)
python -m venv .venv && .venv\Scripts\activate   # Windows
pip install -r requirements.txt

# Run dev server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Run tests
pytest

# Run a single test file
pytest app/tests/test_auth.py -v

# Docker (production-like)
docker build -t restaurant-api . --target runner
docker-compose up --build
```

### Frontend

```bash
cd Frontend/Frontend
npm install
npm run dev      # http://localhost:3000
npm run build
npm run lint
```

### Database Migrations

```bash
cd Backend
alembic upgrade head         # Apply all migrations
alembic revision --autogenerate -m "description"  # New migration
```

Manual migration scripts (numbered `003_`–`010_`) in `Backend/` are ad-hoc Oracle patches; run them directly via Python when needed.

## Architecture

### Tech Stack

| Layer | Technology |
|---|---|
| API | FastAPI + Pydantic v2 |
| ORM | SQLAlchemy 2.0 (async) |
| Database | Oracle (oracledb thin driver — no Instant Client) |
| Cache | Redis |
| Auth | JWT HS256 + refresh token rotation (RTR) |
| Real-time | WebSocket (JWT-authenticated, per-restaurant) |
| Frontend | React 19 + Vite, Zustand, Recharts, Axios |
| Deployment | Docker multi-stage, Gunicorn + Uvicorn (4 workers) |

### Backend Layer Separation

```
routers/   →  HTTP/WebSocket boundary, auth guards, request parsing
services/  →  Business logic (sale_service, product_service, sales_analytics_service)
models/    →  SQLAlchemy ORM models
schemas/   →  Pydantic I/O validation
core/      →  Cross-cutting: JWT, middleware, WebSocket manager, tenant policy
db/        →  Oracle session + connection pool
```

All database queries are filtered by `restaurant_id`. Never skip this filter — the `require_employee` / `require_manager` dependencies enforce tenant isolation at the router level.

### Authentication & Roles

- **Owner (admin):** registers → restaurant auto-created; has access to multi-location dashboard (`/owner/kpi`).
- **Manager / Employee / Cashier / Kitchen:** scoped to a single restaurant; use JWT from `/auth/login`.
- **Staff (waiter/kitchen):** PIN-based login via `/staff/pin-login`, no password. Short-lived token.
- Refresh token rotation (RTR) is active: a used refresh token is immediately revoked; replay attempts are detected and trigger full session teardown.

### Oracle-Specific Patterns

- Stock is **never stored directly on products** — it is calculated dynamically via Oracle function `FN_CALCULAR_STOCK_DISPONIBLE` from ingredient quantities and recipe consumption.
- Views (`VW_INVENTARIO`, `VW_VENTAS_DEL_DIA`, `VW_OWNER_DASHBOARD`, etc.) wrap complex multi-join aggregations; query them instead of raw tables for reporting.
- PL/SQL packages (`PKG_VENTAS`, `PKG_CAJA`, `PKG_INVENTARIO`, `PKG_OWNER`) handle transactional operations. Prefer calling these packages over raw DML for sales and cash operations.
- Use `SELECT ... FOR UPDATE` (pessimistic lock) when modifying stock or opening/closing cash sessions.

### Frontend Routing & State

`App.jsx` uses React Router v7. Protected routes are wrapped by `ProtectedRoute.jsx` (checks JWT).

Key page → backend route mapping:
- `Dashboard.jsx` → `GET /owner/kpi` + `GET /sales/summary`
- `Sales.jsx` / `WaiterPOS.jsx` → `POST /sales/`, `POST /sales/cash/open|close`
- `Kitchen.jsx` → WebSocket `/ws/{restaurant_id}?token=...`
- `Products.jsx` → `GET|POST|PATCH|DELETE /products/`
- `Ingredients.jsx` → `GET|POST|PATCH /ingredients/` + recipe endpoints
- `Analytics.jsx` → `GET /reports/`

`api/api.js` is the single Axios instance; it handles 401 → token refresh → retry transparently. Do not create additional Axios instances.

`useWebSocket.js` manages the WebSocket lifecycle with exponential-backoff reconnect. The token must be passed as a query parameter (not a header) due to browser WebSocket limitations.

### Real-Time Flow

When a sale is created, `sale_service.py` calls `websocket_manager.broadcast(restaurant_id, payload)`. The Kitchen page listens and updates its order queue without polling.

## Environment Variables

Required in `Backend/.env`:

```
DATABASE_URL=oracle+oracledb://USER:PASS@host:1521/?service_name=XE
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=<64+ char hex>
ALGORITHM=HS256
JWT_ISSUER=rivelis-backend
JWT_AUDIENCE=rivelis-frontend
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
ALLOWED_ORIGINS=http://localhost:3000
ENVIRONMENT=development
```

Required in `Frontend/Frontend/.env`:

```
VITE_API_URL=http://localhost:8000
```

## Security Notes

- The CI pipeline runs Bandit (SAST), Safety (SCA), Gitleaks (secret scanning), and Trivy (container scan) on every push — see `.github/workflows/security.yml`.
- The production Docker container runs as non-root (`fastapiuser`) with a read-only filesystem.
- Rate limiting is applied globally by IP in `security_middleware.py`.
- `secure_logger.py` scrubs PII from all log output; do not bypass it by using `print()` or `logging.getLogger()` directly.
