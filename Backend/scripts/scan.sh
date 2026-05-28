#!/bin/bash
# ==============================================================================
# ESCANEO DE SEGURIDAD LOCAL DEVSECOPS
# Uso: bash scripts/scan.sh
# ==============================================================================

set -e

echo "======================================"
echo "🛡️  DevSecOps Local Scanner"
echo "======================================"

echo "[1/3] Verificando vulnerabilidades en dependencias (Safety)..."
if command -v safety &> /dev/null; then
    safety check -r requirements.txt || echo "⚠️ Advertencias en dependencias."
else
    echo "⚠️ Safety no instalado. Instala con: pip install safety"
fi

echo ""
echo "[2/3] Análisis estático de código Python (Bandit)..."
if command -v bandit &> /dev/null; then
    bandit -r app/ -ll -ii
else
    echo "⚠️ Bandit no instalado. Instala con: pip install bandit"
fi

echo ""
echo "[3/3] Escaneando imagen Docker (Trivy)..."
if command -v trivy &> /dev/null; then
    echo "Compilando imagen temporal para análisis..."
    docker build -t restaurant-api:local-scan --target runner .
    echo "Analizando con Trivy..."
    trivy image --severity HIGH,CRITICAL restaurant-api:local-scan
else
    echo "⚠️ Trivy no está instalado localmente. Omitiendo escaneo de contenedor."
    echo "Instrucciones: https://aquasecurity.github.io/trivy/"
fi

echo ""
echo "✅ Escaneo local completado."
