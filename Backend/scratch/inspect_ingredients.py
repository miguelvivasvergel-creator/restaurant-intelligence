import oracledb
import sys

sys.stdout.reconfigure(encoding='utf-8')

try:
    conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
    cur = conn.cursor()
    
    print("--- ESTRUCTURA DE LA TABLA INGREDIENTS ---")
    cur.execute("SELECT column_name, data_type, data_length, nullable, data_default FROM user_tab_columns WHERE table_name = 'INGREDIENTS'")
    for row in cur:
        print(f"Col: {row[0]}, Type: {row[1]}, Length: {row[2]}, Nullable: {row[3]}, Default: {row[4]}")
        
    print("\n--- CONSTRAINTS DE LA TABLA INGREDIENTS ---")
    cur.execute("""
        SELECT c.constraint_name, c.constraint_type, c.search_condition, 
               cc.column_name 
        FROM user_constraints c
        JOIN user_cons_columns cc ON c.constraint_name = cc.constraint_name
        WHERE c.table_name = 'INGREDIENTS'
    """)
    for row in cur:
        print(f"Constraint: {row[0]}, Type: {row[1]}, Search: {row[2]}, Col: {row[3]}")
        
    print("\n--- TRIGGERS EN INGREDIENTS ---")
    cur.execute("SELECT trigger_name, trigger_type, triggering_event, status FROM user_triggers WHERE table_name = 'INGREDIENTS'")
    for row in cur:
        print(f"Trigger: {row[0]}, Type: {row[1]}, Event: {row[2]}, Status: {row[3]}")
        
    conn.close()
except Exception as e:
    print(f"Error: {e}")
