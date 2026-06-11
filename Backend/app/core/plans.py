"""
app/core/plans.py

Catálogo de planes de suscripción de Rivelis y lógica PURA de feature gating.

Este módulo NO importa FastAPI ni SQLAlchemy a propósito: toda la lógica es de
función pura para poder testearla sin base de datos (ver test_plans.py), igual
que pricing_engine. La integración HTTP/BD vive en app/core/feature_gate.py.

Modelo de negocio:
- "esencial":  POS + caja + cocina + menú público (solo catálogo). 5 usuarios.
- "pro":       + pedidos online, inventario por recetas, bot WhatsApp, CRM,
               fidelización, auditoría y alertas. Usuarios ilimitados.
- "multisede": + dashboard multi-sede y facturación electrónica. Incluye 2 sedes.
- "fundador":  plan legado/grandfathered con TODO incluido. Es el default de las
               cuentas existentes para que NADA se rompa al introducir planes.

Estados de suscripción (plan_status):
- "active":   al día. Si plan_period_end existe y ya pasó + GRACE_DAYS → inactiva.
- "trial":    prueba gratuita hasta trial_ends_at.
- "past_due": en periodo de gracia (se trata como activa hasta GRACE_DAYS tras
              plan_period_end).
- "suspended" / "cancelled": inactiva → modo solo-lectura (nunca se borran datos).
"""
from datetime import datetime, timedelta
from typing import Optional

# ──────────────────────────────────────────────────────────────────────────────
# FEATURES (claves estables — el frontend y los routers las referencian)
# ──────────────────────────────────────────────────────────────────────────────
FEATURE_POS = "pos"                      # Punto de venta y caja
FEATURE_KITCHEN = "kitchen"              # Monitor de cocina en tiempo real
FEATURE_PUBLIC_MENU = "public_menu"      # Menú público (catálogo)
FEATURE_QR_TABLES = "qr_tables"          # QR por mesa
FEATURE_ONLINE_ORDERS = "online_orders"  # Pedidos desde el menú público
FEATURE_INVENTORY = "inventory"          # Inventario por ingredientes/recetas
FEATURE_PURCHASES = "purchases"          # Compras y proveedores
FEATURE_WHATSAPP_BOT = "whatsapp_bot"    # Bot de pedidos por WhatsApp (IA)
FEATURE_CRM = "crm"                      # Base de clientes
FEATURE_LOYALTY = "loyalty"              # Fidelización (puntos)
FEATURE_AUDIT = "audit"                  # Auditoría anti-fraude
FEATURE_ALERTS = "alerts"                # Alertas proactivas al dueño
FEATURE_MULTI_LOCATION = "multi_location"  # Dashboard multi-sede
FEATURE_DIAN = "dian"                    # Facturación electrónica

_FEATURES_ESENCIAL = {
    FEATURE_POS,
    FEATURE_KITCHEN,
    FEATURE_PUBLIC_MENU,
    FEATURE_QR_TABLES,
}

_FEATURES_PRO = _FEATURES_ESENCIAL | {
    FEATURE_ONLINE_ORDERS,
    FEATURE_INVENTORY,
    FEATURE_PURCHASES,
    FEATURE_WHATSAPP_BOT,
    FEATURE_CRM,
    FEATURE_LOYALTY,
    FEATURE_AUDIT,
    FEATURE_ALERTS,
}

_FEATURES_MULTISEDE = _FEATURES_PRO | {
    FEATURE_MULTI_LOCATION,
    FEATURE_DIAN,
}

# ──────────────────────────────────────────────────────────────────────────────
# CATÁLOGO DE PLANES (precios en pesos colombianos, COP/mes)
# ──────────────────────────────────────────────────────────────────────────────
DEFAULT_PLAN = "fundador"
GRACE_DAYS = 5          # días de gracia tras vencer el periodo antes de suspender
TRIAL_DAYS = 14         # duración de la prueba gratuita del plan Pro

