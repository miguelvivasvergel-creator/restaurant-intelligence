from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

doc = Document()

# Título
title = doc.add_heading('Documentación Completa de Objetos de Base de Datos (Oracle PL/SQL)', 0)
title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER

doc.add_paragraph(
    "Este documento detalla exactamente dónde se ejecutan todos los Triggers, Funciones, "
    "Procedimientos y Vistas en el código Backend (Python), e incluye los scripts SQL necesarios "
    "para probarlos y responder preguntas sobre la base de datos."
)

# 1. Mapeo de Ejecución en el Código
doc.add_heading('1. Mapeo de Ejecución en el Código', level=1)

# 1.1 Vistas
doc.add_heading('1.1 Vistas (Views)', level=2)
table = doc.add_table(rows=1, cols=4)
table.style = 'Table Grid'
hdr_cells = table.rows[0].cells
hdr_cells[0].text = 'Objeto de BD'
hdr_cells[1].text = 'Archivo Python donde se ejecuta'
hdr_cells[2].text = 'Línea Aprox.'
hdr_cells[3].text = 'Propósito'

data = [
    ('VW_INVENTARIO_ESTADO', 'app/routers/ingredients.py', 'Línea 96', 'Lista el inventario con semáforo inteligente de estados (OK, AGOTADO, PRECAUCION).'),
    ('VW_OWNER_DASHBOARD', 'app/routers/owner.py', 'Línea 72, 122', 'Genera las métricas principales del dashboard del dueño (ventas, costos, utilidades).'),
    ('VW_STAFF_PERFORMANCE', 'app/routers/owner.py', 'N/A (Módulo 3)', 'Genera métricas sobre la velocidad y propinas del staff.')
]

for item in data:
    row_cells = table.add_row().cells
    row_cells[0].text = item[0]
    row_cells[1].text = item[1]
    row_cells[2].text = item[2]
    row_cells[3].text = item[3]

# 1.2 Funciones
doc.add_heading('1.2 Funciones (Functions)', level=2)
table2 = doc.add_table(rows=1, cols=4)
table2.style = 'Table Grid'
hdr_cells = table2.rows[0].cells
hdr_cells[0].text = 'Objeto de BD'
hdr_cells[1].text = 'Archivo Python donde se ejecuta'
hdr_cells[2].text = 'Línea Aprox.'
hdr_cells[3].text = 'Propósito'

data2 = [
    ('FN_COSTO_REAL_PLATO', 'app/services/sale_service.py', 'Línea 277', 'Calcula el costo real de producir un plato al momento de la venta sumando su receta.'),
    ('FN_COSTO_REAL_PLATO', 'app/routers/ingredients.py', 'Línea 375, 468', 'Actualiza dinámicamente el precio del producto al cambiar la receta o precio del ingrediente.'),
    ('FN_VERIFICAR_STOCK_INGREDIENTES', 'app/services/sale_service.py', 'Línea 73', 'Valida si hay stock suficiente para crear una orden. Lanza error si no lo hay.'),
    ('FN_CALCULAR_STOCK_DISPONIBLE', 'app/routers/products.py', 'Línea 37', 'Calcula el máximo de platos que se pueden preparar con el stock actual de ingredientes.'),
    ('FN_MARGEN_GANANCIA', 'app/routers/owner.py', 'Línea 241, 304', 'Calcula el % de margen de ganancia de un producto.'),
    ('FN_TIENE_PERDIDAS_CADENA', 'app/routers/owner.py', 'Línea 71', 'Alerta si la cadena en general está operando con pérdidas financieras.')
]

for item in data2:
    row_cells = table2.add_row().cells
    row_cells[0].text = item[0]
    row_cells[1].text = item[1]
    row_cells[2].text = item[2]
    row_cells[3].text = item[3]

# 1.3 Triggers
doc.add_heading('1.3 Triggers (Disparadores)', level=2)
doc.add_paragraph("Nota: Los triggers no se llaman explícitamente en el código Python con comandos execute(). Los triggers son programas de base de datos que 'saltan' solos cuando SQLAlchemy (el ORM de Python) hace un INSERT, UPDATE o DELETE.", style='Intense Quote')

table3 = doc.add_table(rows=1, cols=3)
table3.style = 'Table Grid'
hdr_cells = table3.rows[0].cells
hdr_cells[0].text = 'Trigger'
hdr_cells[1].text = 'Cuándo y dónde se activa en Python'
hdr_cells[2].text = 'Propósito'

data3 = [
    ('TRG_DESCUENTO_STOCK', "Cuando app/services/sale_service.py hace db.add(movement) con tipo 'RESTA'.", 'Toma la resta de inventario y la refleja automáticamente en ingredients.stock_quantity.'),
    ('TRG_DEVOLUCION_STOCK', "Cuando se anula una orden (status = 'cancelada').", 'Recupera los ingredientes y los suma de vuelta al stock_quantity.'),
    ('TRG_SYNC_PRODUCT_COST', 'Cuando app/routers/ingredients.py modifica cost_per_unit.', 'Re-calcula y actualiza el campo cost_price de todos los platos que usen ese ingrediente.')
]

for item in data3:
    row_cells = table3.add_row().cells
    row_cells[0].text = item[0]
    row_cells[1].text = item[1]
    row_cells[2].text = item[2]

