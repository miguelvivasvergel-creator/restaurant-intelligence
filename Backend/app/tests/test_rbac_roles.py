"""
Tests de la jerarquía de roles (RBAC) — funciones puras de tenant_policy.

Blindan que un mesero no escale a permisos de gerente, que admin pueda todo,
y que la normalización español/inglés sea consistente. No requieren base de datos.
"""
import pytest

from app.core.tenant_policy import normalize_role, subject_has_role


class FakeSubject:
    def __init__(self, role):
        self.role = role


@pytest.mark.parametrize("raw,expected", [
    ("cajero", "cashier"), ("mesero", "waiter"), ("cocina", "kitchen"),
    ("domicilio", "delivery"), ("gerente", "manager"), ("administrador", "admin"),
    ("ADMIN", "admin"), ("  Mesero ", "waiter"),
])
def test_normalize_role(raw, expected):
    assert normalize_role(raw) == expected


def test_admin_tiene_todo():
    admin = FakeSubject("admin")
    for required in ["admin", "manager", "cashier", "waiter", "kitchen", "delivery", "employee"]:
        assert subject_has_role(admin, required) is True


def test_manager_no_es_admin():
    manager = FakeSubject("gerente")
    assert subject_has_role(manager, "manager") is True
    assert subject_has_role(manager, "cashier") is True
    assert subject_has_role(manager, "admin") is False


def test_mesero_no_escala():
    waiter = FakeSubject("mesero")
    assert subject_has_role(waiter, "waiter") is True
    assert subject_has_role(waiter, "employee") is True
    assert subject_has_role(waiter, "manager") is False
    assert subject_has_role(waiter, "cashier") is False
    assert subject_has_role(waiter, "admin") is False


def test_cajero_alcance():
    cashier = FakeSubject("cajero")
    assert subject_has_role(cashier, "cashier") is True
    assert subject_has_role(cashier, "employee") is True
    assert subject_has_role(cashier, "manager") is False
    assert subject_has_role(cashier, "waiter") is False


def test_domicilio_aislado():
    # Domicilio (delivery) no debe tocar ventas/clientes (FOH) ni caja ni cocina.
    delivery = FakeSubject("domicilio")
    assert subject_has_role(delivery, "delivery") is True
    assert subject_has_role(delivery, "employee") is True
    assert subject_has_role(delivery, "cashier") is False
    assert subject_has_role(delivery, "waiter") is False
    assert subject_has_role(delivery, "manager") is False


def test_cocina_no_ve_caja():
    kitchen = FakeSubject("cocina")
    assert subject_has_role(kitchen, "kitchen") is True
    assert subject_has_role(kitchen, "cashier") is False
    # Cocina tampoco es "front of house": no crea ventas ni ve clientes.
    assert subject_has_role(kitchen, "waiter") is False
    assert subject_has_role(kitchen, "manager") is False
