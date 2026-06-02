import os
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH

def create_context_doc():
    doc = Document()
    
    # Título principal
    title = doc.add_heading('Contexto General del Proyecto: Rivelis', 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    
    subtitle = doc.add_paragraph('Rivelis: Restaurant Intelligence System', style='Subtitle')
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    
    doc.add_paragraph('Sistema de gestión integral para restaurantes con Oracle Database, FastAPI y React.\n')
    
    # 1. Identidad Visual y Diseño
    doc.add_heading('1. Identidad Visual y Diseño (UI/UX)', level=1)
    
    doc.add_heading('Paleta de Colores', level=2)
    colors = [
        ('Fondo principal', '#0A0F1E', 'Azul noche profundo'),
        ('Fondo secundario / cards', '#111827', 'Gris carbón oscuro'),
        ('Acento primario', '#2563EB', 'Azul eléctrico'),
        ('Acento secundario', '#F97316', 'Naranja vibrante'),
        ('Acento terciario', '#8B5CF6', 'Violeta'),
        ('Texto principal', '#F1F5F9', 'Blanco suave'),
        ('Texto secundario', '#94A3B8', 'Gris claro'),
        ('Verde éxito', '#10B981', 'Verde'),
        ('Rojo alerta', '#EF4444', 'Rojo')
    ]
    
    table = doc.add_table(rows=1, cols=3)
    table.style = 'Table Grid'
    hdr_cells = table.rows[0].cells
    hdr_cells[0].text = 'Elemento'
    hdr_cells[1].text = 'Código HEX'
    hdr_cells[2].text = 'Descripción'
    
    for item, hex_code, desc in colors:
        row_cells = table.add_row().cells
        row_cells[0].text = item
        row_cells[1].text = hex_code
        row_cells[2].text = desc

    doc.add_heading('Tipografía', level=2)
    doc.add_paragraph('• Títulos: Outfit Bold o Space Grotesk Bold (Tamaño 40-52 px)')
    doc.add_paragraph('• Subtítulos: Outfit SemiBold (Tamaño 24-32 px)')
    doc.add_paragraph('• Cuerpo / listas: Inter Regular/Medium (Tamaño 16-20 px)')
    doc.add_paragraph('• Código / SQL: JetBrains Mono o Fira Code')

    doc.add_heading('Estilo Visual', level=2)
    doc.add_paragraph('• Glassmorphism en cards (fondos semitransparentes, bordes suaves, sombras azules).')
    doc.add_paragraph('• Gradientes en títulos (Azul a Violeta).')
    doc.add_paragraph('• Íconos estilo outline / line art, monocromáticos en azul o naranja.')
    doc.add_paragraph('• Badges/pills para tecnologías con fondo oscuro, borde de color y texto pequeño.')
    
    # 2. Arquitectura del Proyecto
    doc.add_heading('2. Arquitectura del Proyecto y Stack Tecnológico', level=1)
    
    doc.add_paragraph('Rivelis es un SaaS multi-tenant de gestión de restaurantes. Diseñado para dueños que manejan uno o múltiples locales, con acceso basado en roles para gerentes, cajeros, meseros y personal de cocina.')
    
    doc.add_heading('Stack Tecnológico', level=2)
    tech_stack = [
        ('Frontend', 'React 19 + Vite, Zustand, Recharts, Axios, WebSockets'),
        ('Backend API', 'FastAPI + Pydantic v2 (Python)'),
        ('ORM', 'SQLAlchemy 2.0 (async)'),
        ('Base de Datos', 'Oracle XE / 19c+ (oracledb thin driver)'),
        ('Caché', 'Redis'),
        ('Autenticación', 'JWT HS256 + Refresh Token Rotation (RTR)'),
        ('Despliegue', 'Docker multi-stage, Gunicorn + Uvicorn')
    ]
    
    table2 = doc.add_table(rows=1, cols=2)
    table2.style = 'Table Grid'
    hdr2 = table2.rows[0].cells
    hdr2[0].text = 'Capa'
    hdr2[1].text = 'Tecnología'
    for layer, tech in tech_stack:
        row = table2.add_row().cells
        row[0].text = layer
        row[1].text = tech

    doc.add_heading('Lógica y Seguridad', level=2)
    doc.add_paragraph('• Multi-Tenant: Aislamiento estricto por "restaurant_id" en la base de datos, backend y WebSockets. Cada sucursal opera de forma independiente pero consolidada para el dueño.')
    doc.add_paragraph('• Autenticación por Roles: Owner, Manager, Empleado. Los meseros y el personal de cocina utilizan login por PIN.')
    doc.add_paragraph('• Tiempo Real (WebSockets): El backend (FastAPI) emite eventos para actualizar en tiempo real el Monitor KDS (Kitchen Display System) y las pantallas de los meseros sin necesidad de recargar.')

    # 3. Base de Datos (Oracle)
    doc.add_heading('3. Arquitectura de Base de Datos (Oracle)', level=1)
    
    doc.add_paragraph('Rivelis aprovecha funcionalidades avanzadas de Oracle para garantizar integridad, concurrencia y seguridad:')
    doc.add_paragraph('• Identity Columns: 12 tablas usan `NUMBER GENERATED ALWAYS AS IDENTITY` para generar llaves primarias sin sequences manuales.')
    doc.add_paragraph('• CHECK Constraints: Para garantizar la integridad de estados (ej. métodos de pago válidos: cash, card, transfer).')
    doc.add_paragraph('• Pessimistic Locking (SELECT FOR UPDATE): Bloqueo a nivel de fila durante la venta para evitar race conditions y garantizar consistencia del stock ante concurrencia.')
    doc.add_paragraph('• DBMS_SCHEDULER: Tareas automatizadas programadas para limpieza de tokens expirados.')
    doc.add_paragraph('• Índices compuestos y Materialized Views para reportes analíticos rápidos.')
    
    doc.add_heading('Módulos de la Base de Datos', level=2)
    doc.add_paragraph('1. Núcleo: `restaurants` (entidad tenant raíz) y `users` (Dueños).')
    doc.add_paragraph('2. Ventas: `sales` (órdenes), `sale_details` (líneas de pedido), `sale_payments` (pagos mixtos) y `cash_sessions` (apertura y cierre de caja).')
    doc.add_paragraph('3. Personas: `staff` (empleados con PIN cifrado vía Bcrypt) y `customers` (fidelización, categorización en VIP, frecuente, nuevo).')
    doc.add_paragraph('4. Finanzas e Inventario: Gestión avanzada de `ingredients`, `recipe_items` y `inventory_alerts`. El stock se descuenta basado en recetas e ingredientes reales (gramos, litros) para calcular márgenes de ganancia (`cost_price`).')
    doc.add_paragraph('5. Seguridad: `refresh_tokens` (genealogía e historial) y `token_blacklist` (detección de replay attacks).')

    doc.add_heading('4. Propuesta de Valor y Experiencia de Usuario', level=1)
    doc.add_paragraph('• Meseros: Portal ultra rápido en dispositivo móvil, pedidos en tiempo real con solo usar su PIN.')
    doc.add_paragraph('• Cocina: Recepción de comandas al instante vía WebSockets con alertas y flujos de estado (creada -> preparando -> lista).')
    doc.add_paragraph('• Dueños: Dashboard general y consolidado de múltiples locales (Módulo PKG_OWNER), control total sobre la rentabilidad por plato, visualización de ventas diarias, y gestión segura a través del sistema Enterprise.')
    
    desktop_path = os.path.join(os.path.expanduser('~'), 'Desktop', 'Contexto_Proyecto_Rivelis.docx')
    doc.save(desktop_path)
    print(f"Documento guardado exitosamente en: {desktop_path}")

if __name__ == '__main__':
    create_context_doc()
