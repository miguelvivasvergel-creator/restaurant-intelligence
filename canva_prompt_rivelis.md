# PROMPT PARA CANVA — PRESENTACIÓN RIVELIS

---

## 🎨 INSTRUCCIONES DE DISEÑO GLOBAL (aplica a todas las diapositivas)

**Paleta de colores:**
- Fondo principal: `#0A0F1E` (azul noche profundo)
- Fondo secundario / cards: `#111827` (gris carbón oscuro)
- Acento primario: `#2563EB` (azul eléctrico)
- Acento secundario: `#F97316` (naranja vibrante)
- Acento terciario: `#8B5CF6` (violeta)
- Texto principal: `#F1F5F9` (blanco suave)
- Texto secundario: `#94A3B8` (gris claro)
- Verde éxito: `#10B981`
- Rojo alerta: `#EF4444`

**Tipografía:**
- Títulos: **Outfit Bold** o **Space Grotesk Bold** — tamaño 40–52 px
- Subtítulos: **Outfit SemiBold** — tamaño 24–32 px
- Cuerpo / listas: **Inter Regular/Medium** — tamaño 16–20 px
- Código / SQL: **JetBrains Mono** o **Fira Code** — fondo `#1E293B`, texto `#38BDF8`

**Estilo visual:**
- Glassmorphism en cards: fondo `rgba(255,255,255,0.05)`, borde `rgba(255,255,255,0.10)`, `border-radius: 16px`, sombra suave azul
- Gradientes en títulos: de `#2563EB` → `#8B5CF6` (azul a violeta)
- Íconos: estilo outline / line art, monocromáticos en azul o naranja
- Líneas decorativas sutiles horizontales (separator lines) en azul eléctrico
- Acentos de color naranja para destacar términos técnicos clave
- Badges/pills para tecnologías: fondo oscuro, borde de color, texto pequeño
- Diagrama de tablas: nodos rectangulares con borde azul, líneas de relación blancas

---

## 📋 ESTRUCTURA DE DIAPOSITIVAS — SLIDE BY SLIDE

---

### SLIDE 1 — PORTADA

**Título principal (grande, gradiente azul→violeta):**
> RIVELIS
> *Restaurant Intelligence System*

**Subtítulo:**
> Sistema de gestión integral para restaurantes
> con Oracle Database · FastAPI · React

**Elemento visual:**
- Ícono central: un plato de restaurante fusionado con un chip/circuito (mezcla tech + gastronomía)
- Fondo: gradiente radial desde `#1E3A8A` en el centro hacia `#0A0F1E` en los bordes
- Partículas o líneas de circuito muy sutiles en el fondo

**Badges en la parte inferior:**
`Oracle DB` · `FastAPI` · `React` · `WebSocket` · `JWT Auth` · `Multi-Tenant`

---

### SLIDE 2 — ¿QUÉ ES RIVELIS?

**Título:** ¿Qué problema resuelve?

**3 columnas con cards glassmorphism:**

**Card 1 🍽️ — Para el Mesero**
> Portal público con PIN de empleado.
> Toma pedidos desde su celular en tiempo real.
> Sin necesidad de iniciar sesión con contraseña.

**Card 2 🍳 — Para la Cocina**
> Monitor KDS (Kitchen Display System) en vivo.
> Actualización automática de órdenes vía WebSocket.
> Sin F5, sin delays.

**Card 3 📊 — Para el Dueño**
> Dashboard de ventas, inventario, gastos y analítica.
> Control de caja, nómina y clientes frecuentes.
> Acceso desde cualquier dispositivo.

---

### SLIDE 3 — STACK TECNOLÓGICO

**Título:** Tecnologías del Sistema

**Diagrama de 3 capas (visual de arquitectura):**

```
┌─────────────────────────────────────┐
│  FRONTEND  │  React + Vite          │  ← naranja
│            │  WebSocket Hook        │
├─────────────────────────────────────┤
│  BACKEND   │  FastAPI (Python)      │  ← azul eléctrico
│            │  SQLAlchemy ORM        │
│            │  JWT / Bcrypt          │
├─────────────────────────────────────┤
│  DATABASE  │  Oracle XE / 19c+      │  ← violeta
│            │  RIVELIS_USER schema   │
└─────────────────────────────────────┘
```

