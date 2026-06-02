import os
import re
from dotenv import load_dotenv

# Cargar variables
load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("[ERROR] DATABASE_URL no encontrada en .env")
    exit(1)

from sqlalchemy import create_engine

engine = create_engine(DATABASE_URL)

def run_sql_file(file_path):
    print("Reading: " + str(file_path))
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Separar en comandos por / cuando esta solo en una linea (terminador de bloque PL/SQL)
    parts = re.split(r'^\s*/\s*$', content, flags=re.MULTILINE)
    
    # Usar conexion DBAPI directa (evita que SQLAlchemy parsee los dos puntos ':' como parametros de binding)
    raw_conn = engine.raw_connection()
    try:
        with raw_conn.cursor() as cursor:
            for part in parts:
                sql = part.strip()
                if not sql:
                    continue
                
                # Quitar PROMPTs y comandos SQL*Plus de DDL
                clean_lines = []
                for line in sql.split('\n'):
                    if line.strip().startswith('PROMPT') or line.strip().startswith('SHOW ERROR') or line.strip().startswith('SET '):
                        continue
                    clean_lines.append(line)
                
                clean_sql = '\n'.join(clean_lines).strip()
                if not clean_sql:
                    continue
                    
                try:
                    print("Executing PL/SQL block on raw connection...")
                    cursor.execute(clean_sql)
                    raw_conn.commit()
                    print("Success!")
                except Exception as e:
                    err_msg = str(e).encode('ascii', 'ignore').decode('ascii')
                    print("Error: " + err_msg)
    finally:
        raw_conn.close()

run_sql_file("database/packages/pkg_ventas.sql")
run_sql_file("database/packages/pkg_caja.sql")

print("Recompilando dependencias...")
raw_conn = engine.raw_connection()
try:
    with raw_conn.cursor() as cursor:
        try:
            cursor.execute("ALTER VIEW VW_RENTABILIDAD_PLATOS COMPILE")
            cursor.execute("ALTER VIEW VW_OWNER_DASHBOARD COMPILE")
            raw_conn.commit()
            print("Recompilacion exitosa.")
        except Exception as e:
            print("Error recompilando vistas: " + str(e))
finally:
    raw_conn.close()

print("Redeploy terminado!")
