"""
Motor de precios de productos configurables (Pilar 1 — universalidad).

Fuente de VERDAD del precio en el servidor. Nunca se confía en el precio que
envía el cliente (anti-fraude C1): el precio se reconstruye aquí a partir de
`product.modifiers_config` (config del admin, almacenada en BD) y de las
`selected_options` (lo que el cliente eligió).

Hay dos "templates" de producto configurable:

  - "pizza"   → grupos de sabores + porciones (geometría e inventario fraccional).
                Lógica histórica, intacta y blindada por tests de regresión.
  - "generic" → grupos de opciones reutilizables para CUALQUIER restaurante:
                hamburguesa (adiciones), café (tamaño + leche), sushi (por pieza),
                menú del día (opciones intercambiables)...

El dispatcher `compute_configurable_price` decide el template a partir de la
forma de la config, de modo que las configs de pizza existentes siguen
funcionando sin migración.

Todas las funciones son PURAS (sin BD), para poder testearlas en aislamiento.
"""
from __future__ import annotations

import json
from typing import Any, Optional


# ─────────────────────────────────────────────────────────────────────────────
# Helpers de parseo defensivo
# ─────────────────────────────────────────────────────────────────────────────
def _load_json(value: Any) -> Optional[dict]:
    """Carga un dict desde un str JSON o lo devuelve si ya es dict. None si falla."""
    if value is None:
        return None
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except (ValueError, TypeError):
            return None
        return parsed if isinstance(parsed, dict) else None
    return None


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


# ─────────────────────────────────────────────────────────────────────────────
# Template "generic": grupos de opciones reutilizables
# ─────────────────────────────────────────────────────────────────────────────
def _group_contribution(group: dict, selected: list) -> float:
    """
    Calcula cuánto suma al precio UN grupo de opciones, según lo seleccionado.

    `group` (config del admin):
        name        : str
        pricing     : "sum" (default) | "highest"
        free_count  : int (default 0) — nº de unidades gratis (se perdonan las
                      de menor price_delta, a favor del cliente).
        options     : [{ name, price_delta, product_id? }]

    `selected` (elección del cliente para este grupo):
        lista de { "name": str, "qty"?: int }  ó  lista de str (qty=1).

    Devuelve la contribución (>= 0) de este grupo al precio final.
    """
    pricing = (group.get("pricing") or "sum").lower()
    free_count = max(0, int(group.get("free_count", 0) or 0))

    # Mapa nombre -> price_delta (solo opciones declaradas por el admin; lo demás
    # se ignora para no permitir inyectar opciones falsas desde el cliente).
    option_price = {
        opt.get("name"): _as_float(opt.get("price_delta"), 0.0)
        for opt in (group.get("options") or [])
        if isinstance(opt, dict) and opt.get("name") is not None
    }

    # Expandir cada unidad seleccionada a su delta (respetando qty).
    deltas: list[float] = []
    for sel in selected or []:
        if isinstance(sel, str):
            name, qty = sel, 1
        elif isinstance(sel, dict):
            name = sel.get("name")
            qty = max(0, int(sel.get("qty", 1) or 0))
        else:
            continue
        if name not in option_price:
            continue  # opción inexistente -> no afecta el precio
        deltas.extend([option_price[name]] * qty)

    if not deltas:
        return 0.0

    if pricing == "highest":
        # Solo cuenta la opción más cara (modelo "tier", como tamaño de pizza).
        return max(deltas)

    # pricing == "sum": se cobran todas, perdonando las `free_count` más baratas.
    deltas.sort()  # ascendente: las primeras (más baratas) se perdonan
    chargeable = deltas[free_count:] if free_count else deltas
    return sum(chargeable)


def compute_generic_price(config: dict, base_price: float, options: dict) -> float:
    """
    Precio de un producto con template "generic".

    config["option_groups"]: lista de grupos (ver _group_contribution).
    options: { "groups": { groupName: [selección], ... } }  ó directamente
             { groupName: [selección] } por tolerancia.
    """
    groups = config.get("option_groups") or []
    selected_by_group = options.get("groups")
    if not isinstance(selected_by_group, dict):
        # Tolerancia: aceptar que las selecciones vengan en la raíz de options.
        selected_by_group = {k: v for k, v in options.items() if isinstance(v, list)}

    total = _as_float(base_price, 0.0)
    for group in groups:
        if not isinstance(group, dict):
            continue
        selected = selected_by_group.get(group.get("name"), [])
        total += _group_contribution(group, selected)

    return round(total, 2)


