"""
app/tests/test_inventory_flows.py

Pruebas de regresión (Postgres real) de la lógica que antes vivía en Oracle:

  1. Pedido por transferencia: confirmarlo descuenta stock UNA vez y
     cancelarlo devuelve exactamente lo descontado (antes: TypeError al confirmar).
  2. Pizza solo con extras: cancelar devuelve solo el extra, no la receta base
     (antes: inflaba el inventario).
  3. Alertas de stock bajo (antes TRG_ALERT_LOW_INGREDIENT_STOCK) y su
     resolución al hacer restock (antes PRC_RESTOCK_INGREDIENTE).
  4. Cambio de costo de un ingrediente recalcula el costo del plato
     (antes TRG_SYNC_PRODUCT_COST).
  5. Cierre de caja: registra esperado/declarado/diferencia en auditoría
     (antes PKG_CAJA.PRC_CERRAR_CAJA).
  6. Aislamiento de tenant en /ingredients.

Igual que test_concurrency: solo corren con TEST_DATABASE_URL (BD desechable).
Nombres con sufijo único para que las pruebas no dependan unas de otras.
"""
import json
import os
import uuid

import pytest

from app.db.session import SessionLocal
from app.models.audit_model import AuditLog
from app.models.ingredient_model import Ingredient, IngredientMovement, InventoryAlert, RecipeItem
from app.models.product_model import Product
from app.models.sale_model import CashSession
from app.tests.test_concurrency import _get_token, _setup_test_env, client

pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="Requiere TEST_DATABASE_URL (Postgres desechable); ver conftest.py",
)


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _uid() -> str:
    return uuid.uuid4().hex[:8]


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _open_cash(db, restaurant_id: int) -> CashSession:
    session = db.query(CashSession).filter(
        CashSession.restaurant_id == restaurant_id, CashSession.status == "open"
    ).first()
    if not session:
        session = CashSession(restaurant_id=restaurant_id, user_id=10, opening_amount=50000, status="open")
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def _ingredient(db, restaurant_id: int, stock: float, minimo: float = 0, costo: float = 100) -> Ingredient:
    ing = Ingredient(
        restaurant_id=restaurant_id, name=f"ing_{_uid()}", unit="unidades",
        stock_qty=stock, min_stock_qty=minimo, cost_per_unit=costo, track_inventory=True,
    )
    db.add(ing)
    db.commit()
    db.refresh(ing)
    return ing


def _product(db, restaurant_id: int, price: float = 10000, recipe=(), modifiers_config=None) -> Product:
    prod = Product(
        restaurant_id=restaurant_id, name=f"prod_{_uid()}", price=price,
        cost_price=0, active=True, modifiers_config=modifiers_config,
    )
    db.add(prod)
    db.commit()
    for ingredient_id, qty in recipe:
        db.add(RecipeItem(product_id=prod.id, ingredient_id=ingredient_id, quantity_needed=qty))
    db.commit()
    db.refresh(prod)
    return prod


def _stock(db, ingredient_id: int) -> float:
    db.expire_all()
    return float(db.query(Ingredient).filter(Ingredient.id == ingredient_id).one().stock_qty)


def _cash_sale(restaurant_id: int, items: list, total: float) -> dict:
    return {
        "restaurant_id": restaurant_id,
        "sale_type": "local",
        "payment_method": "cash",
        "items": items,
        "payments": [{"payment_method": "cash", "amount": total, "cash_received": total, "cash_change": 0}],
    }


# ─────────────────────────────────────────────────────────────────────────────
# 1. TRANSFERENCIA: confirmar descuenta una vez, cancelar devuelve exacto
# ─────────────────────────────────────────────────────────────────────────────

def test_pedido_transferencia_confirmar_y_cancelar(db):
    rid = 1
    _setup_test_env(db, rid)
    _open_cash(db, rid)
    headers = _get_token(rid)

    ing = _ingredient(db, rid, stock=10)
    prod = _product(db, rid, price=12000, recipe=[(ing.id, 2)])

    payload = {
        "restaurant_id": rid,
        "sale_type": "delivery",
        "payment_method": "transfer",
        "payment_proof": "https://example.com/comprobante.jpg",
        "items": [{"product_id": prod.id, "quantity": 1}],
        "payments": [{"payment_method": "transfer", "amount": 12000, "transaction_ref": "ref-1"}],
    }
    r = client.post("/sales", json=payload, headers=headers)
    assert r.status_code == 200, r.text
    sale_id = r.json()["id"]
    assert _stock(db, ing.id) == 10, "Con comprobante, el stock se descuenta al confirmar, no al crear"

    r = client.put(f"/sales/{sale_id}/status", params={"status": "confirmada"}, headers=headers)
    assert r.status_code == 200, f"Confirmar un pedido por transferencia falló: {r.text}"
    assert _stock(db, ing.id) == 8

    r = client.put(f"/sales/{sale_id}/status", params={"status": "cancelada"}, headers=headers)
    assert r.status_code == 200, r.text
    assert _stock(db, ing.id) == 10, "Cancelar antes de cocina debe devolver exactamente lo descontado"

    tipos = sorted(
        (m.movement_type, float(m.quantity_delta))
        for m in db.query(IngredientMovement).filter(IngredientMovement.sale_id == sale_id)
    )
    assert tipos == [("DEVOLUCION", 2.0), ("VENTA", -2.0)]


