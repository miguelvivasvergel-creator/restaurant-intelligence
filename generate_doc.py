from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

def create_document():
    doc = Document()
    
    # Title
    title = doc.add_heading('Documentación Técnica: Base de Datos Oracle - Proyecto Rivelys', 0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    
    # Section 1: General Description
    doc.add_heading('1. Descripción General del Proyecto', level=1)
    doc.add_paragraph(
        "Rivelys es una plataforma de inteligencia y gestión integral para restaurantes. "
        "Su base de datos está diseñada en Oracle Database para garantizar alta disponibilidad, "
        "integridad transaccional y seguridad robusta. La base de datos centraliza la gestión de "
        "ventas, inventario, personal, cajas y auditoría, sirviendo como la fuente única de verdad "
        "para la toma de decisiones en tiempo real del negocio."
    )
    
    # Section 2: Tablas
    doc.add_heading('2. Diccionario de Datos (12 Tablas)', level=1)
    doc.add_paragraph("A continuación se detallan las 12 tablas operativas, sus columnas, relaciones (Foreign Keys) y su justificación/uso específico dentro de la lógica del backend FastAPI.")
    
    tablas = {
        "users": {
            "columns": [
                ("id", "INTEGER", "Identificador único autoincremental"),
                ("username", "VARCHAR2(100)", "Nombre de usuario (único)"),
                ("email", "VARCHAR2(150)", "Correo electrónico (único)"),
                ("hashed_password", "VARCHAR2(255)", "Contraseña encriptada con Bcrypt"),
                ("role", "VARCHAR2(20)", "Rol del usuario (admin, superadmin)"),
                ("restaurant_id", "INTEGER", "FK opcional si pertenece a una sucursal específica")
            ],
            "relations": "1:N con restaurants (owner), sales, cash_sessions, expenses.",
            "usage": "Se utiliza en el router de autenticación (auth_service.py) para validar el ingreso de los administradores y dueños. Es el nivel más alto de la jerarquía de Tenant."
        },
        "restaurants": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("owner_id", "INTEGER", "FK a users.id (Propietario)"),
                ("name", "VARCHAR2(255)", "Nombre comercial"),
                ("email", "VARCHAR2(255)", "Correo del establecimiento"),
                ("phone", "VARCHAR2(50)", "Teléfono"),
                ("waiter_pin", "VARCHAR2(10)", "PIN de acceso rápido"),
                ("active", "BOOLEAN", "Estado operativo")
            ],
            "relations": "1:N con users, products, sales, cash_sessions, customers, staff, expenses.",
            "usage": "Es la piedra angular de la arquitectura Multi-Tenant del backend. En CADA endpoint (ej. listado de ventas o productos), el backend filtra la data inyectando automáticamente el 'restaurant_id' para garantizar el aislamiento de la información entre distintos restaurantes."
        },
        "staff": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("name", "VARCHAR2(150)", "Nombre completo"),
                ("role", "VARCHAR2(50)", "Rol (Mesero, Cajero, etc.)"),
                ("pin_hash", "VARCHAR2(255)", "PIN hasheado (Bcrypt)"),
                ("salary", "FLOAT", "Salario")
            ],
            "relations": "N:1 con restaurants. 1:N con sales, cash_sessions.",
            "usage": "Permite un login ultra rápido en los puntos de venta (POS) usando un teclado numérico (PIN). El backend compara el PIN físico contra el pin_hash usando algoritmos seguros contra timing-attacks en auth_service.py."
        },
        "products": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("name", "VARCHAR2(100)", "Nombre del producto"),
                ("category", "VARCHAR2(50)", "Categoría de menú"),
                ("price", "FLOAT", "Precio de venta"),
                ("stock", "INTEGER", "Existencia actual"),
                ("min_stock", "INTEGER", "Stock de reorden")
            ],
            "relations": "N:1 con restaurants. 1:N con sale_details.",
            "usage": "Es consultado constantemente por los meseros al tomar órdenes para verificar disponibilidad. El backend (routers de ventas) interactúa indirectamente con el stock a través de Triggers que descuentan unidades al vender."
        },
        "sales": {
            "columns": [
                ("id", "INTEGER", "Identificador único de la factura"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("cash_session_id", "INTEGER", "FK a cash_sessions.id"),
                ("staff_id", "INTEGER", "FK a staff.id (quien atendió)"),
                ("invoice_number", "VARCHAR2(50)", "Número de recibo"),
                ("status", "VARCHAR2(20)", "creada, confirmada, cancelada"),
                ("total", "FLOAT", "Total a cobrar")
            ],
            "relations": "N:1 con restaurants, cash_sessions, staff. 1:N con sale_details, sale_payments.",
            "usage": "Tabla maestra de facturación. Usada masivamente en /sales/create y endpoints de reportes diarios. Actúa como cabecera transaccional y bloquea el flujo si la caja no está abierta."
        },
        "sale_details": {
            "columns": [
                ("id", "INTEGER", "Identificador único de la línea"),
                ("sale_id", "INTEGER", "FK a sales.id"),
                ("product_id", "INTEGER", "FK a products.id"),
                ("quantity", "INTEGER", "Cantidad vendida"),
                ("unit_price", "FLOAT", "Precio congelado al momento de venta"),
                ("line_total", "FLOAT", "quantity * unit_price")
            ],
            "relations": "N:1 con sales y products.",
            "usage": "Invocada al confirmar una orden. SQLAlchemy la procesa en cascada junto con 'sales'. Es la tabla que, al recibir un INSERT, dispara el trigger TRG_ACTUALIZAR_STOCK de Oracle."
        },
        "cash_sessions": {
            "columns": [
                ("id", "INTEGER", "Identificador de la sesión de caja"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("staff_id", "INTEGER", "FK al cajero (staff)"),
                ("opening_amount", "FLOAT", "Dinero base al abrir"),
                ("closing_amount", "FLOAT", "Dinero reportado al cerrar"),
                ("status", "VARCHAR2(20)", "Estado (open, closed)")
            ],
            "relations": "N:1 con restaurants, staff. 1:N con sales.",
            "usage": "Crucial para la trazabilidad de efectivo. El backend exige que exista una caja 'open' vinculada a un empleado antes de permitir registrar cualquier venta en efectivo."
        },
        "sale_payments": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("sale_id", "INTEGER", "FK a sales.id"),
                ("payment_method", "VARCHAR2(20)", "Método (cash, card, nequi)"),
                ("amount", "FLOAT", "Monto parcial o total de la factura")
            ],
            "relations": "N:1 con sales.",
            "usage": "Resuelve la lógica de 'pagos divididos'. Un cliente puede pagar una sola factura (sale_id) usando 50% en tarjeta y 50% en efectivo, registrándose como dos filas separadas acá."
        },
        "customers": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("name", "VARCHAR2(150)", "Nombre del cliente"),
                ("phone", "VARCHAR2(50)", "Teléfono o Whatsapp"),
                ("total_orders", "INTEGER", "Acumulado de visitas"),
                ("total_spent", "FLOAT", "Total dinero gastado")
            ],
            "relations": "N:1 con restaurants.",
            "usage": "Se usa en el módulo CRM del backend. Los triggers y webhooks del backend actualizan 'total_orders' y 'total_spent' automáticamente, permitiendo clasificar al cliente como VIP o Nuevo."
        },
        "expenses": {
            "columns": [
                ("id", "INTEGER", "Identificador único del gasto"),
                ("restaurant_id", "INTEGER", "FK a restaurants.id"),
                ("staff_id", "INTEGER", "FK a staff.id (quien reporta)"),
                ("category", "VARCHAR2(50)", "Nomina, Insumos, Servicios"),
                ("amount", "FLOAT", "Monto de salida de dinero")
            ],
            "relations": "N:1 con restaurants, staff.",
            "usage": "Permite registrar las salidas de flujo de caja (pagar a proveedores, compra de vegetales de emergencia). El backend descuenta esto de las métricas de ingreso bruto diario para dar la ganancia neta."
        },
        "refresh_tokens": {
            "columns": [
                ("id", "INTEGER", "Identificador único"),
                ("token_jti_hash", "VARCHAR2(64)", "Firma unívoca SHA-256"),
                ("refresh_token_hash", "VARCHAR2(64)", "Firma del token"),
                ("user_id", "INTEGER", "FK a users.id"),
                ("parent_jti_hash", "VARCHAR2(64)", "Rastreo de Replay Attacks"),
                ("revoked", "BOOLEAN", "Estado de revocación")
            ],
            "relations": "N:1 con users, staff, restaurants.",
            "usage": "La tabla más crítica de seguridad JWT (auth_service.py). Implementa Rotación de Refresh Tokens (RTR). El backend busca en esta tabla al recibir una petición a /auth/refresh para garantizar que la sesión no haya sido robada o falsificada."
        },
        "revoked_tokens": {
            "columns": [
                ("jti_hash", "VARCHAR2(64)", "Hash del Access Token anulado (PK)"),
                ("expires_at", "TIMESTAMP", "Fecha en que se purgará"),
                ("revoked_at", "TIMESTAMP", "Cuándo se revocó"),
                ("reason", "VARCHAR2(255)", "Motivo del bloqueo")
            ],
            "relations": "Sin relaciones foráneas (Standalone log).",
            "usage": "Blacklist de tokens en tiempo real. En cada petición protegida, el core/security.py de FastAPI revisa si el Access Token está acá. Si es así, lanza un 401 Unauthorized inmediatamente. Muy útil para cierres de sesión remotos (Logout verdadero)."
        }
    }
    
    for tabla, data in tablas.items():
        doc.add_heading(f"Tabla: {tabla.upper()}", level=2)
        
        # Relaciones y Uso
        p = doc.add_paragraph()
        p.add_run("Relaciones: ").bold = True
        p.add_run(data['relations'] + "\n")
        p.add_run("Uso en el Backend: ").bold = True
        p.add_run(data['usage'])
        
        table = doc.add_table(rows=1, cols=3)
        table.style = 'Table Grid'
        hdr_cells = table.rows[0].cells
        hdr_cells[0].text = 'Columna'
        hdr_cells[1].text = 'Tipo de Dato'
        hdr_cells[2].text = 'Descripción'
        for col, tipo, desc in data['columns']:
            row_cells = table.add_row().cells
            row_cells[0].text = col
            row_cells[1].text = tipo
            row_cells[2].text = desc

    # Section 3: Connection Backend-DB
    doc.add_heading('3. Conexión Backend - Base de Datos', level=1)
    doc.add_paragraph(
        "Tecnología: El backend está desarrollado en Python utilizando el framework FastAPI. La conexión a Oracle "
        "se realiza mediante SQLAlchemy (ORM) y el driver 'oracledb' en modo 'Thin', lo cual no requiere instalar el "
        "cliente de Oracle instantáneo, facilitando la escalabilidad y despliegue en contenedores."
    )
    doc.add_paragraph("Archivo de Conexión: app/db/session.py y app/core/config.py")
    doc.add_paragraph("Variables de Entorno (.env):")
    doc.add_paragraph(
        "DATABASE_URL=oracle+oracledb://usuario:password@host:puerto/servicio\n"
        "SECRET_KEY=clave_secreta_jwt\n"
        "REDIS_URL=redis://localhost:6379/0"
    )

    # Section 4: Connection Frontend-Backend
    doc.add_heading('4. Conexión Frontend - Backend', level=1)
    doc.add_paragraph(
        "El frontend, construido en React con Vite, se comunica de forma asíncrona con el backend a través de una API RESTful. "
        "Las llamadas se realizan utilizando Axios, donde se han configurado interceptores de peticiones y respuestas para inyectar "
        "automáticamente los tokens JWT y gestionar de forma transparente la rotación de tokens (RTR). Endpoints principales:"
    )
    doc.add_paragraph(
        "- POST /auth/login: Autenticación segura de administradores.\n"
        "- POST /auth/staff-login: Autenticación de empleados verificando su PIN hasheado (Bcrypt) para mitigar timing-attacks.\n"
        "- GET /sales/daily: Endpoint consumido para mostrar la gráfica de ventas en el panel de métricas.\n"
        "- POST /sales/create: Endpoint transaccional central que registra la orden y detona toda la lógica comercial.\n"
        "- GET /products/inventory: Punto de acceso al inventario para mostrar disponibilidad en la interfaz de meseros."
    )

    # Section 5: CHECK Constraints
    doc.add_heading('5. CHECK Constraints', level=1)
    doc.add_paragraph(
        "Las restricciones a nivel de base de datos son la última línea de defensa para garantizar que los datos cumplan "
        "con las reglas de negocio estrictas, independientemente de la lógica en el backend:"
    )
    constraints = [
        ("chk_product_stock", "stock >= 0", "Valida que no existan existencias negativas en el inventario."),
        ("chk_product_price", "price >= 0", "Asegura que no se puedan crear o actualizar platillos con precios negativos."),
        ("chk_sale_status", "status IN ('creada', 'confirmada', 'preparando', 'lista', 'entregada', 'cancelada')", "Impide que una venta tenga un estado no contemplado en la operación normal."),
        ("chk_sale_payment", "payment_method IN ('cash', 'card', 'transfer', 'nequi', 'daviplata')", "Restringe las opciones de pago a los proveedores de recaudo autorizados."),
        ("chk_staff_role", "role IN ('Mesero', 'Cajero', 'Cocina', 'Domicilio', 'Admin')", "Garantiza la consistencia en el control de acceso basado en roles (RBAC).")
    ]
    for name, cond, desc in constraints:
        doc.add_paragraph(f"• {name}: {cond} -> {desc}")

    # Section 6: Índices
    doc.add_heading('6. Índices', level=1)
    doc.add_paragraph(
        "Para garantizar tiempos de respuesta menores a 200ms en el dashboard analítico, se implementaron índices "
        "estratégicos que mitigan los escaneos de tabla completa (Full Table Scans):"
    )
    doc.add_paragraph("• idx_sales_restaurant_date (restaurant_id, created_at): Creado para optimizar radicalmente las agrupaciones de ventas diarias por sucursal.")
    doc.add_paragraph("• idx_cash_sessions_restaurant_status: Acelera las búsquedas de la sesión de caja 'open' actual de un restaurante, que se consulta frecuentemente durante el cobro.")
    doc.add_paragraph("• idx_sale_details_sale_id: Crucial para optimizar los JOINs entre la cabecera de venta y sus líneas de detalle.")

    # Section 7: Triggers
    doc.add_heading('7. Triggers', level=1)
    doc.add_paragraph("Los disparadores implementados reaccionan en tiempo real a los eventos DML para mantener la integridad operativa:")
    doc.add_paragraph(
        "1. TRG_ACTUALIZAR_STOCK (AFTER INSERT ON sale_details): \n"
        "Al ingresar un nuevo registro en el detalle de una venta, este trigger busca el producto correspondiente en la tabla 'products' y "
        "descuenta la cantidad vendida del campo 'stock'. Funciona en sincronía con la constraint de stock para prevenir sobreventas."
    )
    doc.add_paragraph(
        "2. TRG_REVERTIR_STOCK (AFTER UPDATE ON sales): \n"
        "Se dispara cuando la columna 'status' de una venta se actualiza a 'cancelada'. Su función es recorrer las líneas de la venta en 'sale_details' "
        "y sumar las cantidades de vuelta a la columna 'stock' de 'products', asegurando que la mercancía retorne al inventario."
    )
    doc.add_paragraph(
        "3. TRG_AUDITORIA_VENTAS (AFTER UPDATE ON sales): \n"
        "Trigger de seguimiento que, ante cualquier modificación en el total o estado de una factura, inserta un registro inmutable "
        "en la tabla de historial de auditoría, capturando el ID de la venta, el valor anterior, el nuevo valor, la fecha (SYSDATE) y el usuario activo."
    )
    doc.add_paragraph(
        "4. TRG_ALERTA_INVENTARIO (AFTER UPDATE OF stock ON products): \n"
        "Trigger de notificación preventiva. Observa específicamente la columna 'stock'. Si luego de un UPDATE, el valor es igual o inferior al "
        "'min_stock', inserta un evento de alerta en una tabla de notificaciones para que el frontend despliegue un aviso visual de 'Reabastecer'."
    )

    # Section 8: Functions
    doc.add_heading('8. Functions', level=1)
    doc.add_paragraph("Funciones PL/SQL utilizadas para abstraer cálculos complejos en el motor de base de datos:")
    doc.add_paragraph(
        "1. FN_CALCULAR_TOTAL_CAJA(p_session_id NUMBER) RETURN NUMBER: \n"
        "Recibe el identificador de una sesión de caja. Consulta todas las ventas con payment_method='cash' asociadas a esa caja y las suma. "
        "Retorna el valor matemático exacto que debería haber en el cajón de dinero."
    )
    doc.add_paragraph(
        "2. FN_ESTADO_INVENTARIO(p_product_id NUMBER) RETURN VARCHAR2: \n"
        "Recibe un ID de producto, compara el stock actual con el min_stock y retorna una cadena ('OK', 'ALERTA', 'CRITICO')."
    )
    doc.add_paragraph(
        "3. FN_VENTAS_MES_ACTUAL(p_restaurant_id NUMBER) RETURN NUMBER: \n"
        "Extrae y suma el total de ventas (con estado finalizado) que pertenecen al restaurante especificado en el mes en curso."
    )

    # Section 9: Procedures
    doc.add_heading('9. Procedures', level=1)
    doc.add_paragraph("Procedimientos que encapsulan flujos de trabajo de múltiples pasos con transaccionalidad asegurada:")
    doc.add_paragraph(
        "1. SP_CERRAR_CAJA(p_session_id IN NUMBER, p_closing_amount IN NUMBER, p_status OUT VARCHAR2): \n"
        "Lógica: Invoca a FN_CALCULAR_TOTAL_CAJA para obtener el total teórico. Compara este valor con el conteo físico. "
        "Calcula la diferencia, actualiza cash_sessions y registra auditoría. Devuelve 'EXITO' o 'ERROR'."
    )
    doc.add_paragraph(
        "2. SP_PROCESAR_DEVOLUCION(p_sale_id IN NUMBER, p_reason IN VARCHAR2): \n"
        "Lógica: Inicia un bloque transaccional. Actualiza el status de la factura a 'cancelada' (lo que dispara el TRG_REVERTIR_STOCK). "
        "Inserta en la tabla de auditoría/excepciones el motivo de la anulación."
    )
    doc.add_paragraph(
        "3. SP_GENERAR_CORTE_DIARIO(p_restaurant_id IN NUMBER, p_date IN DATE): \n"
        "Lógica: Agrupa las ventas de la fecha indicada por método de pago, calcula el número de transacciones y los totales, "
        "y los vuelca en una tabla de consolidación histórica."
    )

    # Section 10: Packages
    doc.add_heading('10. Packages', level=1)
    doc.add_paragraph("La arquitectura PL/SQL se estructuró modularmente agrupando funciones y procedimientos:")
    doc.add_paragraph("• PKG_AUDITORIA: Trazabilidad y cumplimiento. Registra eventos de acceso y modificaciones de datos sensibles.")
    doc.add_paragraph("• PKG_EXCEPCIONES: Declara excepciones personalizadas estandarizadas (ej. 'Stock insuficiente' o 'Caja no abierta').")
    doc.add_paragraph("• PKG_VENTAS: Núcleo comercial. API para crear ventas, agregar ítems, calcular impuestos y aplicar descuentos.")
    doc.add_paragraph("• PKG_INVENTARIO: Paquete logístico. Entrada de mercancía, bajas automáticas por mermas y alertas de reabastecimiento.")
    doc.add_paragraph("• PKG_CAJA: Maneja la apertura de cajas, movimientos de entrada/salida y arqueo ciego al final del turno.")

    # Section 11: Vistas
    doc.add_heading('11. Vistas', level=1)
    doc.add_paragraph("Las vistas se crearon para simplificar consultas complejas del backend:")
    doc.add_paragraph("1. V_RESTAURANT_INVENTORY: Consulta el catálogo evaluando dinámicamente el stock vs min_stock mediante un CASE WHEN.")
    doc.add_paragraph("2. V_SALE_SUMMARY: LEFT JOIN entre 'sales' y 'staff' para visualizar el historial de órdenes con el nombre del empleado.")
    doc.add_paragraph("3. V_DAILY_SALES: Agrupa (GROUP BY) las ventas por día usando TRUNC(created_at) para la gráfica de barras de ventas.")
    doc.add_paragraph("4. V_STAFF_PERFORMANCE: Cruza ventas, staff y cajas para medir cuántas órdenes ha cerrado un empleado y su ticket promedio.")

    # Section 12: Flujo Completo de Venta
    doc.add_heading('12. Flujo Completo de una Venta', level=1)
    flujo = (
        "El ciclo de vida de una transacción comercial abarca todas las capas del sistema:\n\n"
        "1. Interacción en Frontend (React): El personal toma la orden desde una tablet y pulsa 'Cobrar'.\n\n"
        "2. Petición al API (Axios): Se despacha un POST hacia '/sales/create' adjuntando los ítems y el JWT en las cabeceras HTTP.\n\n"
        "3. Intercepción y Auth (FastAPI): El 'auth_service' valida que el JWT no esté revocado y confirma los permisos. \n\n"
        "4. Apertura de Transacción (SQLAlchemy): Se abre una sesión. Se inserta en 'sales' (estado 'creada') y luego en 'sale_details'.\n\n"
        "5. Validación en Base de Datos (Oracle): Oracle ejecuta las CHECK Constraints para evitar precios negativos.\n\n"
        "6. Disparo de Trigger (Oracle): Al insertar los detalles, salta el TRG_ACTUALIZAR_STOCK, que descuenta el stock. Si cae a negativo, Oracle rechaza la transacción y el backend envía HTTP 400.\n\n"
        "7. Finalización Exitosa: Si las reglas se cumplen, el backend ejecuta un COMMIT confirmando los cambios. Se retorna HTTP 201 Created y el frontend imprime la comanda."
    )
    doc.add_paragraph(flujo)

    # Use _v2.docx to avoid permission errors if the file is open
    doc.save(r'c:\Users\Fahida\Desktop\Base_de_Datos_Rivelis_v2.docx')
    print("Document created successfully at c:\\Users\\Fahida\\Desktop\\Base_de_Datos_Rivelis_v2.docx")

create_document()