**Badges adicionales en la parte inferior:**
`Uvicorn` · `JWT RS256` · `Refresh Token Rotation` · `DBMS_SCHEDULER` · `Oracle Identity Columns`

---

### SLIDE 4 — ARQUITECTURA DE BASE DE DATOS (VISIÓN GENERAL)

**Título:** Modelo Relacional — 12 Tablas en Oracle

**Diagrama visual de tablas agrupadas por dominio:**

**Grupo 1 — NÚCLEO (color azul):**
- `restaurants` ← tabla raíz del tenant
- `users` ← propietarios y administradores

**Grupo 2 — VENTAS (color naranja):**
- `sales` ← cabecera de la orden
- `sale_details` ← productos de la orden
- `sale_payments` ← pagos múltiples por orden
- `cash_sessions` ← sesiones de caja

**Grupo 3 — PERSONAS (color violeta):**
- `staff` ← empleados con PIN
- `customers` ← clientes frecuentes

**Grupo 4 — FINANZAS (color verde):**
- `expenses` ← gastos del restaurante
- `products` ← catálogo e inventario

**Grupo 5 — SEGURIDAD (color rojo):**
- `refresh_tokens` ← tokens JWT activos
- `token_blacklist` ← tokens revocados

**Nota visual:** Todas las tablas apuntan con una flecha hacia `restaurants.id` → indicar "Multi-Tenant"

---

### SLIDE 5 — TABLA: RESTAURANTS (RAÍZ DEL TENANT)

**Título:** `RESTAURANTS` — La raíz de todo

**Descripción breve:**
> Es la tabla principal del sistema. Cada restaurante es un **tenant independiente**.
> Todas las demás tablas tienen una FK a `restaurant_id`.

**Tabla de columnas (card oscuro con borde azul):**

| Columna | Tipo | Restricción | Descripción |
|---|---|---|---|
| `id` | NUMBER | **IDENTITY PK** | Auto-incremental Oracle |
| `name` | VARCHAR2(255) | NOT NULL | Nombre del restaurante |
| `email` | VARCHAR2(255) | NOT NULL | Correo de contacto |
| `phone` | VARCHAR2(50) | NULL | Teléfono |
| `address` | VARCHAR2(255) | NULL | Dirección |
| `logo_url` | VARCHAR2(500) | NULL | URL del logo |
| `waiter_pin` | VARCHAR2(10) | DEFAULT '1234' | PIN del portal mesero |
| `created_at` | TIMESTAMP | DEFAULT NOW | Fecha de registro |
| `active` | NUMBER(1) | DEFAULT 1 | Soft delete |
| `owner_id` | NUMBER | **FK → users.id** | Dueño del restaurante |

**Highlight técnico (pill naranja):**
> ⚡ Oracle Identity Column: `NUMBER GENERATED ALWAYS AS IDENTITY`

---

### SLIDE 6 — TABLA: SALES + SALE_DETAILS + SALE_PAYMENTS

**Título:** El corazón operativo — Órdenes y Pagos

**3 mini-tablas en cards lado a lado:**

**`SALES` (cabecera de orden):**
- `id` → IDENTITY PK
- `restaurant_id` → FK tenant
- `invoice_number` → UNIQUE + INDEX
- `sale_type` → Dine-in / Delivery / Pickup
- `payment_method` → **CHECK CONSTRAINT** ✅
- `status` → creada / confirmada / preparando / lista / entregada / cancelada
- `table_number`, `attendant_name`, `notes`
- `subtotal`, `total` → Float
- `stock_discounted` → Boolean (control de inventario)

**`SALE_DETAILS` (líneas de producto):**
- `id` → IDENTITY PK
- `sale_id` → FK → sales.id
- `product_id` → FK → products.id
- `product_name` → VARCHAR2(150)
- `quantity` → INTEGER
- `unit_price`, `line_total` → Float

