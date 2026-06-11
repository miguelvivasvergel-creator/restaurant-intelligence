"""
Guardas de patrones incompatibles con Oracle.

Oracle no permite combinar FOR UPDATE con FETCH FIRST n ROWS ONLY
(ORA-02014). En SQLAlchemy eso ocurre al encadenar .with_for_update() con
.first() o .limit(): .first() emite el FETCH y el lock revienta en runtime
(bug real: pedidos de pizza del menú público fallaban con 400, 2026-06-11).

El patrón correcto del proyecto es `.with_for_update().all()` y tomar la
primera fila. Este test escanea el código fuente para que el patrón roto no
pueda volver a entrar.
"""
import re
from pathlib import Path

APP_DIR = Path(__file__).resolve().parents[1]  # Backend/app

# .with_for_update(...).first() o .limit(...) en la misma cadena (multilínea)
_FORBIDDEN = re.compile(
    r"\.with_for_update\([^)]*\)\s*\.\s*(first|limit)\(", re.MULTILINE
)


def test_no_for_update_con_first_ni_limit():
    offenders = []
    for path in APP_DIR.rglob("*.py"):
        if "tests" in path.parts:
            continue
        source = path.read_text(encoding="utf-8", errors="ignore")
        for match in _FORBIDDEN.finditer(source):
            line = source[: match.start()].count("\n") + 1
            offenders.append(f"{path.relative_to(APP_DIR)}:{line}")

    assert not offenders, (
        "FOR UPDATE + FETCH FIRST no es válido en Oracle (ORA-02014). "
        "Usa .with_for_update().all() y toma la primera fila. Ofensores: "
        + ", ".join(offenders)
    )