# ─────────────────────────────────────────────────────────────────────────────
# Template "pizza": grupos de sabores + porciones (lógica histórica intacta)
# ─────────────────────────────────────────────────────────────────────────────
def compute_pizza_price(product, config: dict, options: dict) -> float:
    """
    Recalcula el precio de una pizza, espejando exactamente la lógica del
    `PizzaBuilderModal.jsx`. Preservado verbatim del comportamiento histórico
    (blindado por test_pizza_pricing.py); cualquier cambio aquí es regresión.
    """
    base = _as_float(getattr(product, "price", 0), 0.0)
    flavor_groups = config.get("flavor_groups", []) or []
    free_flavors = config.get("free_flavors_count", 2)
    extra_flavor_price = _as_float(config.get("extra_flavor_price", 0), 0.0)
    mix_logic = config.get("mix_logic", "highest_tier")

    used_flavors = list({f for f in (options.get("flavors", []) or [])})
    used_extras = options.get("extras", []) or []

    # Mapa nombre_sabor -> {groupIndex, priceImpact, groupName} (sobre TODOS los grupos)
    flavor_index = {}
    for gi, g in enumerate(flavor_groups):
        for fname in (g.get("flavors", []) or []):
            flavor_index[fname] = {
                "groupIndex": gi,
                "priceImpact": _as_float(g.get("price_impact", 0), 0.0),
                "groupName": g.get("name") or "",
            }

    flavor_objs = [flavor_index[n] for n in used_flavors if n in flavor_index]

    # ── CÁLCULO DEL NIVEL DE PRECIO (3 modos, en orden de prioridad) ──────────
    promotions = config.get("promotions") or []
    if promotions:
        # MODELO DINÁMICO (configurable por el admin):
        #   base = nivel más caro entre los sabores elegidos
        #   + reglas de promoción por NOMBRE de grupo: "si hay >= min_count
        #     sabores del grupo X, cobrar como el grupo Y".
        impact = max([0.0] + [f["priceImpact"] for f in flavor_objs])
        impact_by_group = {(g.get("name") or ""): _as_float(g.get("price_impact", 0), 0.0)
                           for g in flavor_groups}
        for promo in promotions:
            grp = promo.get("group")
            target = promo.get("charge_as")
            min_count = int(promo.get("min_count", 2) or 2)
            cnt = sum(1 for f in flavor_objs if f["groupName"] == grp)
            if grp and target and cnt >= min_count and target in impact_by_group:
                impact = max(impact, impact_by_group[target])
        base += impact
    elif mix_logic == "special_to_additional_promotion":
        # LEGACY (índices fijos) — preserva el comportamiento de configs antiguas
        special_count = sum(1 for f in flavor_objs if f["groupIndex"] == 1)
        adicional_count = sum(1 for f in flavor_objs if f["groupIndex"] == 2)
        impact_1 = _as_float(flavor_groups[1].get("price_impact", 0), 0.0) if len(flavor_groups) > 1 else 0
        impact_2 = _as_float(flavor_groups[2].get("price_impact", 0), 0.0) if len(flavor_groups) > 2 else 0
        if adicional_count > 0:
            base += impact_2
        elif special_count >= 2:
            base += impact_2
        elif special_count == 1:
            base += impact_1
    else:
        # highest_tier: gana el mayor impacto de los sabores usados
        impacts = [f["priceImpact"] for f in flavor_objs]
        base += max([0.0] + impacts)

    # Sabores extra más allá de la cuota gratuita
    extra_flavor_count = max(0, len(used_flavors) - int(free_flavors))
    base += extra_flavor_count * extra_flavor_price

    # Extras / adicionales (borde de queso, etc.): cada uno suma el price_impact del grupo de extras
    extras_group = None
    for g in flavor_groups:
        n = (g.get("name") or "").lower()
        if n in ("adicionales", "adicional", "extras") or "borde" in n:
            extras_group = g
            break
    if extras_group and used_extras:
        ep = _as_float(extras_group.get("price_impact", 0), 0.0)
        base += len(used_extras) * ep

    return round(base, 2)


# ─────────────────────────────────────────────────────────────────────────────
# Dispatcher público
# ─────────────────────────────────────────────────────────────────────────────
def compute_configurable_price(product, selected_options) -> Optional[float]:
    """
    Punto de entrada único. Devuelve el precio unitario autoritativo de un
    producto configurable, o None si el producto NO es configurable o no hay
    datos suficientes (en cuyo caso el llamador usa `product.price`).

    Selecciona el template según la forma de la config:
      - `option_groups` presente  -> motor genérico (cualquier restaurante).
      - `flavor_groups`  presente  -> motor de pizza (retrocompatible).
    """
    config = _load_json(getattr(product, "modifiers_config", None))
    options = _load_json(selected_options)
    if not config or not options:
        return None

    if config.get("option_groups"):
        return compute_generic_price(config, getattr(product, "price", 0), options)

    if config.get("flavor_groups"):
        return compute_pizza_price(product, config, options)

    return None
