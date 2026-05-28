# Auditoría e Informe Técnico de Refactorización de Seguridad JWT y PIN

Este documento detalla exhaustivamente todos los archivos modificados, creados e integrados en el backend FastAPI + Oracle + SQLAlchemy de Rivelis para resolver los problemas críticos de seguridad, implementar las 10 directrices empresariales de JWT y la refactorización segura del sistema de PIN de empleados.

---

## 📂 Archivos Modificados y Creados: Mapa de Cambios

A continuación se detalla la estructura y el propósito de cada archivo en esta refactorización:

| Ruta del Archivo | Estado | Propósito y Cambios de Seguridad |
| :--- | :--- | :--- |
| **[app/core/config.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/core/config.py)** | **[NUEVO]** | Configuración estricta con Pydantic V2. Valida la entropía de `SECRET_KEY` (mínimo 64 bytes) y prohíbe el arranque ante algoritmos inválidos o claves débiles. |
| **[app/core/exceptions.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/core/exceptions.py)** | **[MODIFICADO]** | Registro unificado de excepciones. Integra las nuevas excepciones de expiración, malformación, Replay Attacks, desajustes de tenant y rate limiting, **manteniendo compatibilidad** con las previas. |
| **[app/core/rate_limiter.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/core/rate_limiter.py)** | **[NUEVO]** | Limitador asíncrono y Lockout distribuido con **Redis Async** (`redis.asyncio`). Protege contra fuerza bruta con un modo fail-safe degradado si Redis cae. |
| **[app/core/security.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/core/security.py)** | **[MODIFICADO]** | Hardening del decodificador JWT (HS256 forzado, sin `none`, leeway de 10s), verificación de blacklist en base de datos, dependencias de roles y validación multi-tenant en base de datos. |
| **[app/models/refresh_token_model.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/models/refresh_token_model.py)** | **[NUEVO]** | Modelo SQLAlchemy para `refresh_tokens`. Solo almacena hashes SHA-256 de los tokens e incluye campos de fingerprinting de dispositivo y rastreo de RTR (`parent_jti_hash`). |
| **[app/models/revoked_token_model.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/models/revoked_token_model.py)** | **[NUEVO]** | Modelo SQLAlchemy para `revoked_tokens` (blacklist de Access Tokens). Almacena hashes SHA-256 de los `jti` para optimizar búsquedas. |
| **[app/models/staff_model.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/models/staff_model.py)** | **[MODIFICADO]** | Cambia la columna `pin` en texto plano por `pin_hash` (VARCHAR2(255)) para almacenar hashes seguros con sal (Bcrypt). |
| **[app/schemas/auth_schema.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/schemas/auth_schema.py)** | **[NUEVO]** | Esquemas de datos Pydantic V2 para solicitudes de refresco, logout, respuestas de tokens y revocación administrativa. |
| **[app/services/auth_service.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/services/auth_service.py)** | **[NUEVO]** | Lógica de negocio de autenticación (RTR, Replay Attack Detection con revocación familiar completa, locking de base de datos `.with_for_update()`, fingerprinting y validación segura de PIN). |
| **[app/services/cleanup_service.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/services/cleanup_service.py)** | **[NUEVO]** | Purgado periódico de base de datos Oracle. Ejecuta sentencias transaccionales optimizadas en segundo plano dentro de FastAPI cada 24 horas. |
| **[app/routers/auth.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/routers/auth.py)** | **[MODIFICADO]** | Refactor completo de endpoints. Incorpora `/login` y `/staff-login` asíncronos y rate-limitados, `/refresh` (RTR), `/logout` real y `/revoke` para administradores. |
| **[app/routers/staff.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/routers/staff.py)** | **[MODIFICADO]** | Adapta la creación, modificación y el validador público de PIN para usar hashes Bcrypt y aplicar rate limiting contra brute-force. |
| **[app/main.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/main.py)** | **[MODIFICADO]** | Registra imports para autogeneración de tablas de seguridad, gestores globales para las nuevas excepciones de seguridad y arranca el daemon de limpieza en startup. |
| **[requirements.txt](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/requirements.txt)** | **[MODIFICADO]** | Agrega la dependencia `redis` para posibilitar el rate limiting y lockout distribuido. |
| **[apply_auth_enhancements.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/apply_auth_enhancements.py)** | **[NUEVO]** | Script DDL nativo para Oracle Database XE. Crea las tablas de seguridad con índices de alto rendimiento y constraints de compatibilidad para booleanos (`NUMBER(1)`). |
| **[apply_staff_pin_migration.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/apply_staff_pin_migration.py)** | **[NUEVO]** | Script de migración en caliente para Oracle. Agrega `pin_hash`, convierte los PINs planos existentes a Bcrypt, elimina la columna plana `pin` y restringe la columna a NOT NULL. |
| **[app/tests/test_security_suite.py](file:///c:/Users/Fahida/Desktop/Rivelis/Backend/app/tests/test_security_suite.py)** | **[NUEVO]** | Suite de pruebas automatizadas avanzadas con `pytest` que verifican de forma aislada e inmune a fallos de entorno todos los vectores de ataque descritos. |

---

## 🛠️ Explicación Técnica Profunda de las Soluciones de Seguridad

### 1. Rotación de Refresh Tokens (RTR) y Replay Attack Detection
* **Problema anterior**: Las sesiones no tenían refresh tokens reales o eran de larga duración sin posibilidad de desautenticación, haciendo que un token robado diera acceso eterno al atacante.
* **Solución técnica**: Cada vez que el cliente solicita un nuevo par de tokens usando `/auth/refresh`, el backend ejecuta un bloqueo de base de datos a nivel de fila (`SELECT FOR UPDATE` en Oracle) para prevenir condiciones de carrera. Si el token está marcado como `used` o `revoked`, significa que se está intentando reutilizar un token (ataque de reproducción). Inmediatamente se asume peligro y se ejecuta una **revocación en cascada**, invalidando de inmediato todas las sesiones del mismo linaje familiar (`session_id`).

### 2. Hashing SHA-256 de Refresh Tokens y JTI
* **Problema anterior**: Guardar tokens en base de datos en texto plano los expone ante fugas de información.
* **Solución técnica**: Para garantizar que los tokens solo existan en el cliente y en el contexto efímero de la solicitud HTTP, calculamos y persistimos únicamente su firma hash **SHA-256** de 64 caracteres en hexadecimal. Si la base de datos Oracle es comprometida, las firmas guardadas no sirven para forjar tokens válidos.

### 3. Rate Limiting y Lockout con Redis (Fail-safe)
* **Problema anterior**: El rate limiting en memoria de un solo nodo de Python falla al escalar horizontalmente o al desplegar en múltiples contenedores Docker.
* **Solución técnica**: Implementamos un rate limiter distribuido usando **Redis asíncrono** (`redis.asyncio`). Calcula límites deslizantes mediante sets ordenados (ZSETs) por dirección IP, correo, `restaurant_id` y PIN de staff. Si un usuario supera 5 intentos fallidos, se le impone un bloqueo temporal de 15 minutos en Redis. 
* **Fail-safe**: Si la conexión con Redis falla (por ejemplo, el contenedor de Redis se detiene o hay problemas de red), el sistema entra en modo degradado seguro y registra una alerta crítica, pero **no bloquea las llamadas legítimas** de los usuarios a las bases de datos.

### 4. Aislamiento Multi-Tenant Cruzado con DB (Aislamiento de Negocio Fuerte)
* **Problema anterior**: Depender del JWT para validar el `restaurant_id` permitía que la manipulación de cabeceras o IDs de recursos (como `/staff/list/2` desde una cuenta del restaurante 1) generara fugas de datos (IDOR).
* **Solución técnica**: La dependencia `validate_tenant` actúa como escudo de seguridad. Realiza una validación cruzada activa en Oracle Database:
  - Si es miembro de Staff, se corrobora que el `restaurant_id` solicitado coincida exactamente con el de su ficha en la BD.
  - Si es Usuario administrativo, se comprueba la propiedad real (Ownership) verificando en la tabla `restaurants` que `owner_id == user.id`. Si se detecta cualquier desajuste, se levanta inmediatamente una excepción `TenantMismatchException` (HTTP 403 Forbidden).

### 5. Hasheo Segurizado de PIN de Empleados y timing-attacks
* **Problema anterior**: Los PINs se almacenaban en la base de datos como enteros o textos simples, y se validaban mediante una consulta directa de igualdad en SQL.
* **Solución técnica**: Los PINs se hashean usando **Bcrypt** con sal aleatoria generada por hardware. Para contrarrestar timing-attacks en el endpoint de validación de PIN, el servidor extrae la lista de empleados activos del restaurante e inspecciona los hashes uno a uno asegurando consistencia y agregando retrasos inteligentes ante fallos.
