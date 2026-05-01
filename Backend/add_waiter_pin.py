import sys
import os
from sqlalchemy import create_engine, text

# Conexión adaptada para correr DENTRO del contenedor de Docker
# El host es 'RestaurantDB' (nombre del servicio en docker-compose)
DB_URL = "mssql+pyodbc://sa:Rivelys2025*@RestaurantDB:1433/restaurant_db?driver=ODBC+Driver+17+for+SQL+Server"

def fix():
    try:
        engine = create_engine(DB_URL)
        with engine.connect() as conn:
            print("Checking for waiter_pin column...")
            try:
                # Check if column exists
                conn.execute(text("SELECT waiter_pin FROM restaurants WHERE 1=0"))
                print("Column already exists.")
            except Exception:
                print("Adding waiter_pin column to restaurants table...")
                conn.execute(text("ALTER TABLE restaurants ADD waiter_pin NVARCHAR(10) DEFAULT '1234'"))
                conn.execute(text("UPDATE restaurants SET waiter_pin = '1234' WHERE waiter_pin IS NULL"))
                conn.commit()
                print("Column added successfully.")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    fix()
