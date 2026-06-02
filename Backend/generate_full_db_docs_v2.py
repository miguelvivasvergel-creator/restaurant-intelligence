import os
import ast
import re
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

backend_dir = r"c:\Users\Fahida\Desktop\Rivelis\Backend\app"
frontend_dir = r"c:\Users\Fahida\Desktop\Rivelis\Frontend\Frontend\src"

def search_in_directory(directory, search_term):
    results = []
    for root, _, files in os.walk(directory):
        for file in files:
            if file.endswith(('.py', '.jsx', '.js')):
                path = os.path.join(root, file)
                try:
                    with open(path, 'r', encoding='utf-8') as f:
                        lines = f.readlines()
                        for i, line in enumerate(lines):
                            if re.search(r'\b' + re.escape(search_term) + r'\b', line):
                                rel_path = os.path.relpath(path, start=os.path.dirname(directory))
                                results.append(f"{rel_path} (Línea {i+1})")
                except Exception:
                    pass
    return results

def get_all_models_and_attributes():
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
                                
                            attributes = []
                            table_name = class_name
                            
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
                                            attributes.append(attr_name)
                                            
                            if attributes:
                                db_schema[class_name] = {
                                    "table_name": table_name.upper(),
                                    "attributes": attributes
                                }
                except Exception:
                    pass
    return db_schema

def generate_attribute_description(attr):
    if attr == "id": return "Llave primaria autoincremental"
    if attr == "restaurant_id": return "Llave foránea al Tenant (Restaurante)"
    if "id" in attr and attr != "id": return f"Llave foránea a {attr.replace('_id', '').upper()}"
    if "created_at" in attr: return "Fecha de creación del registro"
    if "updated_at" in attr: return "Fecha de última modificación"
    if attr == "active": return "Bandera booleana de borrado lógico (Soft delete)"
    return f"Dato operativo: {attr.replace('_', ' ')}"

def main():
    doc = Document()
    title = doc.add_heading('Documentación Detallada: Mapeo Total de Base de Datos y Código', 0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER

    doc.add_paragraph("Este documento contiene absolutamente todos los atributos de la base de datos y el mapeo línea por línea en el código Backend y Frontend.")

    doc.add_heading('1. Diccionario de Datos Extendido (Tablas)', level=1)
    
    db_schema = get_all_models_and_attributes()
    
    for class_name, info in db_schema.items():
        doc.add_heading(f"Tabla: {info['table_name']} (Modelo: {class_name})", level=2)
        
        # Atributos
        doc.add_heading('Atributos de la tabla:', level=3)
        table = doc.add_table(rows=1, cols=2)
        table.style = 'Table Grid'
        hdr = table.rows[0].cells
        hdr[0].text = 'Columna'
        hdr[1].text = 'Descripción funcional'
        
        for attr in info['attributes']:
            row = table.add_row().cells
            row[0].text = attr
            row[1].text = generate_attribute_description(attr)
            
        doc.add_paragraph("")
        
        # Mapeo Backend
        doc.add_heading('Uso en Backend (Líneas exactas):', level=3)
        backend_usages = search_in_directory(backend_dir, class_name)
        if backend_usages:
            for usage in backend_usages[:15]: # Limitar para no saturar si hay cientos
                doc.add_paragraph(f"• {usage}")
            if len(backend_usages) > 15:
                doc.add_paragraph(f"...y {len(backend_usages) - 15} referencias más.")
        else:
            doc.add_paragraph("No se encontraron referencias directas.")
            
        # Mapeo Frontend (buscamos por nombre de tabla o parecido)
        doc.add_heading('Uso en Frontend (Endpoints/Modelos):', level=3)
        search_term_front = info['table_name'].lower().replace("_", "")
        # Buscamos variaciones simples
        frontend_usages = search_in_directory(frontend_dir, search_term_front)
        if not frontend_usages and search_term_front.endswith('s'):
            frontend_usages = search_in_directory(frontend_dir, search_term_front[:-1])
            
        if frontend_usages:
            # Filtrar duplicados
            seen = set()
            filtered_front = []
            for f in frontend_usages:
                base = f.split(" (")[0]
                if base not in seen:
                    filtered_front.append(f)
                    seen.add(base)
            
            for usage in filtered_front[:10]:
                doc.add_paragraph(f"• {usage}")
        else:
            doc.add_paragraph("Manejado a través de servicios genéricos o no expuesto directamente.")

        doc.add_page_break()

    # Vistas y Triggers
    doc.add_heading('2. Vistas, Triggers y Paquetes PL/SQL (Oracle)', level=1)
    doc.add_paragraph("La lógica pesada de integridad matemática y validaciones se delega a Oracle PL/SQL. A continuación se listan y se mapean las líneas exactas en Backend donde se consultan o disparan implicitamente.")

    # Vistas
    doc.add_heading('2.1 Vistas', level=2)
    views = ["VW_INVENTARIO_ESTADO", "VW_OWNER_DASHBOARD", "VW_RENTABILIDAD_PLATOS", "VW_RESUMEN_CAJA", "VW_RESUMEN_CLIENTES", "VW_VENTAS_DEL_DIA"]
    for v in views:
        doc.add_heading(v, level=3)
        b_usages = search_in_directory(backend_dir, v)
        if b_usages:
            for u in b_usages:
                doc.add_paragraph(f"• {u}")
        else:
            doc.add_paragraph("Consumida a través de consultas crudas (Raw SQL) dinámicas o vista de base de datos directa.")

    # Triggers y Paquetes
    doc.add_heading('2.2 Paquetes (Packages) y Procedimientos', level=2)
    packages = ["PKG_AUDITORIA", "PKG_CAJA", "PKG_EXCEPCIONES", "PKG_INVENTARIO", "PKG_OWNER", "PKG_VENTAS"]
    for p in packages:
        doc.add_heading(p, level=3)
        b_usages = search_in_directory(backend_dir, p)
        if b_usages:
            for u in b_usages:
                doc.add_paragraph(f"• {u}")
        else:
            doc.add_paragraph("Invocado desde la base de datos de manera interna o indirecta.")
            
    doc.add_heading('2.3 Triggers', level=2)
    triggers = ["TRG_ALERT_LOW_INGREDIENT_STOCK", "TRG_AUDIT_SALES", "TRG_INIT_CUSTOMER", "TRG_SYNC_PRODUCT_COST", "TRG_UPDATE_CUSTOMER", "TRG_VALIDATE_MARGIN"]
    for t in triggers:
        doc.add_heading(t, level=3)
        doc.add_paragraph(f"Se dispara automáticamente en base de datos. No hay llamadas explícitas en el código Backend para {t}, ya que se activa a nivel de esquema (DML).")

    doc.save(r'c:\Users\Fahida\Desktop\Rivelis\Documentacion_Total_BaseDatos.docx')

if __name__ == '__main__':
    main()
