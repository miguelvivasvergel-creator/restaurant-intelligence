import sys
import os
from sqlalchemy import text
from dotenv import load_dotenv

# Add Backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal

load_dotenv()

db = SessionLocal()
try:
    print("Conectado a la base de datos Oracle.")
    
    # Consultar clientes
    print("\n--- CLIENTES REGISTRADOS ---")
    result = db.execute(text("SELECT id, name, phone, restaurant_id FROM customers")).fetchall()
    if not result:
        print("No hay clientes registrados.")
    for row in result:
        print(f"ID: {row[0]} | Nombre: {row[1]} | Teléfono: {row[2]} | Restaurant ID: {row[3]}")
        
    # Consultar ventas
    print("\n--- VENTAS REGISTRADAS ---")
    result_sales = db.execute(text("SELECT id, customer_id, total, status, payment_method, restaurant_id FROM sales")).fetchall()
    if not result_sales:
        print("No hay ventas registradas.")
    for row in result_sales:
        print(f"ID: {row[0]} | Cliente ID: {row[1]} | Total: {row[2]} | Estado: {row[3]} | Pago: {row[4]} | Restaurant ID: {row[5]}")

except Exception as e:
    print(f"Error querying database: {e}")
finally:
    db.close()
