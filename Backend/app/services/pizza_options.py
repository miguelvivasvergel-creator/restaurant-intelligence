"""
Resolución de sabores de pizza para el constructor (menú público / WaiterPortal).

Toma la `modifiers_config` del producto pizza y el catálogo de productos
'Sabores Pizza' del restaurante, y devuelve los grupos de sabores con cada sabor
RESUELTO a su producto real: id, foto, descripción, stock y disponibilidad.

Es la FUENTE DE VERDAD del enlace sabor -> producto:
  - el frontend ya no adivina el sabor por nombre (foto/descr/stock vienen listos),
  - el `product_id` resuelto es el que habilita el descuento de inventario
    fraccional por porción (`slice_assignments` en sale_service).

Todas las funciones son PURAS (sin BD), para poder testearlas en aislamiento
(igual que pricing_engine). El endpoint en routers/products.py es la capa fina
que consulta la BD y delega aquí.
"""
from __future__ import annotations

from typing import Any

from app.services.pricing_engine import _as_float


def _normalize(name: Any) -> str:
    """Normaliza un nombre para emparejar sabor <-> producto (trim + casefold)."""
    return name.strip().casefold() if isinstance(name, str) else ""


# Prefijos que suele tener el PRODUCTO de inventario pero no el sabor en la config
# (o viceversa). El admin escribe el sabor como "Hawaiana" y crea el producto como
# "Sabor Hawaiana": deben emparejar igual. Se comparan ambas formas.
_FLAVOR_PREFIXES = ("sabor ", "sabores ")


def _strip_flavor_prefix(normalized: str) -> str:
    for pref in _FLAVOR_PREFIXES:
        if normalized.startswith(pref):
            return normalized[len(pref):].strip()
    return normalized


def is_extras_group(group: dict) -> bool:
    """
    Detecta el grupo de extras/adicionales (borde de queso, etc.).
    Mismo criterio que pricing_engine.compute_pizza_price, para que el grupo que
    el motor cobra como 'extra' sea exactamente el que el frontend pinta como tal.
    """
    n = (group.get("name") or "").lower()
    return n in ("adicionales", "adicional", "extras") or "borde" in n


def resolve_pizza_options(
    product_view: dict,
    config: dict,
    flavor_catalog: list,
    recipe_ids: set,
    stock_map: dict,
) -> dict:
    """
    Construye la estructura lista para el constructor de pizzas.

    Args:
        product_view  : dict {id, name, price, image_url, description} del producto pizza.
        config        : dict de `modifiers_config` ya parseado (con flavor_groups, ...).
        flavor_catalog: lista de dicts {id, name, price, image_url, description} de los
                        productos de categoría 'Sabores Pizza' del restaurante.
        recipe_ids    : set de product_ids que tienen receta (es decir, controlan
                        inventario). Un sabor sin receta NO se agota nunca.
        stock_map     : dict {product_id: stock_disponible} precalculado en bloque.

    Reglas de disponibilidad de un sabor:
        - sin producto vinculado  -> disponible siempre (sin foto ni inventario).
        - producto sin receta      -> disponible siempre (no controla inventario).
        - producto con receta       -> disponible solo si stock_disponible > 0.
    """
    # Índice tolerante al prefijo "Sabor ": cada producto se indexa por su nombre
    # normalizado Y por su versión sin prefijo, para que "Hawaiana" empareje con
    # el producto "Sabor Hawaiana" (y viceversa).
    by_name = {}
    by_id = {}
    for p in (flavor_catalog or []):
        pid = p.get("id")
        if pid is not None:
            by_id[pid] = p
        key = _normalize(p.get("name"))
        if not key:
            continue
        by_name.setdefault(key, p)
        stripped = _strip_flavor_prefix(key)
        if stripped and stripped != key:
            by_name.setdefault(stripped, p)

    def resolve_flavor(name: Any, product_id: Any = None) -> dict:
        # A prueba de balas: si la config trae el product_id, manda el id
        # (inmune a renombres). Si no, se cae al emparejamiento por nombre.
        prod = by_id.get(product_id) if product_id is not None else None
        if prod is None:
            norm = _normalize(name)
            prod = by_name.get(norm) or by_name.get(_strip_flavor_prefix(norm))
        if not prod:
            # Sabor escrito a mano sin producto 'Sabores Pizza' que lo respalde:
            # se muestra, pero sin foto ni control de inventario.
            return {
                "name": name,
                "product_id": None,
                "price": None,
                "image_url": None,
                "description": None,
                "stock_disponible": None,
                "tracks_inventory": False,
                "available": True,
            }
        tracks = prod.get("id") in recipe_ids
        stock = int(stock_map.get(prod.get("id"), 0) or 0)
        return {
            "name": prod.get("name"),
            "product_id": prod.get("id"),
            "price": _as_float(prod.get("price")),
            "image_url": prod.get("image_url"),
            "description": prod.get("description"),
            "stock_disponible": stock if tracks else None,
            "tracks_inventory": tracks,
            "available": (stock > 0) if tracks else True,
        }

    groups = []
    for g in (config.get("flavor_groups") or []):
        if not isinstance(g, dict):
            continue
        flavors_arr = g.get("flavors") or []
        product_ids = g.get("product_ids") or []  # alineado por índice (opcional)
        groups.append({
            "name": g.get("name") or "",
            "price_impact": _as_float(g.get("price_impact", 0)),
            "is_extras": is_extras_group(g),
            "flavors": [
                resolve_flavor(fn, product_ids[i] if i < len(product_ids) else None)
                for i, fn in enumerate(flavors_arr)
            ],
        })

    return {
        "product": {
            "id": product_view.get("id"),
            "name": product_view.get("name"),
            "price": _as_float(product_view.get("price")),
            "image_url": product_view.get("image_url"),
            "description": product_view.get("description"),
            "slice_count": int(config.get("slice_count", 8) or 8),
            "free_flavors_count": int(config.get("free_flavors_count", 2) or 2),
            "extra_flavor_price": _as_float(config.get("extra_flavor_price", 0)),
            "max_flavors": int(config.get("max_flavors", 0) or 0),
            "mix_logic": config.get("mix_logic", "highest_tier"),
            "promotions": config.get("promotions", []) or [],
        },
        "flavor_groups": groups,
    }
