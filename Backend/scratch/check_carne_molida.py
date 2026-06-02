import sys
import oracledb

sys.stdout.reconfigure(encoding='utf-8')

try:
    conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
    cur = conn.cursor()
    
    cur.execute("SELECT id, name, restaurant_id, active FROM ingredients WHERE name = 'carne molida'")
    rows = cur.fetchall()
    print(f"Encontrados: {len(rows)} ingredientes con nombre 'carne molida'")
    for r in rows:
        print(f"ID: {r[0]}, Name: {r[1]}, Restaurant ID: {r[2]}, Active: {r[3]}")
        
    conn.close()
except Exception as e:
    print(f"Error: {e}")
