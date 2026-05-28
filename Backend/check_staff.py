import sys
import oracledb

sys.stdout.reconfigure(encoding='utf-8')

conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
cur = conn.cursor()

# 1. Eliminar la columna vieja PIN (texto plano)
print("Paso 1: Eliminando columna PIN (insegura)...")
try:
    cur.execute("ALTER TABLE STAFF DROP COLUMN PIN")
    conn.commit()
    print("  OK - Columna PIN eliminada correctamente.")
except oracledb.DatabaseError as e:
    error, = e.args
    print(f"  WARN: {error} (probablemente ya no existe, continua...)")

# 2. Verificar columnas finales
print("\nPaso 2: Columnas actuales en tabla STAFF:")
cur.execute(
    "SELECT column_name, data_type, data_length, nullable "
    "FROM user_tab_columns "
    "WHERE table_name = 'STAFF' "
    "ORDER BY column_id"
)
rows = cur.fetchall()
for r in rows:
    print(f"  {r[0]:30s} {r[1]:15s} len={r[2]:5} nullable={r[3]}")

expected = ["ID", "RESTAURANT_ID", "NAME", "ROLE", "PIN_HASH", "SALARY", "SALARY_TYPE", "ACTIVE", "CREATED_AT"]
actual = [r[0] for r in rows]
missing = [c for c in expected if c not in actual]
extra   = [c for c in actual if c not in expected]

print(f"\nColumnas FALTANTES respecto al modelo: {missing if missing else 'Ninguna - OK'}")
print(f"Columnas EXTRA en Oracle:              {extra if extra else 'Ninguna - OK'}")

cur.close()
conn.close()
print("\nDone.")
