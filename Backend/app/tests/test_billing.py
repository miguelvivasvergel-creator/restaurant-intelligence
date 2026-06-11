"""
Tests de función pura del procesamiento de pagos Wompi
(app/services/billing_service.py). Sin base de datos.
"""
import hashlib
from datetime import datetime, timedelta

from app.services import billing_service


SECRET = "test_events_secret_prod_xyz"
NOW = datetime(2026, 6, 11, 12, 0, 0)


def _wompi_event(status="APPROVED", reference="rivelis-sub-7-pro",
                 amount_in_cents=19_900_000, timestamp=1765400000, secret=SECRET):
    """Construye un evento de Wompi con checksum válido, como lo firma Wompi."""
    tx = {
        "id": "1234-5678",
        "status": status,
        "amount_in_cents": amount_in_cents,
        "reference": reference,
    }
    properties = ["transaction.id", "transaction.status", "transaction.amount_in_cents"]
    concatenated = f"{tx['id']}{tx['status']}{tx['amount_in_cents']}"
    checksum = hashlib.sha256(f"{concatenated}{timestamp}{secret}".encode()).hexdigest()
    return {
        "event": "transaction.updated",
        "data": {"transaction": tx},
        "environment": "prod",
        "signature": {"properties": properties, "checksum": checksum},
        "timestamp": timestamp,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Verificación de firma
# ──────────────────────────────────────────────────────────────────────────────

def test_firma_valida_es_aceptada():
    event = _wompi_event()
    assert billing_service.verify_wompi_signature(event, SECRET) is True


def test_firma_con_secreto_incorrecto_es_rechazada():
    event = _wompi_event(secret="otro-secreto")
    assert billing_service.verify_wompi_signature(event, SECRET) is False


def test_manipular_monto_invalida_la_firma():
    """Si un atacante cambia el monto tras la firma, el checksum no cuadra."""
    event = _wompi_event(amount_in_cents=100)  # firmado con 100
    event["data"]["transaction"]["amount_in_cents"] = 19_900_000  # manipulado
    assert billing_service.verify_wompi_signature(event, SECRET) is False


def test_firma_checksum_mayusculas_es_aceptada():
    """Wompi puede enviar el checksum en mayúsculas."""
    event = _wompi_event()
    event["signature"]["checksum"] = event["signature"]["checksum"].upper()
    assert billing_service.verify_wompi_signature(event, SECRET) is True


def test_evento_sin_firma_o_sin_secreto_es_rechazado():
    event = _wompi_event()
    del event["signature"]
    assert billing_service.verify_wompi_signature(event, SECRET) is False
    assert billing_service.verify_wompi_signature(_wompi_event(), "") is False


def test_propiedad_firmada_faltante_es_rechazada():
    event = _wompi_event()
    del event["data"]["transaction"]["status"]
    assert billing_service.verify_wompi_signature(event, SECRET) is False


# ──────────────────────────────────────────────────────────────────────────────
# Parsing de referencias de suscripción
# ──────────────────────────────────────────────────────────────────────────────

def test_referencia_valida():
    assert billing_service.parse_subscription_reference("rivelis-sub-7-pro") == (7, "pro")
    assert billing_service.parse_subscription_reference("rivelis-sub-12-esencial") == (12, "esencial")


def test_referencia_con_sufijo_de_unicidad():
    assert billing_service.parse_subscription_reference(
        "rivelis-sub-7-pro-20260611-abc123"
    ) == (7, "pro")


def test_referencia_normaliza_mayusculas():
    assert billing_service.parse_subscription_reference("RIVELIS-SUB-7-PRO") == (7, "pro")


def test_referencias_ajenas_se_ignoran():
    assert billing_service.parse_subscription_reference("pedido-991") is None
    assert billing_service.parse_subscription_reference("") is None
    assert billing_service.parse_subscription_reference(None) is None


def test_referencia_con_plan_invalido_se_ignora():
    # 'fundador' no es comprable; un plan inexistente tampoco.
    assert billing_service.parse_subscription_reference("rivelis-sub-7-fundador") is None
    assert billing_service.parse_subscription_reference("rivelis-sub-7-noexiste") is None


# ──────────────────────────────────────────────────────────────────────────────
# Montos y periodos
# ──────────────────────────────────────────────────────────────────────────────

def test_monto_esperado_en_centavos():
    assert billing_service.expected_amount_cents("esencial") == 9_900_000
    assert billing_service.expected_amount_cents("pro") == 19_900_000
    assert billing_service.expected_amount_cents("multisede") == 32_900_000


def test_periodo_vencido_arranca_desde_hoy():
    vencido = NOW - timedelta(days=10)
    nuevo = billing_service.compute_new_period_end(vencido, now=NOW)
    assert nuevo == NOW + timedelta(days=30)


def test_periodo_vigente_se_extiende_sin_perder_dias():
    vigente = NOW + timedelta(days=5)
    nuevo = billing_service.compute_new_period_end(vigente, now=NOW)
    assert nuevo == vigente + timedelta(days=30)


def test_primer_pago_sin_periodo_previo():
    nuevo = billing_service.compute_new_period_end(None, now=NOW)
    assert nuevo == NOW + timedelta(days=30)
