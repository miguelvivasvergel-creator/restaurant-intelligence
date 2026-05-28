# ==========================================
# STAGE 1: Builder
# ==========================================
FROM python:3.11-slim as builder

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Instalar dependencias base de compilación
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libaio1 \
    && rm -rf /var/lib/apt/lists/*

# Crear entorno virtual para aislar librerías y evitar contaminar el SO base
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ==========================================
# STAGE 2: Production Runner
# ==========================================
FROM python:3.11-slim as runner

# Evitar escritura de .pyc y forzar stdout a terminal (útil para logs en Docker)
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    PORT=8000

WORKDIR /app

# Instalar solo dependencias estrictamente runtime (libaio1 para Oracledb thin driver)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libaio1 \
    && rm -rf /var/lib/apt/lists/*

# ── HARDENING: USUARIO NON-ROOT ──────────────────────────────────────────────
# Crear usuario y grupo del sistema sin privilegios
RUN addgroup --system fastapigroup && \
    adduser --system --ingroup fastapigroup fastapiuser

# Copiar el entorno virtual del builder (sin dependencias de build OS)
COPY --from=builder /opt/venv /opt/venv

# Copiar el código fuente
COPY . /app/

# Ajustar propiedad de los archivos al nuevo usuario restringido
RUN chown -R fastapiuser:fastapigroup /app

# ── HARDENING: CAMBIO DE CONTEXTO A NON-ROOT ─────────────────────────────────
USER fastapiuser

EXPOSE 8000

# Usar el script de entrypoint (que llamará a Gunicorn con Uvicorn workers)
CMD ["bash", "/app/entrypoint.sh"]