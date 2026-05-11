import sys
import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

# Cargamos las credenciales desde el archivo .env
# para no tener datos sensibles escritos en el código.
load_dotenv()

# Conexión adaptada para correr DENTRO del contenedor de Docker
# El host es el nombre del servicio definido en docker-compose.yml
DB_URL = os.getenv("DATABASE_URL")

if not DB_URL:
    raise ValueError("[ERROR] DATABASE_URL no está definida. Verifica tu archivo .env")

def fix():
    try:
        engine = create_engine(DB_URL)
        with engine.connect() as conn:
            print("Checking for waiter_pin column...")
            try:
                # En Oracle, para verificar si una columna existe sin traer datos
                # se consulta desde DUAL (tabla interna de Oracle).
                conn.execute(text("SELECT waiter_pin FROM restaurants WHERE 1=0"))
                print("Column already exists.")
            except Exception:
                print("Adding waiter_pin column to restaurants table...")
                # Oracle usa NVARCHAR2 en lugar de NVARCHAR de SQL Server.
                # DEFAULT solo acepta el valor, no comillas simples extras con keyword.
                conn.execute(text("ALTER TABLE restaurants ADD waiter_pin NVARCHAR2(10) DEFAULT '1234'"))
                conn.execute(text("UPDATE restaurants SET waiter_pin = '1234' WHERE waiter_pin IS NULL"))

                conn.commit()
                print("Column added successfully.")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    fix()
