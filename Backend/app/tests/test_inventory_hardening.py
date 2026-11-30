"""
app/tests/test_inventory_hardening.py

Regresiones (Postgres real) de los hallazgos altos de la revisión de la
migración (.claude/reviews/local-migracion-postgres-review.md):

  A2. Un restaurante no puede descontar inventario de otro usando como sabor
      o adicional de su pizza un producto ajeno.
  A3. Opciones de pizza inválidas caen a la receta base UNA sola vez (antes
      podía quedar un descuento a medias más la receta base).
  A4. Restock con cambio de costo y ventas simultáneas sobre el mismo
      ingrediente: sin deadlock (orden global productos -> ingredientes).
  M4. No se despacha un pedido por transferencia sin confirmar (su stock aún
      no se descontó).
  M10. Pizza fraccionada: cancelar devuelve exactamente lo descontado.

Solo corren con TEST_DATABASE_URL (BD desechable); ver conftest.py.
"""
import json
import os
from decimal import Decimal

import pytest

from app.models.restaurant_model import Restaurant
from app.tests.test_concurrency import _fire_concurrently, _get_token, _setup_test_env, client
from app.tests.test_inventory_flows import _cash_sale, _ingredient, _open_cash, _product, _stock, db  # noqa: F401

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="Requiere TEST_DATABASE_URL (Postgres desechable); ver conftest.py",
)

RID = 1
OTRO_RID = 3  # restaurante ajeno; no se le enlaza el usuario de prueba


def _otro_restaurante(db) -> int:
    if not db.query(Restaurant).filter(Restaurant.id == OTRO_RID).first():
        db.add(Restaurant(id=OTRO_RID, name="Otro Restaurante", email="otro@test.com", owner_id=10))
        db.commit()
    return OTRO_RID


def _pizza_opts(slices: dict, extras: dict | None = None) -> str:
    return json.dumps({
        "slice_assignments": {k: {"product_id": pid, "slice_count": n} for k, (pid, n) in slices.items()},
        "extras_assignments": {k: {"product_id": pid} for k, pid in (extras or {}).items()},
    })


# ─────────────────────────────────────────────────────────────────────────────
# A2. Sabor/adicional de otro restaurante
# ─────────────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("como", ["sabor", "adicional"])
def test_pizza_con_producto_de_otro_restaurante_se_rechaza(db, como):
    _setup_test_env(db, RID)
    _open_cash(db, RID)
    otro = _otro_restaurante(db)
    headers = _get_token(RID)

    queso_ajeno = _ingredient(db, otro, stock=10)
    sabor_ajeno = _product(db, otro, recipe=[(queso_ajeno.id, 4)])

    masa = _ingredient(db, RID, stock=10)
    pizza = _product(db, RID, price=30000, recipe=[(masa.id, 1)],
                     modifiers_config=json.dumps({"slice_count": 8}))

    if como == "sabor":
        opts = _pizza_opts({"Ajeno": (sabor_ajeno.id, 8)})
    else:
        opts = _pizza_opts({}, extras={"Ajeno": sabor_ajeno.id})

    r = client.post(
        "/sales",
        json=_cash_sale(RID, [{"product_id": pizza.id, "quantity": 1, "selected_options": opts}], 30000),
        headers=headers,
    )
    assert r.status_code == 400, r.text
    assert _stock(db, queso_ajeno.id) == 10, "El inventario del otro restaurante no se puede tocar"
    assert _stock(db, masa.id) == 10, "La venta rechazada no debe descontar nada"


# ─────────────────────────────────────────────────────────────────────────────
# A3. Opciones inválidas -> receta base una sola vez
# ─────────────────────────────────────────────────────────────────────────────

def test_opciones_de_pizza_invalidas_descuentan_solo_la_receta_base(db):
    _setup_test_env(db, RID)
    _open_cash(db, RID)
    headers = _get_token(RID)

    masa = _ingredient(db, RID, stock=10)
    queso = _ingredient(db, RID, stock=10)
    sabor = _product(db, RID, recipe=[(queso.id, 4)])
    pizza = _product(db, RID, price=30000, recipe=[(masa.id, 1)],
                     modifiers_config=json.dumps({"slice_count": 8}))

    # El primer sabor es válido y el segundo trae slice_count basura: antes se
    # sumaba el primero y además la receta base (doble descuento parcial).
    opts = json.dumps({"slice_assignments": {
        "A": {"product_id": sabor.id, "slice_count": 4},
        "B": {"product_id": sabor.id, "slice_count": "cuatro"},
    }})
    r = client.post(
        "/sales",
        json=_cash_sale(RID, [{"product_id": pizza.id, "quantity": 1, "selected_options": opts}], 30000),
        headers=headers,
    )
    assert r.status_code == 200, r.text
    assert _stock(db, masa.id) == 9, "Debe descontarse la receta base una vez"
    assert _stock(db, queso.id) == 10, "No debe quedar el descuento parcial del sabor válido"


