import os
import ast
import re
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

backend_dir = r"c:\Users\Fahida\Desktop\Rivelis\Backend\app"

# ==========================================
# 1. GENERADOR DE DESCRIPCIONES DE COLUMNAS
# ==========================================
def describe_column(table_name, col):
    col = col.lower()
    
    # Comunes
    if col == "id": return "Llave primaria autoincremental que identifica unívocamente el registro."
    if col == "restaurant_id": return "Llave foránea hacia RESTAURANTS. Asegura el multi-tenant (que un restaurante no vea datos de otro)."
    if col == "created_at": return "Timestamp exacto de cuando se creó el registro para auditoría temporal."
    if col == "updated_at" or col == "last_updated": return "Timestamp de la última modificación sufrida por este registro."
    if col == "active": return "Booleano para borrado lógico (Soft Delete). 1=Activo, 0=Eliminado, conservando la integridad referencial."
    if col == "notes" or col == "description": return "Campo de texto libre para observaciones adicionales o descripción del ítem."
    
    # Foráneas
    if "user_id" in col: return "Llave foránea hacia USERS (Dueño o Administrador que realizó la acción)."
    if "staff_id" in col: return "Llave foránea hacia STAFF (Empleado/Mesero/Cajero asociado)."
    if "customer_id" in col: return "Llave foránea hacia CUSTOMERS (Cliente comprador)."
    if "product_id" in col: return "Llave foránea hacia PRODUCTS (Producto del menú)."
    if "ingredient_id" in col: return "Llave foránea hacia INGREDIENTS (Materia prima)."
    if "sale_id" in col: return "Llave foránea hacia SALES (Factura/Orden de Venta principal)."
    if "cash_session_id" in col: return "Llave foránea hacia CASH_SESSIONS (Turno de caja en el que ocurrió la transacción)."
    if "delivery_service_id" in col: return "Llave foránea hacia DELIVERY_SERVICES (Empresa de mensajería asignada)."
    
    # Específicas por tabla
    if "name" in col: return "Nombre o título (ej. Nombre del cliente, plato o ingrediente)."
    if "phone" in col: return "Número de contacto telefónico o WhatsApp."
    if "email" in col: return "Correo electrónico de contacto o login."
    if "address" in col: return "Dirección física para entregas o ubicación."
    
    if "price" in col: return "Precio de venta monetario cobrado al cliente final."
    if "cost" in col: return "Costo de producción o adquisición (Valor monetario interno)."
    if "quantity" in col or "qty" in col: return "Cantidad numérica (ej. Stock en bodega, cantidad vendida, cantidad necesaria)."
    if "amount" in col: return "Monto financiero involucrado en la transacción (Pagos, Arqueos)."
    if "status" in col: return "Estado del ciclo de vida (ej. creada, confirmada, entregada, open, closed)."
    
    # Detalles técnicos críticos
    if col == "hashed_password": return "Contraseña encriptada unidireccionalmente mediante Bcrypt (Seguridad)."
    if col == "pin_hash": return "PIN de 4 dígitos del empleado encriptado (Acceso rápido de meseros)."
    if col == "invoice_number": return "Número de factura o ticket único y secuencial visible para el cliente."
    if col == "sale_type": return "Modalidad de la venta (onsite=mesa, delivery=domicilio, pickup=recoger)."
    if col == "payment_method": return "Método de pago (cash=efectivo, card=tarjeta, transfer=transferencia)."
    if col == "cost_price_snapshot": return "Costo de producción INMUTABLE guardado en el milisegundo exacto de la venta para calcular margen real sin que cambios futuros en ingredientes lo alteren."
    if col == "margin_pct_snapshot": return "Porcentaje de rentabilidad INMUTABLE guardado al momento de la venta."
    if col == "movement_type": return "Tipo de movimiento de inventario (SUMA o RESTA)."
    if col == "alert_type": return "Tipo de alerta de inventario (LOW_STOCK, OUT_OF_STOCK)."
    
    return "Atributo operativo estándar."