PLANS = {
    "esencial": {
        "code": "esencial",
        "name": "Esencial",
        "price_cop_month": 99_000,
        "max_staff_users": 5,
        "whatsapp_conversations_month": 0,
        "features": _FEATURES_ESENCIAL,
        "description": "POS, caja y cocina en tiempo real. Menú público con QR (catálogo).",
        "public": True,
    },
    "pro": {
        "code": "pro",
        "name": "Pro",
        "price_cop_month": 199_000,
        "max_staff_users": None,
        "whatsapp_conversations_month": 500,
        "features": _FEATURES_PRO,
        "description": "Todo Esencial + pedidos online, inventario por recetas, bot de WhatsApp, CRM, fidelización y auditoría.",
        "public": True,
    },
    "multisede": {
        "code": "multisede",
        "name": "Multi-sede",
        "price_cop_month": 329_000,
        "max_staff_users": None,
        "whatsapp_conversations_month": None,  # ilimitado
        "features": _FEATURES_MULTISEDE,
        "description": "Todo Pro + dashboard multi-sede (incluye 2 sedes) y facturación electrónica.",
        "public": True,
    },
    "fundador": {
        "code": "fundador",
        "name": "Fundador",
        "price_cop_month": 0,
        "max_staff_users": None,
        "whatsapp_conversations_month": None,
        "features": _FEATURES_MULTISEDE,
        "description": "Acceso completo (cuentas fundadoras / legado).",
        "public": False,
    },
}


def get_plan(plan_code: Optional[str]) -> dict:
    """Devuelve la definición del plan. Un plan desconocido o nulo cae a
    'fundador' (acceso completo) para no romper restaurantes pre-existentes."""
    if not plan_code:
        return PLANS[DEFAULT_PLAN]
    return PLANS.get(str(plan_code).strip().lower(), PLANS[DEFAULT_PLAN])


def plan_features(plan_code: Optional[str]) -> set:
    return set(get_plan(plan_code)["features"])


def has_feature(plan_code: Optional[str], feature: str) -> bool:
    return feature in plan_features(plan_code)


def public_catalog() -> list:
    """Catálogo para la página de precios (sin planes internos como fundador)."""
    out = []
    for plan in PLANS.values():
        if not plan["public"]:
            continue
        out.append({
            "code": plan["code"],
            "name": plan["name"],
            "price_cop_month": plan["price_cop_month"],
            "max_staff_users": plan["max_staff_users"],
            "whatsapp_conversations_month": plan["whatsapp_conversations_month"],
            "features": sorted(plan["features"]),
            "description": plan["description"],
        })
    return out


def subscription_active(
    plan_status: Optional[str],
    trial_ends_at: Optional[datetime] = None,
    plan_period_end: Optional[datetime] = None,
    now: Optional[datetime] = None,
) -> bool:
    """¿La suscripción permite operar (escribir)?

    Sin datos de suscripción (BD aún no migrada o cuentas legado) se asume
    activa: la introducción de planes jamás debe tumbar a un cliente existente.
    """
    now = now or datetime.utcnow()
    status = (plan_status or "active").strip().lower()

    if status in ("suspended", "cancelled", "canceled"):
        return False

    if status == "trial":
        # Sin fecha de fin de trial registrada, no se castiga al cliente.
        return trial_ends_at is None or now <= trial_ends_at

    # "active" / "past_due": vigente hasta fin de periodo + gracia.
    if plan_period_end is not None:
        return now <= plan_period_end + timedelta(days=GRACE_DAYS)
    return True


def subscription_state(
    plan_code: Optional[str],
    plan_status: Optional[str],
    trial_ends_at: Optional[datetime] = None,
    plan_period_end: Optional[datetime] = None,
    now: Optional[datetime] = None,
) -> dict:
    """Estado completo de la suscripción para exponer por API."""
    now = now or datetime.utcnow()
    plan = get_plan(plan_code)
    active = subscription_active(plan_status, trial_ends_at, plan_period_end, now)

    days_left = None
    if (plan_status or "").strip().lower() == "trial" and trial_ends_at:
        days_left = max(0, (trial_ends_at - now).days)
    elif plan_period_end:
        days_left = (plan_period_end + timedelta(days=GRACE_DAYS) - now).days

    return {
        "plan": plan["code"],
        "plan_name": plan["name"],
        "price_cop_month": plan["price_cop_month"],
        "status": (plan_status or "active").strip().lower(),
        "active": active,
        # Suspendida = modo solo-lectura: puede consultar y exportar, no vender.
        "read_only": not active,
        "days_left": days_left,
        "max_staff_users": plan["max_staff_users"],
        "features": sorted(plan["features"]) if active else [],
    }