**`SALE_PAYMENTS` (pagos múltiples):**
- `id` → IDENTITY PK
- `sale_id` → FK → sales.id
- `payment_method` → cash / card / transfer / nequi / daviplata
- `amount` → Float
- `created_at` → TIMESTAMP

**Highlight (pill naranja):**
> Una orden puede tener pagos divididos en múltiples métodos (pago mixto)

---

### SLIDE 7 — CHECK CONSTRAINTS EN ORACLE

**Título:** Integridad de Datos — CHECK Constraints

**Fondo con efecto código (estilo terminal):**

```sql
-- CHECK en tabla SALES
ALTER TABLE sales ADD CONSTRAINT CHK_SALES_PAYMENT_METHOD
  CHECK (payment_method IN ('cash','card','transfer','nequi','daviplata'));

-- CHECK en tabla REFRESH_TOKENS
CHECK (is_revoked IN (0, 1))
CHECK (reuse_detected IN (0, 1))
```

**3 cards explicativos debajo:**

**Card 1 — ¿Qué son?**
> Reglas que Oracle valida **antes de insertar o actualizar** cualquier fila.
> Si el valor no cumple la condición → la operación falla con ORA-02290.

**Card 2 — CHK_SALES_PAYMENT_METHOD**
> Garantiza que solo se registren métodos de pago válidos para el negocio:
> `cash`, `card`, `transfer`, `nequi`, `daviplata`

**Card 3 — Boolean en Oracle**
> Oracle no tiene tipo BOOLEAN nativo en SQL.
> Se usa `NUMBER(1)` con CHECK `IN (0, 1)` para simular booleanos con integridad garantizada.

---

### SLIDE 8 — ORACLE IDENTITY COLUMNS (PK AUTOMÁTICAS)

**Título:** Claves Primarias — Oracle Identity Columns

**Bloque de código (estilo terminal oscuro):**

```sql
-- Ejemplo en todas las tablas del sistema
id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY
```

**Explicación en 2 columnas:**

**Columna izquierda — ¿Qué es?**
> Oracle Identity Column es el equivalente a `SERIAL` en PostgreSQL o `AUTO_INCREMENT` en MySQL.
> Se introducen en Oracle 12c. Reemplazan a los triggers + sequences del estilo tradicional.
>
> `GENERATED ALWAYS` → Oracle controla el valor siempre.
> No se puede insertar manualmente un ID.

**Columna derecha — Tablas que lo usan:**
> ✅ `restaurants.id`
> ✅ `users.id`
> ✅ `staff.id`
> ✅ `products.id`
> ✅ `sales.id`
> ✅ `sale_details.id`
> ✅ `sale_payments.id`
> ✅ `cash_sessions.id`
> ✅ `expenses.id`
> ✅ `customers.id`
> ✅ `refresh_tokens.id`
> ✅ `token_blacklist.id`

**Highlight:**
> 12 de 12 tablas usan Identity Columns — sin sequences manuales, sin triggers de PK

---

### SLIDE 9 — ÍNDICES EN ORACLE

**Título:** Rendimiento — Índices Estratégicos

**Tabla de índices (card con borde violeta):**

| Índice | Tabla | Columnas | Tipo | Propósito |
|---|---|---|---|---|
| `idx_sales_restaurant_date` | `sales` | `restaurant_id, created_at` | COMPUESTO | Filtrar ventas por tenant y fecha |
| `idx_cash_sessions_restaurant_status` | `cash_sessions` | `restaurant_id, status` | COMPUESTO | Buscar caja abierta de un restaurante |
| `uix_rt_jti` | `refresh_tokens` | `jti` | ÚNICO | Garantizar JTI único |
| `idx_rt_user_id` | `refresh_tokens` | `user_id` | SIMPLE | Buscar tokens por usuario |
| `idx_rt_staff_id` | `refresh_tokens` | `staff_id` | SIMPLE | Buscar tokens por empleado |
| `idx_rt_expires` | `refresh_tokens` | `expires_at` | SIMPLE | Limpieza eficiente de tokens vencidos |
| `idx_rt_revoked` | `refresh_tokens` | `is_revoked` | SIMPLE | Filtrar tokens activos |
| `uix_bl_jti` | `token_blacklist` | `jti` | ÚNICO | Un JTI solo puede revocarse una vez |
| `idx_bl_expires` | `token_blacklist` | `expires_at` | SIMPLE | Purge automático de entradas vencidas |

