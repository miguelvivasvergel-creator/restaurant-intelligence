#!/bin/bash
set -e

# Asegurar que estamos en el directorio correcto
cd /app

# Parámetros por defecto seguros para producción
WORKERS=${GUNICORN_WORKERS:-4}
PORT=${PORT:-8000}
TIMEOUT=${GUNICORN_TIMEOUT:-120}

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
    --access-logfile - \
    --error-logfile -
