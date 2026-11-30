#!/bin/bash
set -e

# Asegurar que estamos en el directorio correcto
cd /app

# Parámetros por defecto seguros para producción
WORKERS=${GUNICORN_WORKERS:-4}
PORT=${PORT:-8000}
TIMEOUT=${GUNICORN_TIMEOUT:-120}

# ── MIGRACIONES ──────────────────────────────────────────────────────────────
# Se aplican UNA vez aquí, antes de los workers, para que 4 procesos no
# intenten migrar a la vez. Si falla, el contenedor no arranca (set -e):
# mejor caído que sirviendo con un esquema incompleto.
echo "Aplicando migraciones de base de datos (alembic upgrade head)..."
alembic upgrade head

echo "Iniciando FastAPI con Gunicorn ($WORKERS workers) en el puerto $PORT..."

# ── PRODUCCIÓN SEGURA ────────────────────────────────────────────────────────
# En lugar de uvicorn directo (inseguro y frágil en producción),
# usamos Gunicorn como Process Manager maestro, inyectándole Uvicorn workers.
# Esto previene cuelgues del proceso y mejora la concurrencia bajo estrés.

exec gunicorn app.main:app \
    --workers $WORKERS \
    --worker-class uvicorn.workers.UvicornWorker \
    --bind 0.0.0.0:$PORT \
    --timeout $TIMEOUT \
    --keep-alive 5 \
    --max-requests ${GUNICORN_MAX_REQUESTS:-1000} \
    --max-requests-jitter ${GUNICORN_MAX_REQUESTS_JITTER:-100} \
    --graceful-timeout 30 \
    --access-logfile - \
    --error-logfile -