# ─────────────────────────────────────────────────────────────────────────────
# 2. PIZZA SOLO CON EXTRAS: cancelar devuelve solo el extra
# ─────────────────────────────────────────────────────────────────────────────

def test_cancelar_pizza_solo_extras_no_infla_inventario(db):
    rid = 1
    _setup_test_env(db, rid)
    _open_cash(db, rid)
    headers = _get_token(rid)

    queso = _ingredient(db, rid, stock=5)
    pizza = _product(db, rid, price=30000, recipe=[(queso.id, 1)],
                     modifiers_config=json.dumps({"slice_count": 8}))
    extra = _product(db, rid, price=3000, recipe=[(queso.id, 1)])

    opts = json.dumps({"slice_assignments": {}, "extras_assignments": {"Extra": {"product_id": extra.id}}})
    r = client.post(
        "/sales",
        json=_cash_sale(rid, [{"product_id": pizza.id, "quantity": 1, "selected_options": opts}], 33000),
        headers=headers,
    )
    assert r.status_code == 200, r.text
    sale_id = r.json()["id"]
    assert _stock(db, queso.id) == 4

    r = client.put(f"/sales/{sale_id}/status", params={"status": "cancelada"}, headers=headers)
    assert r.status_code == 200, r.text
    assert _stock(db, queso.id) == 5, "Debe volver a 5; si da 6 se devolvió la receta base que nunca se descontó"


# ─────────────────────────────────────────────────────────────────────────────
# 3. ALERTAS DE STOCK + RESTOCK
# ─────────────────────────────────────────────────────────────────────────────

def test_alerta_stock_bajo_y_restock_la_resuelve(db):
    rid = 1
    _setup_test_env(db, rid)
    _open_cash(db, rid)
    headers = _get_token(rid)

    ing = _ingredient(db, rid, stock=3, minimo=2)
    prod = _product(db, rid, price=5000, recipe=[(ing.id, 2)])

    r = client.post("/sales", json=_cash_sale(rid, [{"product_id": prod.id, "quantity": 1}], 5000), headers=headers)
    assert r.status_code == 200, r.text
    assert _stock(db, ing.id) == 1

    alertas = db.query(InventoryAlert).filter(InventoryAlert.ingredient_id == ing.id).all()
    assert [a.alert_type for a in alertas] == ["LOW_STOCK"]
    assert alertas[0].resolved is False

    r = client.post(f"/ingredients/{ing.id}/restock", json={"cantidad": 5, "proveedor": "Proveedor X"}, headers=headers)
    assert r.status_code == 200, r.text
    assert _stock(db, ing.id) == 6

    db.expire_all()
    assert all(a.resolved for a in db.query(InventoryAlert).filter(InventoryAlert.ingredient_id == ing.id))
    restock = db.query(IngredientMovement).filter(
        IngredientMovement.ingredient_id == ing.id, IngredientMovement.movement_type == "RESTOCK"
    ).one()
    assert (float(restock.qty_before), float(restock.qty_after)) == (1.0, 6.0)
    assert restock.created_at.hour is not None  # TIMESTAMP, no DATE


# ─────────────────────────────────────────────────────────────────────────────
# 4. COSTO DEL PLATO SE SINCRONIZA AL CAMBIAR EL COSTO DEL INGREDIENTE
# ─────────────────────────────────────────────────────────────────────────────

def test_cambio_de_costo_recalcula_costo_del_plato(db):
    rid = 1
    _setup_test_env(db, rid)
    headers = _get_token(rid)

    ing = _ingredient(db, rid, stock=10, costo=100)
    prod = _product(db, rid, price=10000, recipe=[(ing.id, 3)])

    r = client.put(f"/ingredients/{ing.id}", json={"cost_per_unit": 250}, headers=headers)
    assert r.status_code == 200, r.text

    db.expire_all()
    assert float(db.query(Product).filter(Product.id == prod.id).one().cost_price) == 750.0


# ─────────────────────────────────────────────────────────────────────────────
# 5. CIERRE DE CAJA CON ARQUEO EN AUDITORÍA
# ─────────────────────────────────────────────────────────────────────────────

