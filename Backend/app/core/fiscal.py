"""
app/core/fiscal.py

Lógica PURA de facturación colombiana (documento equivalente POS).

Modelo de impuesto INCLUIDO en el precio (estándar en restaurantes): el precio
de carta ya contiene el impuesto, así que la tirilla lo discrimina hacia atrás:
    base = total / (1 + tasa)      impuesto = total - base

Modos soportados (config por restaurante, columna restaurants.tax_mode):
- "none":  no discrimina impuesto (default — régimen simple / sin definir).
- "inc8":  Impoconsumo 8% (restaurantes y bares no franquicia).
- "iva19": IVA 19% (franquicias y catering).

Sin FastAPI ni SQLAlchemy a propósito: testeable sin BD (test_fiscal.py),
igual que plans.py y pricing_engine.py.
"""
from typing import Optional

TAX_MODES = {
    "none": {"rate": 0.0, "label": None},
    "inc8": {"rate": 0.08, "label": "Impoconsumo 8%"},
    "iva19": {"rate": 0.19, "label": "IVA 19%"},
}

DEFAULT_TAX_MODE = "none"
DEFAULT_TIP_PCT = 10
DEFAULT_INVOICE_PREFIX = "POS"


def normalize_tax_mode(mode: Optional[str]) -> str:
    """Modo desconocido o nulo cae a 'none' (jamás romper una venta por config)."""
    if not mode:
        return DEFAULT_TAX_MODE
    mode = str(mode).strip().lower()
    return mode if mode in TAX_MODES else DEFAULT_TAX_MODE


def tax_breakdown(total: float, tax_mode: Optional[str]) -> dict:
    """Discrimina el impuesto incluido en el total.

    Devuelve {mode, rate, label, base, tax, total}. Con mode 'none',
    base == total y tax == 0 (la tirilla no muestra la línea de impuesto).
    base + tax siempre suma exactamente el total (tax = total - base).
    """
    mode = normalize_tax_mode(tax_mode)
    rate = TAX_MODES[mode]["rate"]
    total = round(float(total or 0), 2)

    if rate <= 0:
        return {"mode": mode, "rate": 0.0, "label": None,
                "base": total, "tax": 0.0, "total": total}

    base = round(total / (1 + rate), 2)
    tax = round(total - base, 2)
    return {"mode": mode, "rate": rate, "label": TAX_MODES[mode]["label"],
            "base": base, "tax": tax, "total": total}


def suggested_tip(total: float, pct: Optional[int]) -> float:
    """Propina sugerida. pct 0/None/negativo = no sugerir (devuelve 0).

    En Colombia la propina es VOLUNTARIA y debe informarse así; la tirilla la
    muestra como sugerencia separada, nunca sumada al total.
    """
    try:
        pct = int(pct) if pct is not None else 0
    except (TypeError, ValueError):
        pct = 0
    if pct <= 0:
        return 0.0
    return round(float(total or 0) * pct / 100.0, 2)


def format_fiscal_number(prefix: Optional[str], number: int) -> str:
    """Número fiscal legible: 'POS-00001234'. Prefijo saneado a [A-Z0-9]."""
    clean = "".join(ch for ch in str(prefix or DEFAULT_INVOICE_PREFIX).upper() if ch.isalnum())
    clean = clean[:10] or DEFAULT_INVOICE_PREFIX
    return f"{clean}-{int(number):08d}"