# 1.4 Procedimientos
doc.add_heading('1.4 Procedimientos (Procedures)', level=2)
table4 = doc.add_table(rows=1, cols=4)
table4.style = 'Table Grid'
hdr_cells = table4.rows[0].cells
hdr_cells[0].text = 'Objeto de BD'
hdr_cells[1].text = 'Archivo Python donde se ejecuta'
hdr_cells[2].text = 'Línea Aprox.'
hdr_cells[3].text = 'Propósito'

data4 = [
    ('PRC_REPORTE_RENTABILIDAD', 'app/routers/owner.py', 'Línea 290', 'Unifica métricas complejas de rentabilidad que cruzan múltiples locales y ventas.')
]

for item in data4:
    row_cells = table4.add_row().cells
    row_cells[0].text = item[0]
    row_cells[1].text = item[1]
    row_cells[2].text = item[2]
    row_cells[3].text = item[3]

doc.add_page_break()

# 2. Scripts de Prueba
doc.add_heading('2. Scripts de Prueba (Para tu Sustentación)', level=1)
doc.add_paragraph("Si tu profesor te pide demostrar el funcionamiento de la base de datos (por ejemplo, '¿qué pasa en la base de datos si eliminas un ingrediente?'), puedes usar estos scripts.")

doc.add_heading('Caso 1: Demostrar que el Trigger ajusta el costo de un producto', level=2)
doc.add_paragraph("Si subes el precio del Tomate, el costo de la Hamburguesa debe subir automáticamente gracias a TRG_SYNC_PRODUCT_COST.")
code1 = doc.add_paragraph("-- 1. Ver costo actual de la hamburguesa\nSELECT id, name, cost_price FROM products WHERE name LIKE '%Hamburguesa%';\n\n-- 2. Cambiar precio del ingrediente Tomate (esto dispara el trigger)\nUPDATE ingredients SET cost_per_unit = 2500 WHERE name = 'Tomate';\n\n-- 3. Volver a ver la Hamburguesa y comprobar que el cost_price subió mágicamente\nSELECT id, name, cost_price FROM products WHERE name LIKE '%Hamburguesa%';")
code1.style = 'Macro Text'

doc.add_heading('Caso 2: Demostrar la Función de Cálculo Máximo (FN_CALCULAR_STOCK_DISPONIBLE)', level=2)
doc.add_paragraph("El profesor pide: 'Demuéstrame cuántos platos puedo cocinar ahora mismo con el inventario actual'.")
code2 = doc.add_paragraph("-- ID del producto 5 = Hamburguesa\n-- Ejecutar la función desde DUAL:\nSELECT p.name, FN_CALCULAR_STOCK_DISPONIBLE(p.id) as max_platos_preparables\nFROM products p\nWHERE p.id = 5;")
code2.style = 'Macro Text'

doc.add_heading('Caso 3: Eliminar un Ingrediente con Integridad Referencial', level=2)
doc.add_paragraph("El profesor dice: 'Muestra qué pasa en las tablas hijas cuando borras un ingrediente'. Debido a que recipe_items tiene una restricción de llave foránea con ON DELETE CASCADE (o protección de borrado), pasará lo siguiente:")
code3 = doc.add_paragraph("-- 1. Consultar receta y movimientos antes de borrar\nSELECT * FROM recipe_items WHERE ingredient_id = 12;\nSELECT * FROM ingredient_movements WHERE ingredient_id = 12;\n\n-- 2. Eliminar ingrediente\nDELETE FROM ingredients WHERE id = 12;\n\n-- 3. Si tienes ON DELETE CASCADE, los items de la receta desaparecerán:\nSELECT * FROM recipe_items WHERE ingredient_id = 12; -- Devolverá vacío\n\n-- Si tienes protección (Restrict), te saldrá este error:\n-- ORA-02292: integrity constraint violated - child record found")
code3.style = 'Macro Text'

doc.add_heading('Caso 4: Demostrar la Vista de Estados de Inventario Inteligente', level=2)
doc.add_paragraph("El profesor pide: 'Muéstrame cómo sacas qué productos están bajos en stock y cuáles están bien'.")
code4 = doc.add_paragraph("-- Esta vista incluye la lógica de semáforo\nSELECT ingredient_id, nombre, stock_actual, stock_minimo, estado, porcentaje_consumo \nFROM VW_INVENTARIO_ESTADO \nWHERE restaurant_id = 1;")
code4.style = 'Macro Text'

doc.add_heading('Caso 5: Crear una Venta y Demostrar el Descuento de Inventario', level=2)
doc.add_paragraph("El profesor pide ver cómo baja el inventario real de los ingredientes al vender.")
code5 = doc.add_paragraph("-- 1. Ver inventario de 'Pan' e 'Ingrediente X'\nSELECT id, name, stock_quantity FROM ingredients WHERE id IN (1, 2);\n\n-- 2. Insertar movimiento de RESTA en la tabla log (Esto dispara TRG_DESCUENTO_STOCK)\nINSERT INTO ingredient_movements (\n    restaurant_id, ingredient_id, movement_type, quantity_delta, notes\n) VALUES (\n    1, 1, 'RESTA', 2.00, 'Venta generada'\n);\n\n-- 3. Volver a consultar y ver que stock_quantity bajó sin que tú hicieras un UPDATE\nSELECT id, name, stock_quantity FROM ingredients WHERE id IN (1, 2);")
code5.style = 'Macro Text'

doc.save('C:/Users/Fahida/Desktop/Documentacion_BaseDatos_Rivelis.docx')
print("Documento Word guardado exitosamente en el Escritorio.")