# ─────────────────────────────────────────────────────────────────────────────
# M10. Pizza fraccionada: cancelar devuelve exacto
# ─────────────────────────────────────────────────────────────────────────────

def test_pizza_fraccionada_cancelada_devuelve_exacto(db):
    _setup_test_env(db, RID)
    _open_cash(db, RID)
    headers = _get_token(RID)

    queso = _ingredient(db, RID, stock=10)
    pepperoni = _ingredient(db, RID, stock=10)
    sabor_a = _product(db, RID, recipe=[(queso.id, Decimal("0.3"))])
    sabor_b = _product(db, RID, recipe=[(queso.id, Decimal("0.1")), (pepperoni.id, Decimal("0.7"))])
    pizza = _product(db, RID, price=30000, recipe=[(queso.id, 1)],
                     modifiers_config=json.dumps({"slice_count": 8}))

    opts = _pizza_opts({"A": (sabor_a.id, 3), "B": (sabor_b.id, 5)})
    r = client.post(
        "/sales",
        json=_cash_sale(RID, [{"product_id": pizza.id, "quantity": 3, "selected_options": opts}], 90000),
        headers=headers,
    )
    assert r.status_code == 200, r.text
    sale_id = r.json()["id"]
    # queso: (0.3*3/8 + 0.1*5/8) * 3 = 0.525 ; pepperoni: 0.7*5/8*3 = 1.3125
    assert _stock(db, queso.id) == pytest.approx(9.475)
    assert _stock(db, pepperoni.id) == pytest.approx(8.6875)

    r = client.put(f"/sales/{sale_id}/status", params={"status": "cancelada"}, headers=headers)
    assert r.status_code == 200, r.text
    assert _stock(db, queso.id) == 10
    assert _stock(db, pepperoni.id) == 10


# ─────────────────────────────────────────────────────────────────────────────
# A4. Restock con cambio de costo + ventas simultáneas: sin deadlock
# ─────────────────────────────────────────────────────────────────────────────

def test_restock_con_costo_y_ventas_simultaneas_sin_deadlock(db):
    _setup_test_env(db, RID)
    _open_cash(db, RID)
    headers = _get_token(RID)

    ing = _ingredient(db, RID, stock=1000, costo=100)
    platos = [_product(db, RID, price=5000, recipe=[(ing.id, 1)]) for _ in range(3)]

    contador = iter(range(1000))

    def operacion():
        n = next(contador)
        if n % 2 == 0:
            plato = platos[n % len(platos)]
            r = client.post(
                "/sales",
                json=_cash_sale(RID, [{"product_id": plato.id, "quantity": 1}], 5000),
                headers=headers,
            )
            return ("venta", r.status_code, r.text)
        r = client.post(
            f"/ingredients/{ing.id}/restock",
            json={"cantidad": 1, "costo_unitario": 100 + n},
            headers=headers,
        )
        return ("restock", r.status_code, r.text)

    resultados = _fire_concurrently(operacion, 16)
    fallos = [res for res in resultados if res[1] != 200]
    assert not fallos, f"Operaciones fallidas (deadlock/timeout): {fallos}"

    ventas = sum(1 for res in resultados if res[0] == "venta")
    restocks = len(resultados) - ventas
    assert _stock(db, ing.id) == 1000 - ventas + restocks


# ─────────────────────────────────────────────────────────────────────────────
# M4. Despachar un pedido por transferencia sin confirmar
# ─────────────────────────────────────────────────────────────────────────────

def test_no_se_despacha_transferencia_sin_confirmar(db):
    _setup_test_env(db, RID)
    _open_cash(db, RID)
    headers = _get_token(RID)

    ing = _ingredient(db, RID, stock=10)
    prod = _product(db, RID, price=12000, recipe=[(ing.id, 2)])

    r = client.post("/sales", json={
        "restaurant_id": RID,
        "sale_type": "delivery",
        "payment_method": "transfer",
        "payment_proof": "https://example.com/comprobante.jpg",
        "items": [{"product_id": prod.id, "quantity": 1}],
        "payments": [{"payment_method": "transfer", "amount": 12000, "transaction_ref": "ref-m4"}],
    }, headers=headers)
    assert r.status_code == 200, r.text
    sale_id = r.json()["id"]

    r = client.post(f"/sales/{sale_id}/dispatch", params={"delivery_service_id": 999999}, headers=headers)
    assert r.status_code == 400, r.text
    assert "Confirma el pago" in r.json()["detail"]
    assert _stock(db, ing.id) == 10
