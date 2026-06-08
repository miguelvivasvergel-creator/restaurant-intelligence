"""
Tests del motor de precios de productos configurables (Pizza Builder).

Blindan la lógica MÁS sensible (cálculo de precio en el servidor, anti-fraude C1)
contra regresiones. Son tests de función pura: NO requieren base de datos.
"""
import json
import pytest

from app.services.sale_service import _compute_configurable_product_price, PAYMENT_METHOD_MAP


class FakeProduct:
    """Producto mínimo: solo lo que la función de precio necesita."""
    def __init__(self, price, modifiers_config=None):
        self.price = price
        self.modifiers_config = (
            json.dumps(modifiers_config) if isinstance(modifiers_config, dict) else modifiers_config
        )


def opts(flavors, extras=None):
    return json.dumps({"flavors": flavors, "extras": extras or []})


# ── Configuración dinámica (el caso del usuario: 3 niveles + promoción) ─────────
DYNAMIC_CFG = {
    "flavor_groups": [
        {"name": "Sencillos", "price_impact": 0, "flavors": ["Hawaiana", "Pepperoni"]},
        {"name": "Especiales", "price_impact": 5000, "flavors": ["Pollo", "Carnes"]},
        {"name": "De la Casa", "price_impact": 10000, "flavors": ["Mexicana", "Cuatro Quesos"]},
        {"name": "Adicionales", "price_impact": 6000, "flavors": ["Borde de Queso"]},
    ],
    "free_flavors_count": 2,
    "max_flavors": 2,
    "extra_flavor_price": 5000,
    "promotions": [{"group": "Especiales", "min_count": 2, "charge_as": "De la Casa"}],
}
BASE = 30000


@pytest.mark.parametrize("flavors,extras,expected", [
    (["Pollo", "Carnes"], [], 40000),               # 2 especiales -> promo De la Casa
    (["Pollo", "Hawaiana"], [], 35000),             # especial + sencillo -> el más caro
    (["Mexicana", "Hawaiana"], [], 40000),          # de la casa + sencillo -> de la casa
    (["Hawaiana", "Pepperoni"], [], 30000),         # 2 sencillos -> base
    (["Pollo"], [], 35000),                         # 1 especial
    (["Pollo", "Carnes"], ["Borde de Queso"], 46000),  # promo + extra (+6000)
])
def test_dynamic_pricing(flavors, extras, expected):
    p = FakeProduct(BASE, DYNAMIC_CFG)
    assert _compute_configurable_product_price(p, opts(flavors, extras)) == expected


def test_promotion_needs_min_count():
    """1 especial NO dispara la promoción (necesita 2)."""
    p = FakeProduct(BASE, DYNAMIC_CFG)
    assert _compute_configurable_product_price(p, opts(["Pollo", "Hawaiana"])) == 35000


def test_extra_flavor_charge_beyond_free():
    """Un 3er sabor distinto cobra extra_flavor_price (free=2)."""
    cfg = dict(DYNAMIC_CFG, max_flavors=0)  # sin límite duro para esta prueba
    p = FakeProduct(BASE, cfg)
    # Sencillo + Sencillo + De la Casa: nivel = de la casa (10000) + 1 extra (5000)
    price = _compute_configurable_product_price(p, opts(["Hawaiana", "Pepperoni", "Mexicana"]))
    assert price == BASE + 10000 + 5000


# ── Modo "highest_tier" (sin promociones) ───────────────────────────────────────
def test_highest_tier_no_promotions():
    cfg = {
        "flavor_groups": [
            {"name": "A", "price_impact": 0, "flavors": ["a1"]},
            {"name": "B", "price_impact": 8000, "flavors": ["b1"]},
        ],
        "free_flavors_count": 2,
        "mix_logic": "highest_tier",
    }
    p = FakeProduct(BASE, cfg)
    assert _compute_configurable_product_price(p, opts(["a1", "b1"])) == BASE + 8000


# ── Compatibilidad con configs antiguas (legacy mix_logic) ──────────────────────
def test_legacy_special_to_additional_promotion():
    """Config vieja con índices fijos: 2 del grupo[1] suben al precio del grupo[2]."""
    cfg = {
        "flavor_groups": [
            {"name": "Tradicionales", "price_impact": 0, "flavors": ["t1", "t2"]},
            {"name": "Especiales", "price_impact": 5000, "flavors": ["e1", "e2"]},
            {"name": "Adicionales", "price_impact": 10000, "flavors": ["Borde"]},
        ],
        "free_flavors_count": 2,
        "mix_logic": "special_to_additional_promotion",
    }
    p = FakeProduct(BASE, cfg)
    assert _compute_configurable_product_price(p, opts(["e1", "e2"])) == BASE + 10000
    assert _compute_configurable_product_price(p, opts(["e1", "t1"])) == BASE + 5000


# ── Seguridad / robustez ────────────────────────────────────────────────────────
def test_non_configurable_returns_none():
    """Producto sin modifiers_config -> None (el llamador usa product.price)."""
    assert _compute_configurable_product_price(FakeProduct(BASE, None), opts(["x"])) is None


def test_invalid_json_returns_none():
    p = FakeProduct(BASE, "{ esto no es json")
    assert _compute_configurable_product_price(p, opts(["x"])) is None


def test_no_selected_options_returns_none():
    p = FakeProduct(BASE, DYNAMIC_CFG)
    assert _compute_configurable_product_price(p, None) is None


def test_unknown_flavors_ignored():
    """Sabores que no existen en ningún grupo no suben el precio."""
    p = FakeProduct(BASE, DYNAMIC_CFG)
    assert _compute_configurable_product_price(p, opts(["NoExiste"])) == BASE


# ── Normalización de métodos de pago ────────────────────────────────────────────
@pytest.mark.parametrize("raw,expected", [
    ("efectivo", "cash"), ("EFECTIVO", "cash"), ("tarjeta", "card"),
    ("credito", "card"), ("debito", "card"), ("transferencia", "transfer"),
    ("nequi", "nequi"), ("daviplata", "daviplata"),
])
def test_payment_method_map(raw, expected):
    assert PAYMENT_METHOD_MAP.get(raw.lower().strip()) == expected
