# DevSecOps Deployment Checklist

## 1. Gestión de Secretos (Secret Management)
- [ ] Validar que NO existen credenciales planas en el código (`DATABASE_URL`, `SECRET_KEY`, `REDIS_URL`).
- [ ] Se generó un nuevo `SECRET_KEY` criptográficamente seguro (ej. `openssl rand -hex 32`).
- [ ] El archivo `.env.prod` fue creado únicamente en el servidor de producción con permisos estrictos (`chmod 600`).
- [ ] El repositorio no contiene archivos `.env` reales (revisado con `gitleaks`).

## 2. CI/CD & Seguridad de Código
- [ ] El pipeline de GitHub Actions (`.github/workflows/security.yml`) pasó en verde (SAST y SCA superados).
- [ ] Se ejecutó el escaneo de contenedor (`Trivy`) sin vulnerabilidades CRITICAL/HIGH.
- [ ] La librería abandonada `python-jose` ha sido removida y el JWT corre bajo la librería estándar `PyJWT`.
- [ ] Todas las librerías en `requirements.txt` están ancladas a una versión específica (`==X.Y.Z`).

## 3. Configuración del Servidor y Docker
- [ ] El contenedor se compila mediante Multi-Stage (`target: runner`) para excluir herramientas de desarrollo.
- [ ] El entorno productivo arranca a través del orquestador endurecido: `docker-compose -f docker-compose.prod.yml up -d`.
- [ ] Se comprobó que el File System del contenedor es inmutable (`read_only: true`).
- [ ] El contenedor ha deshabilitado la escalada de privilegios (`no-new-privileges:true`).
- [ ] El contenedor arranca ejecutando un usuario sin privilegios root (`fastapiuser`).
- [ ] Uvicorn ha sido envuelto por Gunicorn (múltiples workers) mediante el script `entrypoint.sh`.

## 4. Pruebas Post-Despliegue
- [ ] Los logs del contenedor (`docker logs restaurant-api-prod`) no muestran errores fatales en el arranque.
- [ ] Las rutas JWT de autenticación y rotación funcionan correctamente validando el nuevo `SECRET_KEY`.
- [ ] Se intentó acceder a rutas del servidor para inyectar archivos web shell y el sistema lo bloqueó (gracias al `read_only`).