# ==========================================
# 2. EXTRACCIÓN DINÁMICA DE MODELOS AST
# ==========================================
def extract_all_tables_and_columns():
    models_dir = os.path.join(backend_dir, "models")
    db_schema = {}
    
    for root, _, files in os.walk(models_dir):
        for file in files:
            if file.endswith('.py') and file != "__init__.py":
                path = os.path.join(root, file)
                try:
                    with open(path, 'r', encoding='utf-8') as f:
                        content = f.read()
                    tree = ast.parse(content)
                    
                    for node in ast.walk(tree):
                        if isinstance(node, ast.ClassDef):
                            class_name = node.name
                            if class_name == "Base":
                                continue
                                
                            table_name = class_name
                            columns = []
                            
                            for item in node.body:
                                if isinstance(item, ast.Assign) and len(item.targets) == 1:
                                    target = item.targets[0]
                                    if isinstance(target, ast.Name):
                                        attr_name = target.id
                                        if attr_name == "__tablename__":
                                            try:
                                                table_name = item.value.value
                                            except:
                                                pass
                                        elif not attr_name.startswith("__"):
                                            # Es una columna o relacion
                                            columns.append(attr_name)
                                            
                            if columns:
                                db_schema[table_name.upper()] = columns
                except Exception:
                    pass
    return db_schema

