"""
backup_oracle.py — Respaldo lógico portable de la base de datos Rivelis.

Exporta las tablas de NEGOCIO a un JSON comprimido (.json.gz) con marca de tiempo,
y rota los respaldos viejos. NO requiere RMAN/expdp ni Instant Client: usa la
misma conexión oracledb (thin) de la app, por lo que funciona en Oracle Cloud
Free Tier.

USO:
    cd Backend
    python scripts/backup_oracle.py                 # respaldo en ./backups
    BACKUP_DIR=/ruta python scripts/backup_oracle.py
    BACKUP_KEEP=30 python scripts/backup_oracle.py   # conservar últimos 30

PROGRAMARLO (Linux cron, todos los días 3am):
    0 3 * * * cd /ruta/Backend && /opt/venv/bin/python scripts/backup_oracle.py >> backups/backup.log 2>&1

PROGRAMARLO (Windows, Task Scheduler): crear tarea diaria que ejecute:
    python C:\\ruta\\Backend\\scripts\\backup_oracle.py

⚠️ SEGURIDAD: el respaldo contiene contraseñas hasheadas y tokens cifrados.
   Protégelo: en Linux `chmod 600`, y guárdalo en almacenamiento privado/cifrado.
"""
import os
import sys
import gzip
import json
import glob
import logging
from datetime import datetime, date, timezone
from decimal import Decimal

# Asegurar que el paquete app sea importable al ejecutar desde Backend/
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text  # noqa: E402
from app.db.session import engine  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("backup")

# Tablas de negocio a respaldar (se omiten tokens de sesión efímeros).
TABLES = [
    "restaurants", "users", "staff",
    "products", "ingredients", "recipe_items", "ingredient_movements",
    "sales", "sale_details", "sale_payments", "cash_sessions",
    "customers", "expenses", "delivery_services",
]

BACKUP_DIR = os.getenv("BACKUP_DIR", "backups")
KEEP = int(os.getenv("BACKUP_KEEP", "14"))  # conservar últimos N respaldos


def _json_default(o):
    if isinstance(o, (datetime, date)):
        return o.isoformat()
    if isinstance(o, Decimal):
        return float(o)
    if isinstance(o, (bytes, bytearray)):
        return o.decode("utf-8", "replace")
    return str(o)


def dump_table(conn, table):
    try:
        rows = conn.execute(text(f"SELECT * FROM {table}"))
        cols = rows.keys()
        return [dict(zip(cols, r)) for r in rows.fetchall()]
    except Exception as e:
        logger.warning(f"  ! No se pudo respaldar '{table}': {e}")
        return None


def rotate(backup_dir, keep):
    files = sorted(glob.glob(os.path.join(backup_dir, "rivelis_backup_*.json.gz")))
    excess = files[:-keep] if keep > 0 else []
    for f in excess:
        try:
            os.remove(f)
            logger.info(f"Rotación: eliminado respaldo viejo {os.path.basename(f)}")
        except OSError:
            pass


def main():
    os.makedirs(BACKUP_DIR, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = os.path.join(BACKUP_DIR, f"rivelis_backup_{ts}.json.gz")

    payload = {"_meta": {"created_at": datetime.now(timezone.utc).isoformat(), "tables": {}}}
    total_rows = 0

    logger.info("Iniciando respaldo lógico de Rivelis…")
    with engine.connect() as conn:
        for table in TABLES:
            data = dump_table(conn, table)
            if data is None:
                continue
            payload[table] = data
            payload["_meta"]["tables"][table] = len(data)
            total_rows += len(data)
            logger.info(f"  ✓ {table}: {len(data)} filas")

    with gzip.open(out_path, "wt", encoding="utf-8") as gz:
        json.dump(payload, gz, default=_json_default, ensure_ascii=False)

    size_kb = os.path.getsize(out_path) / 1024
    logger.info(f"Respaldo COMPLETADO: {out_path} ({size_kb:.1f} KB, {total_rows} filas)")

    # Proteger permisos en sistemas POSIX
    try:
        os.chmod(out_path, 0o600)
    except Exception:
        pass

    rotate(BACKUP_DIR, KEEP)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        logger.error(f"FALLO el respaldo: {e}")
        sys.exit(1)
