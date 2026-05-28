import oracledb
import sys

sys.stdout.reconfigure(encoding='utf-8')

passwords_to_try = ["RivelisSecure2026_X9", "Rivelis123", "oracle", "admin", "manager"]

for pwd in passwords_to_try:
    try:
        conn = oracledb.connect(
            user="sys",
            password=pwd,
            dsn="localhost:1521/XE",
            mode=oracledb.AUTH_MODE_SYSDBA
        )
        print(f"[OK] SYS conectado con password: {pwd}")
        cur = conn.cursor()
        cur.execute(
            "SELECT username, account_status FROM dba_users "
            "WHERE account_status='OPEN' "
            "AND username NOT IN ('SYS','SYSTEM','ANONYMOUS','XDB','DBSNMP','APPQOSSYS','AUDSYS','GSMADMIN_INTERNAL') "
            "ORDER BY username"
        )
        print("Usuarios de aplicacion activos:")
        for row in cur:
            print(f"  - {row[0]} [{row[1]}]")
        conn.close()
        break
    except Exception as e:
        print(f"[FAIL] SYS con '{pwd}': {e}")

print("\n--- Probando usuarios de app ---")
combos = [
    ("RIVELIS", "RivelisSecure2026_X9"),
    ("rivelis_user", "Rivelis123"),
    ("RIVELIS_USER", "Rivelis123"),
    ("RIVELIS_USER", "RivelisSecure2026_X9"),
]
for user, pwd in combos:
    try:
        conn = oracledb.connect(user=user, password=pwd, dsn="localhost:1521/XE")
        print(f"[OK] {user}:{pwd} - CONECTADO")
        conn.close()
    except Exception as e:
        err = str(e).split('\n')[0]
        print(f"[FAIL] {user}:{pwd} - {err}")