**Nota inferior:**
> Los índices compuestos en `(restaurant_id, created_at)` son críticos en un sistema multi-tenant:
> Oracle filtra primero por restaurante (tenant) y luego aplica el rango de fecha — O(log n) en lugar de full scan.

---

### SLIDE 10 — DBMS_SCHEDULER (PAQUETE ORACLE)

**Título:** Automatización — DBMS_SCHEDULER

**Bloque de código SQL (fondo oscuro, syntax highlight):**

```sql
BEGIN
  DBMS_SCHEDULER.CREATE_JOB(
    job_name        => 'JOB_CLEAN_EXPIRED_TOKENS',
    job_type        => 'PLSQL_BLOCK',
    job_action      => '
      BEGIN
        DELETE FROM token_blacklist
          WHERE expires_at < CURRENT_TIMESTAMP;
        DELETE FROM refresh_tokens
          WHERE expires_at < CURRENT_TIMESTAMP
            AND is_revoked = 1;
        COMMIT;
      END;
    ',
    repeat_interval => ''FREQ=HOURLY;INTERVAL=1'',
    enabled         => TRUE
  );
END;
/
```

**Explicación a la derecha (card):**

**¿Qué hace?**
> Job programado en Oracle que se ejecuta **cada hora automáticamente**.
> Limpia dos tablas de seguridad:
> - `token_blacklist` → elimina access tokens revocados ya expirados
> - `refresh_tokens` → elimina refresh tokens vencidos y revocados

**¿Por qué en Oracle y no en la app?**
> Al delegarlo a `DBMS_SCHEDULER`, el mantenimiento ocurre incluso si el servidor de Python está caído.
> Es atómico y transaccional — o limpia todo o nada.

**Paquete Oracle usado:** `DBMS_SCHEDULER` ← paquete nativo de Oracle para jobs programados

---

### SLIDE 11 — PESSIMISTIC LOCKING (SELECT FOR UPDATE)

**Título:** Concurrencia — Pessimistic Locking con Oracle

**Diagrama de flujo (dos transacciones simultáneas):**

```
TX-1: Mesero A                    TX-2: Mesero B
  │                                    │
  ▼                                    ▼
SELECT * FROM products           SELECT * FROM products
WHERE id = 42                    WHERE id = 42
FOR UPDATE ◄── BLOQUEA FILA      FOR UPDATE ◄── ¡ESPERA!
  │                                    │ (bloqueada por TX-1)
  ▼                                    │
UPDATE stock = stock - 2               │
COMMIT ──────────────────────────►  SE DESBLOQUEA
                                       ▼
                                 Lee stock actualizado
                                 (no hay doble descuento)
```

**Explicación en cards:**

**Card 1 — ¿Qué es?**
> `SELECT ... FOR UPDATE` bloquea la fila en Oracle durante la transacción.
> Ninguna otra transacción puede leer ni modificar esa fila hasta el `COMMIT`.

**Card 2 — Dónde se usa en Rivelis:**
> - Al crear una venta → bloquea los `products` que se van a descontar
> - Al cancelar una venta → bloquea `products` antes de devolver stock
> - Al cambiar estado de una orden → bloquea la fila de `sales`
> - Ordenamiento por `product_id` para **prevenir deadlocks**

**Card 3 — Problema que resuelve:**
> Sin locking, dos meseros podrían vender el último producto simultáneamente → stock negativo.
> Con `FOR UPDATE`: Oracle encola las transacciones → integridad garantizada.

---

### SLIDE 12 — SEGURIDAD JWT + TABLAS DE TOKENS

**Título:** Seguridad — JWT con Refresh Token Rotation

