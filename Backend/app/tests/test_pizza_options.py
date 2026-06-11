"""
Tests del resolutor de sabores de pizza (Fase 1 — soporte de inventario).

Función pura: NO requiere base de datos. Verifica el enlace sabor -> producto,
la disponibilidad según stock/receta y la forma de la respuesta que consume el
constructor de pizzas del frontend.
"""
from app.services.pizza_options import resolve_pizza_options, is_extras_group


PRODUCT_VIEW = {
    "id": 1,
    "name": "Pizza Familiar",
    "price": 30000,
    "image_url": "http://img/pizza.jpg",
    "description": "Masa artesanal",
}

CONFIG = {
    "slice_count": 8,
    "free_flavors_count": 2,
    "extra_flavor_price": 4000,
    "max_flavors": 3,
    "flavor_groups": [
        {"name": "Tradicionales", "price_impact": 0, "flavors": ["Hawaiana", "Pepperoni"]},
        {"name": "Especiales", "price_impact": 6000, "flavors": ["Mexicana", "SinProducto"]},
        {"name": "Borde", "price_impact": 3000, "flavors": ["Borde de queso"]},
    ],
}

CATALOG = [
    {"id": 101, "name": "Hawaiana", "price": 0, "image_url": "h.jpg", "description": "Piña y jamón"},
    {"id": 102, "name": "Pepperoni", "price": 0, "image_url": "p.jpg", "description": None},
    {"id": 103, "name": "Mexicana", "price": 0, "image_url": "m.jpg", "description": None},
    {"id": 104, "name": "Borde de queso", "price": 0, "image_url": None, "description": None},
]


def _resolve(recipe_ids, stock_map):
    return resolve_pizza_options(PRODUCT_VIEW, CONFIG, CATALOG, recipe_ids, stock_map)


def _flavor(result, name):
    for g in result["flavor_groups"]:
        for f in g["flavors"]:
            if f["name"] == name:
                return f
    raise AssertionError(f"sabor {name} no encontrado")


def test_product_metadata_resuelta():
    res = _resolve(set(), {})
    p = res["product"]
    assert p["id"] == 1
    assert p["slice_count"] == 8
    assert p["free_flavors_count"] == 2
    assert p["extra_flavor_price"] == 4000
    assert p["max_flavors"] == 3
    assert p["image_url"] == "http://img/pizza.jpg"


def test_sabor_con_receta_y_stock_disponible():
    res = _resolve({101}, {101: 5})
    f = _flavor(res, "Hawaiana")
    assert f["product_id"] == 101
    assert f["image_url"] == "h.jpg"
    assert f["description"] == "Piña y jamón"
    assert f["tracks_inventory"] is True
    assert f["stock_disponible"] == 5
    assert f["available"] is True


def test_sabor_con_receta_sin_stock_se_agota():
    res = _resolve({101}, {101: 0})
    f = _flavor(res, "Hawaiana")
    assert f["tracks_inventory"] is True
    assert f["stock_disponible"] == 0
    assert f["available"] is False


def test_sabor_sin_receta_siempre_disponible():
    # Pepperoni existe como producto pero no tiene receta -> no controla inventario
    res = _resolve(set(), {})
    f = _flavor(res, "Pepperoni")
    assert f["product_id"] == 102
    assert f["tracks_inventory"] is False
    assert f["stock_disponible"] is None
    assert f["available"] is True


def test_sabor_sin_producto_vinculado():
    res = _resolve(set(), {})
    f = _flavor(res, "SinProducto")
    assert f["product_id"] is None
    assert f["image_url"] is None
    assert f["tracks_inventory"] is False
    assert f["available"] is True


def test_emparejamiento_por_nombre_insensible_a_mayusculas_y_espacios():
    config = {
        "flavor_groups": [
            {"name": "G", "price_impact": 0, "flavors": ["  hawaiana  "]},
        ],
    }
    res = resolve_pizza_options(PRODUCT_VIEW, config, CATALOG, {101}, {101: 3})
    f = res["flavor_groups"][0]["flavors"][0]
    assert f["product_id"] == 101  # casa con "Hawaiana" pese a espacios/minúsculas


