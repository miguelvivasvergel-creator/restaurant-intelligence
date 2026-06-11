"""
Tests de función pura de facturación colombiana (app/core/fiscal.py).
Sin base de datos, igual que test_plans y test_billing.
"""
from app.core import fiscal


# ──────────────────────────────────────────────────────────────────────────────
# Discriminación de impuesto incluido en el precio
# ──────────────────────────────────────────────────────────────────────────────

def test_inc8_discrimina_hacia_atras():
    """Total $44.000 con INC 8% incluido: base 40.740,74 → redondeada 40.740.74"""
    b = fiscal.tax_breakdown(44_000, "inc8")
    assert b["mode"] == "inc8"
    assert b["label"] == "Impoconsumo 8%"
    assert b["base"] == round(44_000 / 1.08, 2)
    assert b["tax"] == round(44_000 - b["base"], 2)
    # base + impuesto SIEMPRE suma el total exacto
    assert round(b["base"] + b["tax"], 2) == 44_000


def test_iva19_discrimina_hacia_atras():
    b = fiscal.tax_breakdown(119_000, "iva19")
    assert b["base"] == 100_000.0
    assert b["tax"] == 19_000.0
    assert b["label"] == "IVA 19%"


def test_none_no_discrimina():
    b = fiscal.tax_breakdown(50_000, "none")
    assert b["base"] == 50_000.0
    assert b["tax"] == 0.0
    assert b["label"] is None


def test_modo_desconocido_o_nulo_cae_a_none():
    """Una config corrupta jamás puede romper una venta ni inventar impuestos."""
    assert fiscal.tax_breakdown(10_000, "inc-99")["tax"] == 0.0
    assert fiscal.tax_breakdown(10_000, None)["tax"] == 0.0
    assert fiscal.normalize_tax_mode("  INC8 ") == "inc8"


def test_total_cero_o_nulo():
    b = fiscal.tax_breakdown(0, "inc8")
    assert b["base"] == 0.0 and b["tax"] == 0.0
    b = fiscal.tax_breakdown(None, "inc8")
    assert b["total"] == 0.0


def test_suma_exacta_con_centavos_dificiles():
    """Casos donde el redondeo podría descuadrar un centavo."""
    for total in (10_001, 33_333, 99_999.99, 7):
        for mode in ("inc8", "iva19"):
            b = fiscal.tax_breakdown(total, mode)
            assert round(b["base"] + b["tax"], 2) == round(float(total), 2)


# ──────────────────────────────────────────────────────────────────────────────
# Propina sugerida (voluntaria)
# ──────────────────────────────────────────────────────────────────────────────

def test_propina_sugerida_10_pct():
    assert fiscal.suggested_tip(44_000, 10) == 4_400.0


def test_propina_cero_o_invalida_no_sugiere():
    assert fiscal.suggested_tip(44_000, 0) == 0.0
    assert fiscal.suggested_tip(44_000, None) == 0.0
    assert fiscal.suggested_tip(44_000, -5) == 0.0
    assert fiscal.suggested_tip(44_000, "abc") == 0.0


# ──────────────────────────────────────────────────────────────────────────────
# Número fiscal consecutivo
# ──────────────────────────────────────────────────────────────────────────────

def test_formato_numero_fiscal():
    assert fiscal.format_fiscal_number("POS", 1234) == "POS-00001234"
    assert fiscal.format_fiscal_number("pos", 1) == "POS-00000001"


def test_prefijo_nulo_o_sucio_se_sanea():
    assert fiscal.format_fiscal_number(None, 7) == "POS-00000007"
    assert fiscal.format_fiscal_number("  fe-1! ", 7) == "FE1-00000007"
    # prefijo demasiado largo se trunca a 10
    assert fiscal.format_fiscal_number("ABCDEFGHIJKLM", 1).startswith("ABCDEFGHIJ-")
