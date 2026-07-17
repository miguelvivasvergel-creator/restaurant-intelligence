"""
Configuración del bot de WhatsApp por restaurante.

Cada restaurante guarda en ``restaurants.bot_config`` (CLOB) un JSON con sus
ajustes del bot. Si está vacío o es inválido se usan los valores por defecto de
``DEFAULT_BOT_CONFIG``, de modo que un restaurante sin configurar se comporta
exactamente como antes (pesos colombianos y zonas con las tarifas históricas).

Estructura del JSON::

    {
      "delivery": {
        "mode": "zones" | "flat",
        "flat_fee": 5000,
        "zone_fees": {"cerca": 5000, "medio": 7000, "lejos": 9000, "desconocido": 6000},
        "peak_surcharge": 1500,
        "peak_start_hour": 19,
        "peak_end_hour": 22,
        "peak_end_minute": 30
      },
      "eta_min_minutes": 30,
      "eta_max_minutes": 50,
      "currency": "COP",
      "greeting": null   # null => el bot genera un saludo neutro
    }
"""
import copy
import json
import logging
from datetime import datetime
from typing import Any, Dict, Optional

logger = logging.getLogger("app.core.bot_config")

DEFAULT_BOT_CONFIG: Dict[str, Any] = {
    "delivery": {
        "mode": "zones",
        "flat_fee": 5000.0,
        "zone_fees": {
            "cerca": 5000.0,
            "medio": 7000.0,
            "lejos": 9000.0,
            "desconocido": 6000.0,
        },
        "peak_surcharge": 1500.0,
        "peak_start_hour": 19,
        "peak_end_hour": 22,
        "peak_end_minute": 30,
    },
    "eta_min_minutes": 30,
    "eta_max_minutes": 50,
    "currency": "COP",
    "greeting": None,
}


def _deep_merge(base: Dict[str, Any], override: Dict[str, Any]) -> Dict[str, Any]:
    """Mezcla recursiva: ``override`` pisa a ``base`` solo en las claves que trae.

    Devuelve un dict nuevo; no muta los argumentos.
    """
    result = copy.deepcopy(base)
    for key, value in override.items():
        if key in result and isinstance(result[key], dict) and isinstance(value, dict):
            result[key] = _deep_merge(result[key], value)
        else:
            result[key] = value
    return result


def get_bot_config(restaurant) -> Dict[str, Any]:
    """Devuelve la config del bot del restaurante mezclada con los defaults.

    Tolera JSON ausente o malformado: en ese caso cae a ``DEFAULT_BOT_CONFIG``
    para que el bot nunca se rompa por una configuración inválida.
    """
    raw = getattr(restaurant, "bot_config", None)
    if not raw:
        return copy.deepcopy(DEFAULT_BOT_CONFIG)
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            raise ValueError("bot_config no es un objeto JSON")
        return _deep_merge(DEFAULT_BOT_CONFIG, parsed)
    except (ValueError, TypeError) as exc:
        logger.warning(
            "bot_config inválido para restaurante %s, usando defaults: %s",
            getattr(restaurant, "id", "?"), exc,
        )
        return copy.deepcopy(DEFAULT_BOT_CONFIG)


def compute_delivery_fee(
    config: Dict[str, Any], zone: str, *, now: Optional[datetime] = None
) -> float:
    """Calcula el costo del domicilio según la configuración del restaurante.

    - ``mode == "flat"``: tarifa única para todos.
    - ``mode == "zones"``: tarifa por zona (cerca/medio/lejos/desconocido).

    Suma el recargo de hora pico si la hora actual cae dentro de la franja
    configurada.
    """
    delivery = config.get("delivery", {})
    mode = delivery.get("mode", "zones")

    if mode == "flat":
        base_fee = float(delivery.get("flat_fee", 0) or 0)
    else:
        zone_fees = delivery.get("zone_fees", {})
        key = (zone or "desconocido").lower().strip()
        base_fee = float(zone_fees.get(key, zone_fees.get("desconocido", 0)) or 0)

    now = now or datetime.now()
    surcharge = 0.0
    start = delivery.get("peak_start_hour")
    end = delivery.get("peak_end_hour")
    end_minute = delivery.get("peak_end_minute", 0)
    if start is not None and end is not None:
        in_peak = start <= now.hour <= end
        if now.hour == end and now.minute > end_minute:
            in_peak = False
        if in_peak:
            surcharge = float(delivery.get("peak_surcharge", 0) or 0)

    return base_fee + surcharge


def format_money(value: float, currency: str = "COP") -> str:
    """Formatea un monto según la moneda configurada.

    Para COP usa el formato local (20.000). Para otras monedas usa separador de
    miles con coma (estilo internacional). Es deliberadamente simple: el bot
    solo necesita un número legible, no formato contable completo.
    """
    amount = int(value or 0)
    if (currency or "COP").upper() == "COP":
        return f"{amount:,}".replace(",", ".")
    return f"{amount:,}"