**Diagrama de flujo horizontal:**
```
LOGIN → Access Token (15 min) + Refresh Token (7 días)
                │
        Token expira
                │
                ▼
        POST /auth/refresh
        (envía refresh token)
                │
                ▼
   Oracle verifica en refresh_tokens:
   ✅ ¿Existe? ✅ ¿No revocado? ✅ ¿No expirado?
                │
                ▼
   Genera NUEVO par de tokens
   Revoca el anterior (is_revoked = 1)
   Guarda parent_jti_hash (genealogía)
                │
    Si se reutiliza un token viejo →
    REPLAY ATTACK DETECTADO
    → Se revocan TODOS los tokens del usuario
```

**Tabla `REFRESH_TOKENS` destacada:**
- `token_jti_hash` → SHA-256 del JTI (nunca en claro)
- `refresh_token_hash` → SHA-256 del token
- `parent_jti_hash` → trazabilidad de la cadena de renovación
- `is_revoked`, `used` → estado del ciclo de vida
- `session_id`, `device_id`, `ip_address`, `user_agent` → fingerprinting por dispositivo
- `expires_at` → limpiado automáticamente por `JOB_CLEAN_EXPIRED_TOKENS`

**Tabla `TOKEN_BLACKLIST` destacada:**
- Guarda JTIs de access tokens revocados antes de expirar
- Consultada en cada request autenticado → si el JTI está aquí, acceso denegado

---

### SLIDE 13 — ARQUITECTURA MULTI-TENANT

**Título:** Aislamiento Multi-Tenant — Un sistema, muchos restaurantes

**Diagrama visual (3 restaurantes, misma BD):**

```
┌──────────────────────────────────────────────┐
│               ORACLE DATABASE                 │
│                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │Restaurant│  │Restaurant│  │Restaurant│   │
│  │    #1    │  │    #2    │  │    #3    │   │
│  │ Tacos El │  │ Pizzería │  │  Sushi   │   │
│  │  Gordo   │  │  Roma    │  │  Zen     │   │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘   │
│       │              │              │          │
│    sales           sales          sales        │
│    staff           staff          staff        │
│   products        products       products      │
│  (AISLADOS)      (AISLADOS)    (AISLADOS)      │
└──────────────────────────────────────────────┘
```

**3 niveles de aislamiento (cards):**

**Nivel 1 — Base de datos:**
> Todas las tablas tienen `restaurant_id NOT NULL`.
> Queries siempre filtran por `restaurant_id`.

**Nivel 2 — Aplicación (FastAPI):**
> `assert_restaurant_access()` → verifica que el usuario pertenezca al tenant antes de cada operación.
> `assert_object_belongs_to_tenant()` → verifica que el objeto sea del mismo restaurante.

**Nivel 3 — WebSocket:**
> El `SecureConnectionManager` aísla los broadcasts por `restaurant_id`.
> Un mesero del restaurante #1 nunca recibe mensajes del restaurante #2.

---

### SLIDE 14 — TABLA: STAFF (EMPLEADOS CON PIN)

**Título:** `STAFF` — Autenticación con PIN para Empleados

**Card de columnas:**

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | NUMBER IDENTITY | PK auto |
| `restaurant_id` | FK | Aislamiento tenant |
| `name` | VARCHAR2(150) | Nombre del empleado |
| `role` | VARCHAR2(50) | Mesero / Cajero / Cocina / Domicilio |
| `pin_hash` | VARCHAR2(255) | Hash Bcrypt del PIN (4–10 dígitos) |
| `salary` | FLOAT | Salario base |
| `salary_type` | VARCHAR2(20) | diario / mensual |
| `active` | BOOLEAN | Soft delete |
| `created_at` | TIMESTAMP | Fecha de registro |

**Highlights (pills):**
> 🔐 El PIN nunca se guarda en texto plano — solo el hash Bcrypt
> 🔗 CASCADE DELETE desde `restaurants` → si se elimina el restaurante, el staff también

**Flujo de autenticación del mesero:**
```
Mesero ingresa PIN (ej: "1234")
  → Bcrypt.verify(pin, staff.pin_hash)
  → Se genera JWT de staff (no de usuario)
  → Portal público activo
```

---

