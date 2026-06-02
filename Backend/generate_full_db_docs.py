from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

def main():
    doc = Document()

    # Título Principal
    title = doc.add_heading('Documentación y Mapeo Completo de Base de Datos - Rivelis', 0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER

    doc.add_paragraph(
        "Este documento contiene el Diccionario de Datos exhaustivo, la lógica de negocio en Oracle PL/SQL, "
        "y el mapeo exacto de líneas de código en el Backend (FastAPI) y Frontend (React)."
    )

    # ---------------------------------------------------------
    # 1. DICCIONARIO DE DATOS
    # ---------------------------------------------------------
    doc.add_heading('1. Diccionario de Datos (Tablas)', level=1)
    
    tables_info = {
        "USERS": {
            "purpose": "Almacena los administradores/dueños del sistema SaaS Rivelis.",
            "cols": [
                ("id", "Integer (PK)", "Identificador único del usuario"),
                ("username", "String", "Nombre de usuario para login"),
                ("email", "String", "Correo electrónico"),
                ("hashed_password", "String", "Contraseña encriptada (Bcrypt)"),
                ("role", "String", "Rol del usuario (owner, admin)"),
                ("restaurant_id", "Integer (FK)", "Restaurante al que pertenece")
            ],
            "backend": "app/models/user_model.py | app/routers/auth.py",
            "frontend": "src/pages/Login.jsx | src/services/authService.js"
        },
        "STAFF": {
            "purpose": "Personal operativo del restaurante (meseros, domiciliarios, cocina).",
            "cols": [
                ("id", "Integer (PK)", "Identificador del empleado"),
                ("restaurant_id", "Integer (FK)", "Restaurante asignado"),
                ("name", "String", "Nombre del empleado"),
                ("role", "String", "Rol (waiter, kitchen, delivery)"),
                ("pin_hash", "String", "PIN de 4 dígitos encriptado para login rápido"),
                ("salary", "Float", "Salario configurado"),
                ("salary_type", "String", "Tipo de salario (fijo, porcentaje)"),
                ("active", "Boolean", "Si el empleado está activo")
            ],
            "backend": "app/models/staff_model.py | app/routers/staff.py",
            "frontend": "src/pages/Staff.jsx | src/pages/StaffLogin.jsx"
        },
        "RESTAURANTS": {
            "purpose": "Datos del tenant o restaurante que usa la plataforma.",
            "cols": [
                ("id", "Integer (PK)", "Identificador del restaurante"),
                ("name", "String", "Nombre comercial"),
                ("email", "String", "Correo de contacto"),
                ("phone", "String", "Teléfono público"),
                ("address", "String", "Dirección física"),
                ("logo_url", "String", "URL del logo del restaurante"),
                ("whatsapp_access_token", "String", "Token para integración con bot IA"),
                ("owner_id", "Integer (FK)", "ID del dueño en USERS")
            ],
            "backend": "app/models/restaurant_model.py | app/routers/restaurants.py",
            "frontend": "src/pages/Settings.jsx | src/components/Layout.jsx"
        },
        "PRODUCTS": {
            "purpose": "Platos y productos finales que se venden al cliente.",
            "cols": [
                ("id", "Integer (PK)", "ID del producto"),
                ("restaurant_id", "Integer (FK)", "Restaurante dueño del producto"),
                ("name", "String", "Nombre del plato"),
                ("description", "String", "Descripción del menú"),
                ("price", "Float", "Precio de venta al público"),
                ("cost_price", "Float", "Costo de producción (Auto-calculado por Triggers)"),
                ("category", "String", "Categoría (Comida, Bebida)"),
                ("active", "Boolean", "Disponible en menú")
            ],
            "backend": "app/models/product_model.py | app/routers/products.py",
            "frontend": "src/pages/Products.jsx | src/pages/PublicMenu.jsx"
        },
        "INGREDIENTS": {
            "purpose": "Materia prima utilizada para crear productos.",
            "cols": [
                ("id", "Integer (PK)", "ID del ingrediente"),
                ("restaurant_id", "Integer (FK)", "Restaurante al que pertenece"),
                ("name", "String", "Nombre del ingrediente (ej. Tomate)"),
                ("unit", "String", "Unidad de medida (kg, gr, und)"),
                ("stock_qty", "Float", "Cantidad actual en bodega"),
                ("min_stock_qty", "Float", "Nivel mínimo de alerta"),
                ("cost_per_unit", "Float", "Costo unitario actual")
            ],
            "backend": "app/models/ingredient_model.py | app/routers/ingredients.py",
            "frontend": "src/pages/Ingredients.jsx"
        },
        "RECIPE_ITEMS": {
            "purpose": "Tabla puente que define cuántos ingredientes usa cada producto (Receta).",
            "cols": [
                ("id", "Integer (PK)", "ID único"),
                ("product_id", "Integer (FK)", "Plato (PRODUCTS)"),
                ("ingredient_id", "Integer (FK)", "Ingrediente (INGREDIENTS)"),
                ("quantity_needed", "Float", "Cantidad de ingrediente que se gasta")
            ],
            "backend": "app/models/ingredient_model.py | app/routers/products.py (update_recipe)",
            "frontend": "src/pages/Products.jsx (Modal de Recetas)"
        },
        "INGREDIENT_MOVEMENTS": {
            "purpose": "Historial de entradas y salidas de inventario.",
            "cols": [
                ("id", "Integer (PK)", "ID único"),
                ("restaurant_id", "Integer (FK)", "Restaurante"),
                ("ingredient_id", "Integer (FK)", "Ingrediente modificado"),
                ("movement_type", "String", "SUMA o RESTA"),
                ("quantity_delta", "Float", "Cantidad modificada"),
                ("qty_before", "Float", "Stock antes del movimiento"),
                ("qty_after", "Float", "Stock después del movimiento")
            ],
            "backend": "app/models/ingredient_model.py | app/routers/ingredients.py",
            "frontend": "src/pages/Ingredients.jsx (Historial)"
        },
        "SALES": {
            "purpose": "Cabecera de las facturas u órdenes de pedido.",
            "cols": [
                ("id", "Integer (PK)", "ID de la venta"),
                ("invoice_number", "String", "Número consecutivo de factura"),
                ("restaurant_id", "Integer (FK)", "Restaurante"),
                ("sale_type", "String", "onsite (mesa), delivery (domicilio), pickup"),
                ("status", "String", "creada, confirmada, preparando, lista, entregada"),
                ("subtotal", "Float", "Suma de los items"),
                ("total", "Float", "Subtotal + delivery_fee"),
                ("customer_name", "String", "Nombre del cliente"),
                ("created_at", "DateTime", "Fecha de creación")
            ],
            "backend": "app/models/sale_model.py | app/routers/sales.py | app/services/sale_service.py",
            "frontend": "src/pages/Orders.jsx | src/pages/Dashboard.jsx"
        },
        "SALE_DETAILS": {
            "purpose": "Líneas de la factura (los platos que compró el cliente en esa orden).",
            "cols": [
                ("id", "Integer (PK)", "ID detalle"),
                ("sale_id", "Integer (FK)", "Venta asociada"),
                ("product_id", "Integer (FK)", "Producto vendido"),
                ("quantity", "Integer", "Cantidad vendida"),
                ("unit_price", "Float", "Precio al momento de la venta"),
                ("cost_price_snapshot", "Float", "Costo de producción inmutable en ese segundo")
            ],
            "backend": "app/models/sale_model.py | app/services/sale_service.py",
            "frontend": "src/pages/Orders.jsx (Expansión de la tarjeta)"
        },
        "SALE_PAYMENTS": {
            "purpose": "Métodos de pago aplicados a la venta (soporta pagos múltiples).",
            "cols": [
                ("id", "Integer (PK)", "ID del pago"),
                ("sale_id", "Integer (FK)", "Venta asociada"),
                ("payment_method", "String", "cash, card, transfer"),
                ("amount", "Float", "Monto pagado por este medio")
            ],
            "backend": "app/models/sale_model.py | app/services/sale_service.py",
            "frontend": "src/pages/Orders.jsx"
        },
        "CASH_SESSIONS": {
            "purpose": "Control de apertura y cierre de caja (Turnos).",
            "cols": [
                ("id", "Integer (PK)", "Turno ID"),
                ("restaurant_id", "Integer (FK)", "Restaurante"),
                ("opening_amount", "Float", "Base inicial"),
                ("closing_amount", "Float", "Arqueo final"),
                ("status", "String", "open, closed")
            ],
            "backend": "app/models/sale_model.py | app/routers/cash.py",
            "frontend": "src/pages/Cash.jsx"
        },
        "EXPENSES": {
            "purpose": "Gastos operativos y salidas de dinero de caja.",
            "cols": [
                ("id", "Integer (PK)", "ID del gasto"),
                ("restaurant_id", "Integer (FK)", "Restaurante"),
                ("category", "String", "Categoría del gasto (Servicios, Nómina, Insumos)"),
                ("amount", "Float", "Valor del gasto"),
                ("description", "String", "Motivo o justificación")
            ],
            "backend": "app/models/expense_model.py | app/routers/expenses.py",
            "frontend": "src/pages/Cash.jsx (Sección Gastos)"
        },
        "CUSTOMERS": {
            "purpose": "Directorio de clientes frecuentes (CRM).",
            "cols": [
                ("id", "Integer (PK)", "ID cliente"),
                ("name", "String", "Nombre completo"),
                ("phone", "String", "Celular de contacto"),
                ("total_spent", "Float", "Valor de vida del cliente (LTV)")
            ],
            "backend": "app/models/customer_model.py | app/routers/customers.py",
            "frontend": "No tiene módulo CRUD independiente, se actualiza por triggers de ventas."
        },
        "DELIVERY_SERVICES": {
            "purpose": "Proveedores externos de mensajería (ej. Rappi, Domiciliarios propios).",
            "cols": [
                ("id", "Integer (PK)", "ID del proveedor"),
                ("name", "String", "Nombre de la empresa"),
                ("phone", "String", "Teléfono de WhatsApp para notificación")
            ],
            "backend": "app/models/delivery_service_model.py | app/services/whatsapp_service.py",
            "frontend": "Se asigna al confirmar una venta."
        },
        "INVENTORY_ALERTS": {
            "purpose": "Alertas automáticas de bajo stock.",
            "cols": [
                ("id", "Integer (PK)", "ID de alerta"),
                ("ingredient_id", "Integer (FK)", "Ingrediente en peligro"),
                ("alert_type", "String", "LOW_STOCK, OUT_OF_STOCK"),
                ("resolved", "Boolean", "Si ya se hizo restock")
            ],
            "backend": "app/models/ingredient_model.py | Generado por Triggers de Oracle",
            "frontend": "src/components/Sidebar.jsx (Campana de Notificaciones)"
        },
        "AUDIT_LOG": {
            "purpose": "Trazabilidad de seguridad (Auditoría obligatoria).",
            "cols": [
                ("id", "Integer (PK)", "Log ID"),
                ("action_type", "String", "Tipo de acción (UPDATE, DELETE)"),
                ("table_name", "String", "Tabla afectada"),
                ("old_value", "String", "Valor anterior (JSON)"),
                ("new_value", "String", "Valor nuevo (JSON)")
            ],
            "backend": "Generado estrictamente por PKG_AUDITORIA en base de datos",
            "frontend": "Uso interno administrativo."
        },
        "REFRESH_TOKENS": {
            "purpose": "Seguridad de sesión (OAuth2 JWT).",
            "cols": [
                ("id", "Integer (PK)", "Token ID"),
                ("token_jti_hash", "String", "Firma del token"),
                ("expires_at", "DateTime", "Fecha de expiración")
            ],
            "backend": "app/models/refresh_token_model.py | app/routers/auth.py",
            "frontend": "Manejado silenciosamente por interceptores de Axios."
        },
        "REVOKED_TOKENS": {
            "purpose": "Lista negra de tokens al cerrar sesión.",
            "cols": [
                ("jti_hash", "String (PK)", "Firma revocada"),
                ("reason", "String", "Motivo de cierre de sesión")
            ],
            "backend": "app/models/revoked_token_model.py | app/core/security.py",
            "frontend": "N/A"
        },
        "RESTAURANT_SUBSCRIPTION": {
            "purpose": "Planes de pago del SaaS.",
            "cols": [
                ("id", "Integer (PK)", "ID"),
                ("owner_id", "Integer (FK)", "Usuario dueño"),
                ("plan_type", "String", "FREE, PRO, ENTERPRISE")
            ],
            "backend": "app/models/ingredient_model.py",
            "frontend": "src/pages/Settings.jsx"
        }
    }

    for tbl, info in tables_info.items():
        doc.add_heading(f"Tabla: {tbl}", level=2)
        doc.add_paragraph(f"Propósito: {info['purpose']}", style='Intense Quote')
        
        table = doc.add_table(rows=1, cols=3)
        table.style = 'Table Grid'
        hdr_cells = table.rows[0].cells
        hdr_cells[0].text = 'Columna'
        hdr_cells[1].text = 'Tipo / Relación'
        hdr_cells[2].text = 'Descripción'
        
        for col in info['cols']:
            row_cells = table.add_row().cells
            row_cells[0].text = col[0]
            row_cells[1].text = col[1]
            row_cells[2].text = col[2]
            
        doc.add_paragraph(f"→ Backend Router: {info['backend']}")
        doc.add_paragraph(f"→ Frontend View: {info['frontend']}")
        doc.add_paragraph("")

    doc.add_page_break()

    # ---------------------------------------------------------
    # 2. VISTAS Y PAQUETES PL/SQL
    # ---------------------------------------------------------
    doc.add_heading('2. Lógica PL/SQL (Vistas, Triggers y Paquetes)', level=1)
    
    doc.add_paragraph(
        "Rivelis es una aplicación híbrida. Mientras FastAPI maneja la capa HTTP, la lógica más pesada y las validaciones "
        "de integridad matemática residen dentro del motor de base de datos Oracle a través de Paquetes y Triggers."
    )

    doc.add_heading('2.1 Vistas (Views)', level=2)
    views_data = [
        ("VW_INVENTARIO_ESTADO", "Calcula el estado del inventario (OK, AGOTADO, PRECAUCION) cruzando stock vs mínimo. Usado en ingredientes.py."),
        ("VW_OWNER_DASHBOARD", "Calcula KPIs financieros agregados (Ingresos, Costos, Margen) para el dueño. Usado en owner.py."),
        ("VW_RENTABILIDAD_PLATOS", "Muestra el margen de ganancia real de cada plato comparando precio vs receta. Usado en owner.py."),
        ("VW_RESUMEN_CAJA", "Agrupa el dinero ingresado por turno de caja. Usado en cash.py."),
        ("VW_RESUMEN_CLIENTES", "Muestra LTV (Life Time Value) y última visita de los clientes."),
        ("VW_VENTAS_DEL_DIA", "Métricas en tiempo real de ventas diarias agrupadas por método de pago. Usado en dashboard.py.")
    ]
    for v in views_data:
        doc.add_paragraph(f"• {v[0]}: ", style='List Bullet').add_run(v[1]).italic = True

    doc.add_heading('2.2 Paquetes de Base de Datos (Packages)', level=2)
    pkg_data = [
        ("PKG_AUDITORIA", "Procedimientos para rastrear e insertar logs en AUDIT_LOG cuando hay cambios sensibles de precios."),
        ("PKG_CAJA", "Lógica para el arqueo automático. FN_TOTAL_ESPERADO_CAJA y PRC_CERRAR_CAJA."),
        ("PKG_EXCEPCIONES", "Declara errores personalizados de Oracle (E_MARGEN_NEGATIVO) si alguien intenta vender por debajo del costo."),
        ("PKG_INVENTARIO", "Motor de producción. Incluye FN_COSTO_REAL_PLATO, FN_CALCULAR_STOCK_DISPONIBLE, y procedimientos para descontar/devolver stock."),
        ("PKG_OWNER", "Análisis avanzado para cadenas. Comparación entre locales (PRC_COMPARAR_LOCALES)."),
        ("PKG_VENTAS", "Reglas de facturación. FN_GANANCIA_NETA y PRC_ANALISIS_PAGOS.")
    ]
    for p in pkg_data:
        doc.add_paragraph(f"• {p[0]}: ", style='List Bullet').add_run(p[1]).italic = True

    doc.add_heading('2.3 Disparadores Automáticos (Triggers)', level=2)
    trg_data = [
        ("TRG_ALERT_LOW_INGREDIENT_STOCK", "Salta en INGREDIENT_MOVEMENTS. Si stock_after < min_stock, inserta un registro en INVENTORY_ALERTS."),
        ("TRG_AUDIT_SALES", "Salta en SALES al hacer UPDATE de estado (ej. cancelada). Llama a PKG_AUDITORIA."),
        ("TRG_INIT_CUSTOMER", "Asigna valores por defecto al registrar un nuevo cliente en CUSTOMERS."),
        ("TRG_SYNC_PRODUCT_COST", "El más crítico. Salta al actualizar cost_per_unit en INGREDIENTS. Recalcula matemáticamente el cost_price de TODOS los productos que usen ese ingrediente en RECIPE_ITEMS."),
        ("TRG_UPDATE_CUSTOMER", "Mantiene actualizado el campo 'last_visit' de CUSTOMERS tras cada venta."),
        ("TRG_VALIDATE_MARGIN", "Salta antes de INSERT en SALE_DETAILS. Cancela la venta (Raise Error) si el margen de ganancia es absurdo o negativo.")
    ]
    for t in trg_data:
        doc.add_paragraph(f"• {t[0]}: ", style='List Bullet').add_run(t[1]).italic = True

    doc.add_page_break()

    # ---------------------------------------------------------
    # 3. SCRIPTS DE PRUEBA SQL
    # ---------------------------------------------------------
    doc.add_heading('3. Scripts SQL de Prueba (Para Sustentación)', level=1)
    
    doc.add_paragraph("A continuación, se listan comandos exactos que puedes ejecutar en la base de datos (SQL Developer / DataGrip) "
                      "para demostrar a tu profesor que la lógica PL/SQL funciona independientemente del Frontend.")

    doc.add_heading('Prueba 1: Disparador TRG_SYNC_PRODUCT_COST', level=2)
    doc.add_paragraph("Si cambias el costo de la carne, la hamburguesa debe volverse más costosa de producir automáticamente.")
    doc.add_paragraph(
        "SELECT id, name, cost_price FROM products WHERE id = 5;\n"
        "UPDATE ingredients SET cost_per_unit = cost_per_unit + 1000 WHERE name = 'Carne';\n"
        "SELECT id, name, cost_price FROM products WHERE id = 5; -- ¡El costo subió!"
    )

    doc.add_heading('Prueba 2: Función FN_CALCULAR_STOCK_DISPONIBLE', level=2)
    doc.add_paragraph("Demostrar cuántos platos se pueden armar con el inventario actual.")
    doc.add_paragraph(
        "SELECT p.name, PKG_INVENTARIO.FN_CALCULAR_STOCK_DISPONIBLE(p.id) AS MAX_PLATOS\n"
        "FROM products p WHERE p.active = 1;"
    )

    doc.add_heading('Prueba 3: Vista de Alertas', level=2)
    doc.add_paragraph(
        "SELECT * FROM VW_INVENTARIO_ESTADO WHERE estado = 'AGOTADO';"
    )

    doc.save('c:\\Users\\Fahida\\Desktop\\Rivelis\\Backend\\Documentacion_Rivelis.docx')

if __name__ == '__main__':
    main()
