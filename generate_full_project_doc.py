from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

def create_document():
    doc = Document()
    
    # Title
    title = doc.add_heading('Documentación Completa del Proyecto: Rivelis', 0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    
    # 1. Descripción General del Proyecto
    doc.add_heading('1. Descripción General del Proyecto', level=1)
    doc.add_paragraph(
        "Rivelis es un SaaS de gestión de restaurantes multi-inquilino (multi-tenant) con un backend en FastAPI (Python) "
        "y un frontend en React. Está dirigido a propietarios de restaurantes que gestionan una o varias ubicaciones, "
        "con control de acceso basado en roles para gerentes, cajeros, meseros y personal de cocina."
    )
    
    # 2. Arquitectura y Stack Tecnológico
    doc.add_heading('2. Arquitectura y Stack Tecnológico', level=1)
    table = doc.add_table(rows=1, cols=2)
    table.style = 'Table Grid'
    hdr_cells = table.rows[0].cells
    hdr_cells[0].text = 'Capa'
    hdr_cells[1].text = 'Tecnología'
    
    tech_stack = [
        ("API", "FastAPI + Pydantic v2"),
        ("ORM", "SQLAlchemy 2.0 (async)"),
        ("Base de Datos", "Oracle (oracledb thin driver — sin Instant Client)"),
        ("Caché", "Redis"),
        ("Autenticación", "JWT HS256 + rotación de refresh token (RTR)"),
        ("Tiempo Real", "WebSocket (autenticado por JWT, por restaurante)"),
        ("Frontend", "React 19 + Vite, Zustand, Recharts, Axios"),
        ("Despliegue", "Docker multi-stage, Gunicorn + Uvicorn (4 workers)")
    ]
    for layer, tech in tech_stack:
        row_cells = table.add_row().cells
        row_cells[0].text = layer
        row_cells[1].text = tech

    # 3. Separación de Capas en Backend
    doc.add_heading('3. Separación de Capas en Backend', level=1)
    doc.add_paragraph("routers/: Límite HTTP/WebSocket, guardias de autenticación, parseo de solicitudes.")
    doc.add_paragraph("services/: Lógica de negocio (sale_service, product_service, sales_analytics_service).")
    doc.add_paragraph("models/: Modelos ORM de SQLAlchemy.")
    doc.add_paragraph("schemas/: Validación de entrada/salida de Pydantic.")
    doc.add_paragraph("core/: Transversal: JWT, middleware, gestor WebSocket, política de inquilinos (tenant).")
    doc.add_paragraph("db/: Sesión de Oracle + pool de conexiones.")
    doc.add_paragraph("Aislamiento de Inquilinos (Tenant): Todas las consultas de base de datos se filtran por restaurant_id. Las dependencias require_employee / require_manager imponen el aislamiento de inquilinos a nivel de router.")

    # 4. Autenticación y Roles
    doc.add_heading('4. Autenticación y Roles', level=1)
    doc.add_paragraph("Propietario (admin): Se registra -> restaurante autocreado; tiene acceso al dashboard multi-ubicación (/owner/kpi).", style='List Bullet')
    doc.add_paragraph("Gerente / Empleado / Cajero / Cocina: Limitado a un solo restaurante; usan JWT de /auth/login.", style='List Bullet')
    doc.add_paragraph("Personal (mesero/cocina): Inicio de sesión basado en PIN vía /staff/pin-login, sin contraseña. Token de corta duración.", style='List Bullet')
    doc.add_paragraph("La rotación de token de actualización (RTR) está activa: un token usado se revoca inmediatamente; los intentos de repetición se detectan y desencadenan el cierre completo de la sesión.", style='List Bullet')

    # 5. Patrones Específicos de Oracle
    doc.add_heading('5. Patrones Específicos de Oracle', level=1)
    doc.add_paragraph("Stock Dinámico: El stock nunca se almacena directamente en los productos. Se calcula dinámicamente mediante la función Oracle FN_CALCULAR_STOCK_DISPONIBLE a partir de las cantidades de ingredientes y el consumo de recetas.", style='List Bullet')
    doc.add_paragraph("Vistas: Las vistas (VW_INVENTARIO, VW_VENTAS_DEL_DIA, VW_OWNER_DASHBOARD, etc.) envuelven agregaciones complejas de múltiples joins.", style='List Bullet')
    doc.add_paragraph("Paquetes PL/SQL: Paquetes (PKG_VENTAS, PKG_CAJA, PKG_INVENTARIO, PKG_OWNER) manejan operaciones transaccionales.", style='List Bullet')
    doc.add_paragraph("Bloqueo Pesimista: Uso de SELECT ... FOR UPDATE al modificar stock o abrir/cerrar sesiones de caja.", style='List Bullet')

    # 6. Enrutamiento y Estado del Frontend
    doc.add_heading('6. Frontend: Enrutamiento y Estado', level=1)
    doc.add_paragraph("App.jsx utiliza React Router v7. Las rutas protegidas están envueltas por ProtectedRoute.jsx (comprueba el JWT).")
    doc.add_paragraph("Mapeo de Rutas Clave:", style='List Bullet')
    doc.add_paragraph("Dashboard.jsx -> GET /owner/kpi + GET /sales/summary", style='List Bullet 2')
    doc.add_paragraph("Sales.jsx / WaiterPOS.jsx -> POST /sales/, POST /sales/cash/open|close", style='List Bullet 2')
    doc.add_paragraph("Kitchen.jsx -> WebSocket /ws/{restaurant_id}?token=...", style='List Bullet 2')
    doc.add_paragraph("Products.jsx -> GET|POST|PATCH|DELETE /products/", style='List Bullet 2')
    doc.add_paragraph("Ingredients.jsx -> GET|POST|PATCH /ingredients/ + endpoints de recetas", style='List Bullet 2')
    doc.add_paragraph("Analytics.jsx -> GET /reports/", style='List Bullet 2')
    
    doc.add_paragraph("Manejo de API: api/api.js es la única instancia de Axios; maneja 401 -> actualizar token -> reintentar de forma transparente.")
    doc.add_paragraph("WebSockets: useWebSocket.js gestiona el ciclo de vida del WebSocket con reconexión exponencial. El token debe pasarse como parámetro de consulta (no como cabecera).")

    # 7. Flujo en Tiempo Real
    doc.add_heading('7. Flujo en Tiempo Real', level=1)
    doc.add_paragraph("Cuando se crea una venta, sale_service.py llama a websocket_manager.broadcast(restaurant_id, payload). La página de Cocina escucha y actualiza su cola de pedidos sin hacer polling continuo.")

    # 8. Notas de Seguridad
    doc.add_heading('8. Seguridad', level=1)
    doc.add_paragraph("La canalización CI ejecuta Bandit (SAST), Safety (SCA), Gitleaks (escaneo de secretos) y Trivy (escaneo de contenedores) en cada push.", style='List Bullet')
    doc.add_paragraph("El contenedor Docker de producción se ejecuta sin privilegios de root (fastapiuser) con un sistema de archivos de solo lectura.", style='List Bullet')
    doc.add_paragraph("La limitación de velocidad (Rate limiting) se aplica globalmente por IP en security_middleware.py.", style='List Bullet')
    doc.add_paragraph("secure_logger.py limpia la información de identificación personal (PII) de todas las salidas de registro.", style='List Bullet')
    
    output_path = r'c:\Users\Fahida\Desktop\Rivelis\Documentacion_Completa_Rivelis.docx'
    doc.save(output_path)
    print(f"Document created successfully at {output_path}")

create_document()