### SLIDE 15 — FLUJO COMPLETO DE UNA VENTA

**Título:** De la Mesa a la Base de Datos

**Diagrama de flujo vertical (timeline):**

```
1. Mesero selecciona productos en su celular (React)
   │
2. POST /sales/public → FastAPI
   │
3. Verificación de stock con SELECT FOR UPDATE (Oracle)
   │
4. Descuento de stock → product.stock -= cantidad
   │
5. Normalización payment_method → CHECK CONSTRAINT Oracle
   │
6. INSERT en SALES + SALE_DETAILS + SALE_PAYMENTS
   │
7. WebSocket broadcast → "SALE_CREATED" → Cocina recibe la orden
   │
8. Cocina actualiza estado → "confirmada" → "preparando" → "lista"
   │
9. Mesero recibe notificación en tiempo real
   │
10. Cierre de caja → INSERT en CASH_SESSIONS
```

**Estado de la orden (State Machine):**
```
creada → confirmada → preparando → lista → entregada
   └──────────────────────────────────────► cancelada
```

---

### SLIDE 16 — TABLA: CUSTOMERS (FIDELIZACIÓN)

**Título:** `CUSTOMERS` — Inteligencia de Clientes

**Card de columnas:**

| Columna | Detalle |
|---|---|
| `name` | Nombre del cliente |
| `email`, `phone` | Contacto |
| `total_orders` | Órdenes acumuladas |
| `total_spent` | Gasto total histórico |
| `last_visit` | Última visita |
| `status` | **Nuevo** / **Frecuente** / **VIP** |

**Lógica de clasificación automática:**
> - `total_orders >= 10` → VIP
> - `total_orders >= 3` → Frecuente
> - Primera visita → Nuevo

---

### SLIDE 17 — RESUMEN TÉCNICO DE LA BASE DE DATOS

**Título:** Base de Datos en Números

**Grid de métricas (cards grandes con número destacado):**

| Métrica | Valor |
|---|---|
| Tablas totales | **12** |
| Identity Columns (PK automáticas) | **12 / 12** |
| CHECK Constraints | **4** |
| Índices personalizados | **9** |
| Índices únicos (UNIQUE) | **3** |
| Foreign Keys | **18+** |
| Jobs programados (DBMS_SCHEDULER) | **1** (cada hora) |
| Tablas de seguridad JWT | **2** |
| Tablas con aislamiento multi-tenant | **12 / 12** |
| Motor de BD | **Oracle XE / 19c+** |

---

### SLIDE 18 — CIERRE / CONCLUSIÓN

**Título:** Rivelis — Tecnología que impulsa restaurantes

**Frase central (grande, gradiente):**
> "Una base de datos sólida es la diferencia entre un sistema que funciona
> y un sistema en el que confías."

**3 columnas finales:**

**✅ Integridad garantizada**
> CHECK constraints, UNIQUE indexes y FK aseguran que ningún dato inválido entre al sistema.

**🔐 Seguridad de nivel enterprise**
> JWT con RTR, token blacklist, bcrypt PIN, multi-tenant isolation y pessimistic locking.

**⚡ Rendimiento optimizado**
> Índices compuestos, Oracle Identity Columns y DBMS_SCHEDULER automático.

**Logo Rivelis centrado abajo + tagline:**
> *"Inteligencia que impulsa tu restaurante"*

---

## 📐 NOTAS FINALES PARA CANVA

- **Formato sugerido:** 16:9 (presentación estándar) o 1920×1080 px
- **Número de slides:** 18 diapositivas
- **Elementos decorativos sugeridos:** líneas de circuito, hexágonos de fondo, partículas sutiles
- **Íconos sugeridos:** usar íconos de Flaticon o Phosphor Icons (estilo outline)
- **Animaciones:** entrada desde abajo para cards, fade-in para diagramas
- **Consistencia:** mantener los mismos colores de acento por dominio en TODO el deck
  - Azul `#2563EB` = núcleo / sistema
  - Naranja `#F97316` = ventas / operación
  - Violeta `#8B5CF6` = seguridad / tokens
  - Verde `#10B981` = finanzas / inventario
