"""
Tests de función pura del catálogo de planes y la lógica de suscripción
(app/core/plans.py). Sin base de datos, igual que test_generic_pricing.
"""
from datetime import datetime, timedelta

import pytest

from app.core import plans


NOW = datetime(2026, 6, 11, 12, 0, 0)


# ──────────────────────────────────────────────────────────────────────────────
# Catálogo y jerarquía de planes
# ──────────────────────────────────────────────────────────────────────────────

def test_plan_desconocido_cae_a_fundador():
    """Un plan corrupto/desconocido jamás puede dejar a un cliente sin acceso."""
    assert plans.get_plan("no-existe")["code"] == "fundador"
    assert plans.get_plan(None)["code"] == "fundador"
    assert plans.get_plan("")["code"] == "fundador"


def test_plan_code_normaliza_mayusculas_y_espacios():
    assert plans.get_plan("  PRO ")["code"] == "pro"


def test_jerarquia_de_features_es_acumulativa():
    """Cada plan superior incluye TODAS las features del inferior."""
    esencial = plans.plan_features("esencial")
    pro = plans.plan_features("pro")
    multisede = plans.plan_features("multisede")
    assert esencial < pro < multisede


def test_fundador_tiene_acceso_completo():
    assert plans.plan_features("fundador") == plans.plan_features("multisede")


def test_esencial_no_tiene_features_de_pago():
    assert not plans.has_feature("esencial", plans.FEATURE_ONLINE_ORDERS)
    assert not plans.has_feature("esencial", plans.FEATURE_INVENTORY)
    assert not plans.has_feature("esencial", plans.FEATURE_WHATSAPP_BOT)
    assert not plans.has_feature("esencial", plans.FEATURE_AUDIT)


def test_esencial_si_tiene_lo_basico():
    for f in (plans.FEATURE_POS, plans.FEATURE_KITCHEN,
              plans.FEATURE_PUBLIC_MENU, plans.FEATURE_QR_TABLES):
        assert plans.has_feature("esencial", f)


def test_pro_tiene_pedidos_online_y_auditoria_pero_no_multisede():
    assert plans.has_feature("pro", plans.FEATURE_ONLINE_ORDERS)
    assert plans.has_feature("pro", plans.FEATURE_AUDIT)
    assert not plans.has_feature("pro", plans.FEATURE_MULTI_LOCATION)
    assert not plans.has_feature("pro", plans.FEATURE_DIAN)


def test_catalogo_publico_excluye_fundador():
    codes = [p["code"] for p in plans.public_catalog()]
    assert "fundador" not in codes
    assert codes == ["esencial", "pro", "multisede"]


def test_catalogo_publico_precios_cop():
    by_code = {p["code"]: p for p in plans.public_catalog()}
    assert by_code["esencial"]["price_cop_month"] == 99_000
    assert by_code["pro"]["price_cop_month"] == 199_000
    assert by_code["multisede"]["price_cop_month"] == 329_000


# ──────────────────────────────────────────────────────────────────────────────
# Vigencia de la suscripción (subscription_active)
# ──────────────────────────────────────────────────────────────────────────────

def test_sin_datos_de_suscripcion_se_asume_activa():
    """Cuentas legado / BD sin migrar: introducir planes no tumba a nadie."""
    assert plans.subscription_active(None) is True
    assert plans.subscription_active("active") is True


def test_suspendida_o_cancelada_es_inactiva():
    assert plans.subscription_active("suspended") is False
    assert plans.subscription_active("cancelled") is False
    assert plans.subscription_active("canceled") is False


def test_trial_vigente_y_vencido():
    fin = NOW + timedelta(days=3)
    assert plans.subscription_active("trial", trial_ends_at=fin, now=NOW) is True
    assert plans.subscription_active("trial", trial_ends_at=fin, now=fin + timedelta(seconds=1)) is False


def test_trial_sin_fecha_no_castiga():
    assert plans.subscription_active("trial", trial_ends_at=None, now=NOW) is True


def test_activa_respeta_periodo_mas_gracia():
    fin_periodo = NOW - timedelta(days=2)
    # Dentro de la gracia (5 días) sigue activa
    assert plans.subscription_active("active", plan_period_end=fin_periodo, now=NOW) is True
    # Pasada la gracia, inactiva
    tarde = fin_periodo + timedelta(days=plans.GRACE_DAYS, seconds=1)
    assert plans.subscription_active("active", plan_period_end=fin_periodo, now=tarde) is False


def test_past_due_se_comporta_como_activa_en_gracia():
    fin_periodo = NOW - timedelta(days=1)
    assert plans.subscription_active("past_due", plan_period_end=fin_periodo, now=NOW) is True


# ──────────────────────────────────────────────────────────────────────────────
# Estado completo (subscription_state) — contrato del endpoint /subscription
# ──────────────────────────────────────────────────────────────────────────────

def test_estado_suspendido_es_solo_lectura_y_sin_features():
    state = plans.subscription_state("pro", "suspended", now=NOW)
    assert state["active"] is False
    assert state["read_only"] is True
    assert state["features"] == []


def test_estado_activo_expone_features_del_plan():
    state = plans.subscription_state("esencial", "active", now=NOW)
    assert state["active"] is True
    assert state["read_only"] is False
    assert plans.FEATURE_POS in state["features"]
    assert plans.FEATURE_ONLINE_ORDERS not in state["features"]


def test_estado_trial_reporta_dias_restantes():
    state = plans.subscription_state(
        "pro", "trial", trial_ends_at=NOW + timedelta(days=7), now=NOW
    )
    assert state["days_left"] == 7
    assert state["active"] is True


def test_estado_legacy_sin_plan_es_fundador_activo():
    state = plans.subscription_state(None, None, now=NOW)
    assert state["plan"] == "fundador"
    assert state["active"] is True
    assert set(state["features"]) == plans.plan_features("multisede")
