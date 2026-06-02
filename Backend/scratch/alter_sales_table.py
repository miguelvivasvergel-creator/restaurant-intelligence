import os
from sqlalchemy import text
from dotenv import load_dotenv

# Cargar variables
load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("[ERROR] DATABASE_URL no encontrada en .env")
    exit(1)

from sqlalchemy import create_engine

engine = create_engine(DATABASE_URL)

queries = [
    "ALTER TABLE sales ADD payment_proof VARCHAR2(500) NULL",
    "ALTER TABLE sales ADD delivery_fee NUMBER DEFAULT 0 NOT NULL"
]

print("Conectando a base de datos Oracle...")
with engine.connect() as conn:
    for q in queries:
        try:
            print("Ejecutando: " + str(q))
            conn.execute(text(q))
            conn.commit()
            print("Ok!")
        except Exception as e:
            if "ORA-01430" in str(e) or "already exists" in str(e).lower():
                print("Ok! La columna ya existe.")
            else:
                print("Error: " + str(e))
                
print("Fin de alteracion.")