def test_cierre_de_caja_registra_esperado_y_diferencia(db):
    rid = 2  # restaurante aislado: el cierre no afecta a las demás pruebas
    _setup_test_env(db, rid)
    headers = _get_token(rid)

    caja = _open_cash(db, rid)
    caja.opening_amount = 50000
    db.commit()

    ing = _ingredient(db, rid, stock=10)
    prod = _product(db, rid, price=20000, recipe=[(ing.id, 1)])
    r = client.post("/sales", json=_cash_sale(rid, [{"product_id": prod.id, "quantity": 1}], 20000), headers=headers)
    assert r.status_code == 200, r.text

    r = client.post(f"/sales/cash/{caja.id}/close", json={"closing_amount": 69000}, headers=headers)
    assert r.status_code == 200, r.text

    db.expire_all()
    cerrada = db.query(CashSession).filter(CashSession.id == caja.id).one()
    assert cerrada.status == "closed" and cerrada.closed_at is not None

    evento = db.query(AuditLog).filter(
        AuditLog.entity == "caja", AuditLog.entity_id == caja.id, AuditLog.action == "caja_cerrada"
    ).one()
    assert "esperado $70,000" in evento.detail
    assert "diferencia $-1,000" in evento.detail


# ─────────────────────────────────────────────────────────────────────────────
# 6. AISLAMIENTO DE TENANT EN INGREDIENTES
# ─────────────────────────────────────────────────────────────────────────────

def test_no_se_puede_leer_ni_modificar_ingrediente_de_otro_restaurante(db):
    _setup_test_env(db, 1)
    ajeno = _ingredient(db, 1, stock=10)

    _setup_test_env(db, 2)  # el gerente ahora pertenece al restaurante 2
    headers = _get_token(2)

    assert client.get(f"/ingredients/{ajeno.id}", headers=headers).status_code == 403
    assert client.get("/ingredients", params={"restaurant_id": 1}, headers=headers).status_code == 403
    r = client.post(f"/ingredients/{ajeno.id}/restock", json={"cantidad": 100}, headers=headers)
    assert r.status_code == 403
    assert _stock(db, ajeno.id) == 10


# ─────────────────────────────────────────────────────────────────────────────
# 7. DASHBOARD DEL DUEÑO (SQL Postgres que reemplaza PKG_OWNER y vistas)
# ─────────────────────────────────────────────────────────────────────────────

def test_endpoints_del_dueno_con_venta_entregada(db):
    from app.models.user_model import User

    rid = 1
    _setup_test_env(db, rid)
    _open_cash(db, rid)
    owner = db.query(User).filter(User.id == 10).one()
    rol_original = owner.role
    owner.role = "admin"  # /owner/* exige dueño; restaurants.owner_id ya es 10
    db.commit()
    try:
        headers = _get_token(rid)
        ing = _ingredient(db, rid, stock=50, costo=1000)
        prod = _product(db, rid, price=10000, recipe=[(ing.id, 2)])  # costo 2000 → margen 80%

        r = client.post("/sales", json=_cash_sale(rid, [{"product_id": prod.id, "quantity": 2}], 20000), headers=headers)
        assert r.status_code == 200, r.text
        sale_id = r.json()["id"]
        for estado in ("confirmada", "lista", "entregada"):
            r = client.put(f"/sales/{sale_id}/status", params={"status": estado}, headers=headers)
            assert r.status_code == 200, r.text

        kpi = client.get("/owner/kpi", headers=headers)
        assert kpi.status_code == 200, kpi.text
        assert kpi.json()["total_locales"] >= 1
        assert kpi.json()["ingresos_cadena_mes"] >= 20000

        dash = client.get("/owner/dashboard", headers=headers)
        assert dash.status_code == 200, dash.text
        assert any(loc["restaurant_id"] == rid for loc in dash.json())

        comp = client.get("/owner/compare", headers=headers)
        assert comp.status_code == 200, comp.text
        assert all(len(loc["mes"]) == 7 for loc in comp.json())

        top = client.get("/owner/top-dishes", params={"top_n": 50}, headers=headers)
        assert top.status_code == 200, top.text
        plato = next(p for p in top.json() if p["producto"] == prod.name)
        assert plato["unidades_vendidas"] == 2 and plato["margen_pct"] == 80.0

        rent = client.get("/owner/profitability", params={"restaurant_id": rid}, headers=headers)
        assert rent.status_code == 200, rent.text
        fila = next(p for p in rent.json() if p["product_id"] == prod.id)
        assert fila["clasificacion"] == "ESTRELLA"
        assert fila["ingresos_brutos"] == 20000 and fila["unidades_vendidas"] == 2

        pagos = client.get("/owner/payment-analysis", params={"restaurant_id": rid}, headers=headers)
        assert pagos.status_code == 200, pagos.text
        filas = pagos.json()
        assert filas[-1]["metodo_pago"] is None  # fila total del ROLLUP al final
        assert abs(sum(f["pct_del_total"] or 0 for f in filas[:-1]) - 100) < 0.05

        assert client.get("/owner/compare", params={"mes": "2026-13"}, headers=headers).status_code == 400
    finally:
        owner.role = rol_original
        db.commit()
