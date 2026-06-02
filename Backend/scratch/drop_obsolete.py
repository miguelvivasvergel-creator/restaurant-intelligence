import oracledb
import sys

sys.stdout.reconfigure(encoding='utf-8')

OBSOLETE_OBJECTS = [
    ("VIEW", "VW_PRODUCTOS_BAJO_STOCK"),
    ("FUNCTION", "FN_VERIFICAR_STOCK"),
    ("PROCEDURE", "PRC_AJUSTAR_STOCK"),
    ("PACKAGE", "PKG_INVENTARIO")
]

try:
    conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
    cur = conn.cursor()
    
    print("--- ELIMINANDO OBJETOS OBSOLETOS ---")
    for obj_type, name in OBSOLETE_OBJECTS:
        try:
            cur.execute(f"DROP {obj_type} {name}")
            print(f"[OK] Eliminado {obj_type}: {name}")
        except Exception as e:
            err = str(e).split(chr(10))[0]
            print(f"[FAIL] No se pudo eliminar {obj_type} {name}: {err}")
            
    conn.commit()
    conn.close()
    print("Limpieza completada.")
except Exception as e:
    print(f"Error: {e}")
