import oracledb
from sqlalchemy import text
from app.db.session import engine

def apply_enhancements():
    print("--- Iniciando Refuerzo de Base de Datos Rivelis ---")
    
    # Lista de comandos SQL para Constraints
    constraints = [
        # Productos
        ("products", "chk_product_stock", "stock >= 0"),
        ("products", "chk_product_price", "price >= 0"),
        ("products", "chk_product_min_stock", "min_stock >= 0"),
        
        # Ventas
        ("sales", "chk_sale_total", "total >= 0"),
        ("sales", "chk_sale_status", "status IN ('creada', 'confirmada', 'preparando', 'lista', 'entregada', 'cancelada')"),
        ("sales", "chk_sale_type", "sale_type IN ('onsite', 'delivery', 'pickup')"),
        ("sales", "chk_sale_payment", "payment_method IN ('cash', 'card', 'transfer', 'nequi', 'daviplata')"),
        
        # Detalles de Venta
        ("sale_details", "chk_saledetail_qty", "quantity > 0"),
        ("sale_details", "chk_saledetail_price", "unit_price >= 0"),
        
        # Staff
        ("staff", "chk_staff_role", "role IN ('Mesero', 'Cajero', 'Cocina', 'Domicilio', 'Admin')"),
        ("staff", "chk_staff_salary", "salary >= 0"),
        ("staff", "chk_staff_salary_type", "salary_type IN ('diario', 'mensual')"),
        
        # Usuarios y Restaurantes
        ("users", "chk_user_email", "REGEXP_LIKE(email, '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$')"),
        ("restaurants", "chk_res_email", "REGEXP_LIKE(email, '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$')"),
        ("restaurants", "chk_res_pin", "length(waiter_pin) BETWEEN 4 AND 10"),
    ]

    # Lista de comandos para Vistas
    views = [
        """
        CREATE OR REPLACE VIEW V_RESTAURANT_INVENTORY AS
        SELECT 
            p.id, p.name, p.category, p.stock, p.min_stock, p.price, p.restaurant_id,
            CASE 
                WHEN p.stock <= p.min_stock THEN 'REORDER_NEEDED' 
                ELSE 'OK' 
            END AS inventory_status
        FROM products p 
        WHERE p.active = 1
        """,
        """
        CREATE OR REPLACE VIEW V_SALE_SUMMARY AS
        SELECT 
            s.id, s.invoice_number, s.created_at, s.status, s.sale_type, s.total, 
            st.name as staff_name, st.role as staff_role, s.restaurant_id
        FROM sales s 
        LEFT JOIN staff st ON s.staff_id = st.id
        """,
        """
        CREATE OR REPLACE VIEW V_DAILY_SALES AS
        SELECT 
            restaurant_id, 
            TRUNC(created_at) as sale_date, 
            SUM(total) as daily_total, 
            COUNT(id) as total_orders
        FROM sales 
        GROUP BY restaurant_id, TRUNC(created_at)
        """
    ]

    with engine.connect() as conn:
        print("\n1. Aplicando Restricciones (Constraints)...")
        for table, name, condition in constraints:
            try:
                sql = f"ALTER TABLE {table} ADD CONSTRAINT {name} CHECK ({condition})"
                conn.execute(text(sql))
                print(f"   [OK] Constraint {name} añadida a {table}.")
            except Exception as e:
                if "ORA-02264" in str(e) or "ORA-02261" in str(e):
                    print(f"   [SKIP] La constraint {name} ya existe.")
                else:
                    print(f"   [ERROR] No se pudo añadir {name}: {e}")
        
        print("\n2. Creando Vistas (Views)...")
        for view_sql in views:
            try:
                conn.execute(text(view_sql))
                print(f"   [OK] Vista creada/actualizada exitosamente.")
            except Exception as e:
                print(f"   [ERROR] Fallo al crear vista: {e}")
        
        conn.commit()
        print("\n--- Proceso Finalizado con Éxito ---")

if __name__ == "__main__":
    apply_enhancements()
