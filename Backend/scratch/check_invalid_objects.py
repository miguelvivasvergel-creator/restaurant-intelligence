import oracledb
import sys

sys.stdout.reconfigure(encoding='utf-8')

try:
    conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
    cur = conn.cursor()
    
    print("--- ESTADO DE LOS OBJETOS DE LA BASE DE DATOS ---")
    cur.execute("SELECT object_name, object_type, status FROM user_objects WHERE status = 'INVALID'")
    rows = cur.fetchall()
    if not rows:
        print("No se encontraron objetos inválidos (pero verifiquemos de todos modos).")
    else:
        for r in rows:
            print(f"Objeto: {r[0]} ({r[1]}) - Estado: {r[2]}")
            
    print("\n--- ERRORES DE COMPILACIÓN (USER_ERRORS) ---")
    cur.execute("SELECT name, type, line, position, text FROM user_errors ORDER BY name, type, line")
    errors = cur.fetchall()
    if not errors:
        print("No hay errores registrados en user_errors.")
    else:
        for err in errors:
            print(f"Objeto: {err[0]} ({err[1]}), Línea {err[2]}:{err[3]} - Error: {err[4]}")
            
    conn.close()
except Exception as e:
    print(f"Error: {e}")