# ==========================================
# 3. GENERACIÓN DEL DOCUMENTO WORD
# ==========================================
def main():
    doc = Document()
    
    title = doc.add_heading('Documentación y Mapeo Absoluto de la Base de Datos Rivelis', 0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    doc.add_paragraph("Este documento cumple con un mapeo exhaustivo y detallado, línea por línea. Incluye el Diccionario de Datos con TODAS las tablas y columnas extraídas dinámicamente del código fuente, así como la lógica, propósito y ubicación exacta en el código de todos los Paquetes, Vistas, Funciones y Triggers de PL/SQL.")
    
    # ---------------------------------------------------------
    # SECCIÓN 1: DICCIONARIO DE DATOS (TABLAS Y ATRIBUTOS)
    # ---------------------------------------------------------
    doc.add_heading('1. Diccionario de Datos Extendido (Tablas)', level=1)
    
    schema = extract_all_tables_and_columns()
    
    for table_name, columns in schema.items():
        doc.add_heading(f"Tabla: {table_name}", level=2)
        
        table = doc.add_table(rows=1, cols=2)
        table.style = 'Table Grid'
        hdr = table.rows[0].cells
        hdr[0].text = 'Columna / Atributo'
        hdr[1].text = 'Para qué sirve (Lógica y Propósito)'
        
        for col in columns:
            row = table.add_row().cells
            row[0].text = col
            row[1].text = describe_column(table_name, col)
            
        doc.add_paragraph("")
    
    doc.add_page_break()

    # ---------------------------------------------------------
    # SECCIÓN 2: LÓGICA PL/SQL Y MAPEO EXACTO (VISTAS, PAQUETES, TRIGGERS)
    # ---------------------------------------------------------
    doc.add_heading('2. Lógica PL/SQL: Vistas, Procedimientos, Funciones y Triggers', level=1)
    doc.add_paragraph("A continuación se explican TODOS los objetos mostrados en las capturas de la base de datos Oracle, junto con su propósito funcional súper detallado, y en qué archivo y LÍNEA EXACTA de código se invocan en el Backend (y por consiguiente qué partes del Frontend dependen de ellos).")

    # --- PAQUETES ---
    doc.add_heading('2.1 Paquetes (Packages) y Funciones/Procedimientos Internos', level=2)
    
    # PKG_INVENTARIO
    doc.add_heading('Paquete: PKG_INVENTARIO', level=3)
    doc.add_paragraph("Propósito y Lógica: Este paquete encapsula toda la matemática de producción del restaurante. Evita que el Backend tenga que traer miles de registros a memoria, haciendo los cálculos directamente en el motor de base de datos.", style='Intense Quote')
    doc.add_paragraph("Funciones y Mapeo Exacto:")
    doc.add_paragraph("• FN_CALCULAR_STOCK_DISPONIBLE: Mide la receta de un plato vs el stock actual de sus ingredientes y devuelve cuántos platos se pueden preparar como máximo.")
    doc.add_paragraph("  → Uso en la línea: app/routers/products.py (Línea 37) - Se usa dentro de un query 'SELECT PKG_INVENTARIO...' para enviar al frontend la cantidad máxima de platos que un cliente puede pedir.")
    doc.add_paragraph("  → Uso en la línea: app/services/whatsapp_service.py (Línea 266) - Se usa para armar el menú del bot de IA en WhatsApp, ocultando los platos que devuelvan 0 disponible.")
    doc.add_paragraph("• FN_COSTO_REAL_PLATO: Suma el costo actual de todos los ingredientes que conforman un plato.")
    doc.add_paragraph("  → Uso en la línea: app/services/sale_service.py (Líneas 295 y 750) - Se llama justo antes de guardar la factura para capturar el costo exacto del plato en el 'cost_price_snapshot', asegurando que el margen se fije en el tiempo.")
    doc.add_paragraph("  → Uso en la línea: app/services/product_service.py (Línea 71) - Se llama para recalcular y sincronizar la tabla PRODUCTS si un usuario actualiza una receta manualmente.")
    doc.add_paragraph("• FN_VERIFICAR_STOCK_INGREDIENTES: Función de seguridad que valida que haya inventario antes de descontar.")
    doc.add_paragraph("  → Uso en la línea: app/services/sale_service.py (Línea 74) - Al confirmar un carrito de compras, el backend llama esto para abortar la venta si el stock se agotó en el último segundo (concurrencia).")
    doc.add_paragraph("• PRC_DESCONTAR_INGREDIENTES / PRC_DEVOLVER_INGREDIENTES: Descuenta o devuelve inventario basándose en la receta.")
    doc.add_paragraph("  → Uso en la línea: app/services/sale_service.py (Líneas 86 y 168) - Se llama cuando una orden pasa a estado 'confirmada' para descontar la bodega, y cuando pasa a 'cancelada' para devolver el tomate y la carne al inventario físico.")
    doc.add_paragraph("• PRC_RESTOCK_INGREDIENTE: Surtido de bodega.")
    doc.add_paragraph("  → Uso en la línea: app/routers/ingredients.py (Línea 263) - Cuando el dueño ingresa una factura de proveedor, esta línea llama al procedimiento pasando el nuevo precio de compra para promediar el Costo Unitario en la tabla INGREDIENTS.")
    
    # PKG_OWNER
    doc.add_heading('Paquete: PKG_OWNER', level=3)
    doc.add_paragraph("Propósito y Lógica: Motor analítico para dueños de cadenas de restaurantes.", style='Intense Quote')
    doc.add_paragraph("Funciones y Mapeo Exacto:")
    doc.add_paragraph("• FN_TIENE_PERDIDAS_CADENA: Alerta roja de costos operacionales.")
    doc.add_paragraph("  → Uso en la línea: app/routers/owner.py (Línea 71) - El backend consulta esta función como parte del Dashboard. Si devuelve 1, React muestra un banner rojo gigante alertando al dueño que el negocio pierde plata.")
    doc.add_paragraph("• PRC_KPI_GLOBAL / PRC_COMPARAR_LOCALES / PRC_TOP_PLATOS_CADENA: Procedimientos analíticos.")
    doc.add_paragraph("  → Uso en la línea: app/routers/owner.py (Líneas 40, 148, 215) - FastAPI usa estos procedures para obtener arreglos JSON masivos que React dibuja como gráficas de barras y líneas (Recharts).")
    
    # PKG_VENTAS
    doc.add_heading('Paquete: PKG_VENTAS', level=3)
    doc.add_paragraph("Propósito y Lógica: Maneja la lógica financiera posterior a la venta.", style='Intense Quote')
    doc.add_paragraph("Funciones y Mapeo Exacto:")
    doc.add_paragraph("• PRC_REPORTE_RENTABILIDAD: Calcula el margen neto.")
    doc.add_paragraph("  → Uso en la línea: app/routers/owner.py (Línea 290) - Se invoca aquí para generar el ranking 'Estrella', 'Rentable' o 'Crítico' que ve el dueño en la pestaña de rentabilidad.")
    doc.add_paragraph("• PRC_ANALISIS_PAGOS: Resume los medios de pago.")
    doc.add_paragraph("  → Uso en la línea: app/routers/owner.py (Línea 346) - Devuelve los datos para el gráfico circular (Pie chart) que muestra qué porcentaje pagan en efectivo vs tarjeta.")

    # PKG_CAJA
    doc.add_heading('Paquete: PKG_CAJA', level=3)
    doc.add_paragraph("Propósito y Lógica: Control transaccional de turnos operativos.", style='Intense Quote')
    doc.add_paragraph("Funciones y Mapeo Exacto:")
    doc.add_paragraph("• PRC_ABRIR_CAJA / PRC_CERRAR_CAJA: Lógica que inserta en CASH_SESSIONS.")
    doc.add_paragraph("  → Uso en la línea: app/services/sale_service.py (Línea 484) - Cuando el mesero pone su base de 50mil en frontend, esta línea en el backend ejecuta el PROCEDURE de base de datos para iniciar el turno de la sucursal.")
    doc.add_paragraph("  → Uso en la línea: app/services/sale_service.py (Línea 543) - Ejecuta el cierre definitivo sumando todo lo vendido y cruzándolo contra lo que declaró el mesero.")

    # PKG_EXCEPCIONES & PKG_AUDITORIA
    doc.add_heading('Paquetes: PKG_EXCEPCIONES y PKG_AUDITORIA', level=3)
    doc.add_paragraph("Propósito y Lógica: Paquetes utilitarios. PKG_EXCEPCIONES define errores como 'E_MARGEN_NEGATIVO' (No puedes vender más barato que tu costo). PKG_AUDITORIA registra en la tabla AUDIT_LOG quién modificó precios de productos de manera maliciosa.", style='Intense Quote')
    doc.add_paragraph("  → Uso en Backend: Estos no se llaman explícitamente desde un endpoint en FastAPI; son lanzados (Raise) o invocados DENTRO de los Triggers automáticos en la base de datos.")

    # --- VISTAS ---
    doc.add_heading('2.2 Vistas de Base de Datos (Views)', level=2)
    doc.add_paragraph("Las vistas se consumen como si fueran tablas, pero consolidan uniendo muchísimos datos en tiempo real.")

    doc.add_heading('VW_INVENTARIO_ESTADO', level=3)
    doc.add_paragraph("Propósito: Procesa la semaforización. Revisa cantidad de stock vs el stock mínimo. Devuelve columnas con estados como 'AGOTADO', 'PRECAUCION', u 'OK'.", style='Intense Quote')
    doc.add_paragraph("  → Archivo Backend: app/routers/ingredients.py (Línea 103, 112)")
    doc.add_paragraph("  → Uso Frontend: src/pages/Ingredients.jsx (Pinta los colores de los ingredientes según su estado en la vista).")

    doc.add_heading('VW_OWNER_DASHBOARD', level=3)
    doc.add_paragraph("Propósito: Agrupa las ventas totales de la cadena (todos los restaurantes de un dueño) en el día actual y el mes, calculando el Ticket Promedio por orden.", style='Intense Quote')
    doc.add_paragraph("  → Archivo Backend: app/routers/owner.py (Líneas 72, 99, 109, 122)")
    doc.add_paragraph("  → Uso Frontend: src/pages/Dashboard.jsx (Panel superior numérico).")

    doc.add_heading('VW_RENTABILIDAD_PLATOS y VW_RESUMEN_CAJA', level=3)
    doc.add_paragraph("Propósito: Vistas de agregación para tablas de reportes y arqueo de turnos pasados.", style='Intense Quote')
    doc.add_paragraph("  → Archivo Backend: Estas son consumidas implicitamente por consultas SQLAlchemy en app/routers/cash.py y los procedimientos del PKG_VENTAS.")

    # --- TRIGGERS ---
    doc.add_heading('2.3 Triggers (Disparadores Automáticos)', level=2)
    doc.add_paragraph("NOTA IMPORTANTE: Los Triggers jamás tienen un 'Llamado en línea de código' en el Backend o Frontend. Son programas embebidos en el motor Oracle que reaccionan solos cuando se guarda algo. Si ves que un proceso 'sucede como por arte de magia', es culpa de un Trigger.")

    trigs = [
        ("TRG_ALERT_LOW_INGREDIENT_STOCK", "Evalúa si la cantidad de bodega cae debajo de 'min_stock_qty' y dispara una alerta automáticamente.", 
         "app/routers/ingredients.py (Línea 288) y app/services/sale_service.py (Líneas 135 y 213).", 
         "En estas líneas exactas, el backend de Python inserta un objeto 'IngredientMovement' usando SQLAlchemy (db.add(movement)). Justo al hacer db.commit(), Oracle intercepta ese INSERT e internamente en la base de datos dispara este trigger para llenar la tabla de Alertas que luego React pinta como notificaciones."),
         
        ("TRG_SYNC_PRODUCT_COST", "LÓGICA CRUCIAL: Mantiene el costo de los platos amarrado matemáticamente al costo de la materia prima.", 
         "app/routers/ingredients.py (Líneas 68, 209 y 283).", 
         "En estas líneas de FastAPI, cuando un proveedor nos vende más caro, modificamos el atributo 'cost_per_unit = data.cost_per_unit'. Oracle capta ese UPDATE al comitear, el Trigger salta invisiblemente hacia la tabla de recetas (RECIPE_ITEMS), suma todos los centavos, y actualiza por su cuenta todos los precios de costo ('cost_price') en la tabla PRODUCTS, sin que el programador de backend tenga que hacer un ciclo for masivo."),
         
        ("TRG_VALIDATE_MARGIN", "Regla de Negocio Preventiva: Aborta la venta completamente si el margen de ganancia es negativo.", 
         "app/services/sale_service.py (Líneas 421 y 759).", 
         "Aquí Python intenta crear un objeto 'SaleDetail(...)' insertando los platos de una orden de compra. Si por error humano (ej. modificaron el JSON de Frontend) el 'unit_price' es menor al costo del plato, el Trigger de Base de Datos interrumpe el commit() de SQLAlchemy devolviendo la excepción E_MARGEN_NEGATIVO."),
         
        ("TRG_AUDIT_SALES", "Guarda un registro inmutable en AUDIT_LOG especificando qué usuario anuló o cambió el estado de una factura.", 
         "app/services/sale_service.py (Líneas 675, 866 y 881).", 
         "En estas líneas ocurre la modificación: 'sale.status = status'. Al momento de que Python lanza el UPDATE hacia Oracle, el trigger se activa por debajo, tomando la foto del valor viejo (creada) y el valor nuevo (cancelada), asegurando que el administrador nunca pueda borrar un pedido sin dejar rastro de quién fue (control anti-fraude)."),
         
        ("TRG_INIT_CUSTOMER y TRG_UPDATE_CUSTOMER", "Manejan la lógica del CRM para clientes recurrentes.", 
         "app/services/sale_service.py (Línea 375) y app/routers/customers.py (Línea 125).", 
         "Cuando en la línea 375 de ventas se registra un número celular que no existía, Python manda el INSERT de un nuevo 'Customer(...)'. TRG_INIT lo inicializa en 0. Y si ya existía el cliente, una regla UPDATE desde Oracle suma +1 a 'total_orders' automáticamente sin que Python tenga que hacer la matemática.")
    ]
    for t in trigs:
        doc.add_heading(t[0], level=3)
        doc.add_paragraph(f"Lógica Interna: {t[1]}", style='Intense Quote')
        doc.add_paragraph(f"→ Línea que lo invoca: {t[2]}")
        doc.add_paragraph(f"→ Explicación Backend (Por qué se dispara): {t[3]}")

    doc.save(r'c:\Users\Fahida\Desktop\Documentacion_Final_BaseDatos_v2.docx')

if __name__ == '__main__':
    main()
