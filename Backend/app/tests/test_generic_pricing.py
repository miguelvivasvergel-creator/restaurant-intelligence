"""
Tests del motor de precios GENÉRICO (Pilar 1 — universalidad).

Cubren productos configurables de cualquier restaurante (no solo pizza):
hamburguesa con adiciones, café con tamaño/leche, sushi por pieza, combos.
Son tests de función pura: NO requieren base de datos.

La compatibilidad de la pizza vive en test_pizza_pricing.py; aquí solo se
verifica que el dispatcher enruta y que el modelo genérico calcula bien.
"""
import json

import pytest

from app.services.pricing_engine import compute_configurable_price


class FakeProduct:
    """Producto mínimo: solo lo que el motor de precio necesita."""
    def __init__(self, price, modifiers_config=None):
        self.price = price
        self.modifiers_config = (
            json.dumps(modifiers_config) if isinstance(modifiers_config, dict) else modifiers_config
        )


def sel(groups):
    """Atajo: serializa selected_options con formato {'groups': {...}}."""
    return json.dumps({"groups": groups})


BASE = 20000

# ── Hamburguesa: tamaño (single/tier) + adiciones (multi/sum) ────────────────────
BURGER_CFG = {
    "template": "generic",
    "option_groups": [
        {
            "name": "Tamaño", "selection": "single", "pricing": "highest",
            "options": [
                {"name": "Sencilla", "price_delta": 0},
                {"name": "Doble carne", "price_delta": 6000},
            ],
        },
        {
            "name": "Adiciones", "selection": "multi", "pricing": "sum",
            "options": [
                {"name": "Tocineta", "price_delta": 3000, "product_id": 12},
                {"name": "Huevo", "price_delta": 2000},
                {"name": "Queso extra", "price_delta": 2500},
            ],
        },
    ],
}


@pytest.mark.parametrize("groups,expected", [
    ({}, BASE),                                                       # sin opciones -> base
    ({"Tamaño": ["Sencilla"]}, BASE),                                # tamaño base
    ({"Tamaño": ["Doble carne"]}, BASE + 6000),                      # tier paga el delta
    ({"Adiciones": ["Tocineta", "Huevo"]}, BASE + 5000),             # multi suma cada una
    ({"Tamaño": ["Doble carne"],
      "Adiciones": ["Tocineta", "Queso extra"]}, BASE + 6000 + 5500),
])
def test_burger_pricing(groups, expected):
    p = FakeProduct(BASE, BURGER_CFG)
    assert compute_configurable_price(p, sel(groups)) == expected


def test_highest_only_counts_max():
    """En un grupo 'highest', elegir varias opciones cobra solo la más cara."""
    p = FakeProduct(BASE, BURGER_CFG)
    # (UI lo impediría en 'single', pero el servidor debe ser robusto igual)
    assert compute_configurable_price(p, sel({"Tamaño": ["Sencilla", "Doble carne"]})) == BASE + 6000


# ── Café: tamaño + tipo de leche + shots por cantidad ────────────────────────────
COFFEE_CFG = {
    "template": "generic",
    "option_groups": [
        {"name": "Tamaño", "pricing": "highest", "options": [
            {"name": "Pequeño", "price_delta": 0},
            {"name": "Grande", "price_delta": 2000},
        ]},
        {"name": "Leche", "pricing": "sum", "options": [
            {"name": "Entera", "price_delta": 0},
            {"name": "Deslactosada", "price_delta": 1500},
            {"name": "Almendras", "price_delta": 2500},
        ]},
        {"name": "Shots extra", "pricing": "sum", "options": [
            {"name": "Shot espresso", "price_delta": 1800},
        ]},
    ],
}


def test_coffee_with_quantity():
    """`qty` multiplica el delta (2 shots = 2 x 1800)."""
    p = FakeProduct(8000, COFFEE_CFG)
    groups = {
        "Tamaño": [{"name": "Grande", "qty": 1}],
        "Leche": [{"name": "Almendras", "qty": 1}],
        "Shots extra": [{"name": "Shot espresso", "qty": 2}],
    }
    assert compute_configurable_price(p, sel(groups)) == 8000 + 2000 + 2500 + 3600


# ── free_count: las N unidades más baratas se perdonan ───────────────────────────
def test_free_count_waives_cheapest():
    cfg = {
        "template": "generic",
        "option_groups": [
            {"name": "Toppings", "pricing": "sum", "free_count": 2, "options": [
                {"name": "A", "price_delta": 1000},
                {"name": "B", "price_delta": 2000},
                {"name": "C", "price_delta": 3000},
            ]},
        ],
    }
    p = FakeProduct(BASE, cfg)
    # 3 toppings (1000, 2000, 3000), 2 gratis (los más baratos) -> cobra solo 3000
    price = compute_configurable_price(p, sel({"Toppings": ["A", "B", "C"]}))
    assert price == BASE + 3000


# ── Robustez / seguridad ─────────────────────────────────────────────────────────
def test_unknown_option_ignored():
    """Una opción que el admin no declaró no puede subir (ni bajar) el precio."""
    p = FakeProduct(BASE, BURGER_CFG)
    assert compute_configurable_price(p, sel({"Adiciones": ["OpcionFalsa"]})) == BASE


def test_unknown_group_ignored():
    p = FakeProduct(BASE, BURGER_CFG)
    assert compute_configurable_price(p, sel({"GrupoInexistente": ["x"]})) == BASE


def test_options_at_root_tolerated():
    """Tolerancia: selecciones en la raíz de options (sin clave 'groups')."""
    p = FakeProduct(BASE, BURGER_CFG)
    payload = json.dumps({"Tamaño": ["Doble carne"]})
    assert compute_configurable_price(p, payload) == BASE + 6000


def test_non_configurable_returns_none():
    assert compute_configurable_price(FakeProduct(BASE, None), sel({"x": ["y"]})) is None


def test_invalid_json_returns_none():
    assert compute_configurable_price(FakeProduct(BASE, "{roto"), sel({"x": []})) is None


def test_generic_takes_precedence_over_pizza_when_both_present():
    """Si por error coexisten ambos esquemas, gana option_groups (genérico)."""
    cfg = dict(BURGER_CFG, flavor_groups=[{"name": "X", "price_impact": 99999, "flavors": ["z"]}])
    p = FakeProduct(BASE, cfg)
    assert compute_configurable_price(p, sel({"Tamaño": ["Doble carne"]})) == BASE + 6000
