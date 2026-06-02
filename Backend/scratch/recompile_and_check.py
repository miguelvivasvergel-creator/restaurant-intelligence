import oracledb
import sys

sys.stdout.reconfigure(encoding='utf-8')

try:
    conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
    cur = conn.cursor()
    
    print("--- RECOMPILANDO OBJETOS INVALIDOS ---")
    cur.execute("SELECT object_name, object_type FROM user_objects WHERE status = 'INVALID'")
    invalid_objs = cur.fetchall()
    
    for name, obj_type in invalid_objs:
        stmt = ""
        if obj_type == "FUNCTION":
            stmt = f"ALTER FUNCTION {name} COMPILE"
        elif obj_type == "PROCEDURE":
            stmt = f"ALTER PROCEDURE {name} COMPILE"
        elif obj_type == "VIEW":
            stmt = f"ALTER VIEW {name} COMPILE"
        elif obj_type == "PACKAGE BODY":
            stmt = f"ALTER PACKAGE {name} COMPILE BODY"
        elif obj_type == "PACKAGE":
            stmt = f"ALTER PACKAGE {name} COMPILE"
            
        if stmt:
            try:
                cur.execute(stmt)
                print(f"Recompilado: {name} ({obj_type}) - OK")
            except Exception as ex:
                print(f"Recompilado: {name} ({obj_type}) - FALLÓ: {str(ex).split(chr(10))[0]}")
                
    print("\n--- NUEVO ESTADO DE LOS OBJETOS ---")
    cur.execute("SELECT object_name, object_type, status FROM user_objects WHERE status = 'INVALID'")
    rows = cur.fetchall()
    if not rows:
        print("¡Todos los objetos están válidos ahora!")
    else:
        for r in rows:
            print(f"Sigue Inválido: {r[0]} ({r[1]})")
            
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
