import sys
import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

# Carga variables del archivo .env (para ejecución LOCAL, fuera de Docker)
load_dotenv()

# Conexión local, usa la misma variable de entorno que el resto del proyecto.
DB_URL = os.getenv("DATABASE_URL")

if not DB_URL:
    raise ValueError("[ERROR] DATABASE_URL no está definida. Verifica tu archivo .env")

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
                # Oracle usa NVARCHAR2 en lugar de NVARCHAR de SQL Server.
                conn.execute(text("ALTER TABLE restaurants ADD waiter_pin NVARCHAR2(10) DEFAULT '1234'"))

                conn.execute(text("UPDATE restaurants SET waiter_pin = '1234' WHERE waiter_pin IS NULL"))
                conn.commit()
                print("Column added successfully.")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    fix()