def test_emparejamiento_tolera_prefijo_sabor():
    # Caso REAL: la config dice "Hawaiana" pero el producto es "Sabor Hawaiana".
    config = {
        "flavor_groups": [
            {"name": "Tradicionales", "price_impact": 0, "flavors": ["Hawaiana", "Pollo"]},
        ],
    }
    catalog = [
        {"id": 201, "name": "Sabor Hawaiana", "price": 0, "image_url": "sh.jpg", "description": None},
        {"id": 202, "name": "Sabor Pollo", "price": 0, "image_url": None, "description": None},
    ]
    res = resolve_pizza_options(PRODUCT_VIEW, config, catalog, {201, 202}, {201: 3, 202: 0})
    flavors = res["flavor_groups"][0]["flavors"]
    haw = next(f for f in flavors if "Hawaiana" in f["name"])
    pollo = next(f for f in flavors if "Pollo" in f["name"])
    assert haw["product_id"] == 201          # emparejó pese al prefijo "Sabor "
    assert haw["available"] is True
    assert pollo["product_id"] == 202
    assert pollo["available"] is False        # con receta y stock 0 -> agotado


def test_emparejamiento_prefijo_inverso():
    # La config dice "Sabor Hawaiana" y el producto es "Hawaiana" (caso inverso).
    config = {"flavor_groups": [{"name": "G", "price_impact": 0, "flavors": ["Sabor Hawaiana"]}]}
    catalog = [{"id": 301, "name": "Hawaiana", "price": 0, "image_url": None, "description": None}]
    res = resolve_pizza_options(PRODUCT_VIEW, config, catalog, set(), {})
    assert res["flavor_groups"][0]["flavors"][0]["product_id"] == 301


def test_product_id_manda_sobre_nombre_renombrado():
    # A prueba de balas: la config guarda el nombre VIEJO + el product_id.
    # El producto fue renombrado. Debe enlazar igual por id.
    config = {
        "flavor_groups": [
            {"name": "G", "price_impact": 0, "flavors": ["Hawaiana Vieja"], "product_ids": [101]},
        ],
    }
    catalog = [{"id": 101, "name": "Hawaiana Renombrada", "price": 0, "image_url": "x.jpg", "description": None}]
    res = resolve_pizza_options(PRODUCT_VIEW, config, catalog, {101}, {101: 7})
    f = res["flavor_groups"][0]["flavors"][0]
    assert f["product_id"] == 101                 # enlazó por id pese al nombre distinto
    assert f["name"] == "Hawaiana Renombrada"     # devuelve el nombre actual del producto
    assert f["available"] is True


def test_product_ids_desalineados_caen_a_nombre():
    # product_ids más corto que flavors: el sabor sin id usa emparejamiento por nombre.
    config = {
        "flavor_groups": [
            {"name": "G", "price_impact": 0, "flavors": ["Hawaiana", "Pepperoni"], "product_ids": [101]},
        ],
    }
    catalog = [
        {"id": 101, "name": "Hawaiana", "price": 0, "image_url": None, "description": None},
        {"id": 102, "name": "Pepperoni", "price": 0, "image_url": None, "description": None},
    ]
    res = resolve_pizza_options(PRODUCT_VIEW, config, catalog, set(), {})
    flavors = res["flavor_groups"][0]["flavors"]
    assert flavors[0]["product_id"] == 101  # por id
    assert flavors[1]["product_id"] == 102  # por nombre (no tenía id en la config)


def test_grupo_de_extras_marcado():
    res = _resolve(set(), {})
    grupos = {g["name"]: g for g in res["flavor_groups"]}
    assert grupos["Borde"]["is_extras"] is True
    assert grupos["Tradicionales"]["is_extras"] is False


def test_is_extras_group_criterios():
    assert is_extras_group({"name": "Adicionales"}) is True
    assert is_extras_group({"name": "EXTRAS"}) is True
    assert is_extras_group({"name": "Borde relleno"}) is True
    assert is_extras_group({"name": "Tradicionales"}) is False
