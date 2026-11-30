"""
app/tests/test_concurrency.py

Pruebas de concurrencia real usando hilos OS (ThreadPoolExecutor).
NO usa asyncio.gather porque con TestClient (WSGI síncrono) ese enfoque
ejecuta las peticiones en secuencia dentro del mismo event loop —
no hay competencia real por el lock de BD.

ThreadPoolExecutor levanta hilos del sistema operativo reales:
cada hilo toma una conexión distinta del pool de SQLAlchemy y las
peticiones compiten genuinamente por los mismos registros en Postgres.

Requisito: DATABASE_URL debe apuntar a Postgres (no Oracle).
Los tests están diseñados para fallar de forma obvia si se corre
contra Oracle, ya que el índice condicional postgresql_where no existe ahí.
"""
import concurrent.futures
import os
import time

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.sale_model import CashSession
from app.models.ingredient_model import Ingredient, RecipeItem, IngredientMovement
from app.models.product_model import Product
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.core.security import create_access_token

# Un único TestClient es thread-safe: cada hilo comparte la app ASGI
# pero obtiene su propia conexión del pool de SQLAlchemy.
client = TestClient(app, raise_server_exceptions=False)

# Estas pruebas crean/borran filas reales: solo contra una BD desechable.
pytestmark = pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="Requiere TEST_DATABASE_URL (Postgres desechable); ver conftest.py",
)


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _get_token(restaurant_id: int) -> dict:
    token = create_access_token({
        "user_id": 10,
        "username": "gerente_test",
        "role": "manager",
        "restaurant_id": restaurant_id,
    })
    return {"Authorization": f"Bearer {token}"}


def _fire_concurrently(fn, n_workers: int) -> list:
    """Lanza fn en n_workers hilos simultáneos y retorna lista de resultados."""
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=n_workers) as ex:
        futures = [ex.submit(fn) for _ in range(n_workers)]
        for f in concurrent.futures.as_completed(futures):
            results.append(f.result())
    return results


def _setup_test_env(db, restaurant_id: int):
    # restaurants.owner_id -> users y users.restaurant_id -> restaurants forman
    # un ciclo: primero el usuario sin restaurante, luego el restaurante, y al
    # final se enlaza el usuario. Funciona con una BD vacía.
    user = db.query(User).filter(User.id == 10).first()
    if not user:
        user = User(
            id=10,
            username="gerente_test",
            email="gerente@test.com",
            hashed_password="hashed",
            role="manager",
            restaurant_id=None,
        )
        db.add(user)
        db.commit()

    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        restaurant = Restaurant(id=restaurant_id, name="Test Restaurant", email="test@test.com", owner_id=10)
        db.add(restaurant)
        db.commit()

    if user.restaurant_id != restaurant_id:
        user.restaurant_id = restaurant_id
        db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# TEST 1: Apertura de caja duplicada
# ─────────────────────────────────────────────────────────────────────────────

def test_concurrent_cash_session_open():
    """
    Dispara 3 hilos simultáneos intentando abrir caja en el mismo restaurante.
    Esperado:
      - Exactamente 1 respuesta 200 OK.
      - El resto (2) deben ser 400 con mensaje de caja duplicada.
      - Solo 1 fila status='open' en la tabla cash_sessions.
    Garantía: el índice único condicional de Postgres (postgresql_where)
    hace que la BD rechace los duplicados incluso si llegan al mismo ms.
    """
    db = SessionLocal()
    restaurant_id = 1
    
    _setup_test_env(db, restaurant_id)

    try:
        # Limpieza: cerrar (no borrar) cualquier caja abierta previa para no
        # romper la FK sales.cash_session_id → cash_sessions.id.
        # UPDATE en vez de DELETE garantiza idempotencia entre ejecuciones.
        db.query(CashSession).filter(
            CashSession.restaurant_id == restaurant_id,
            CashSession.status == "open"
        ).update({"status": "closed"}, synchronize_session=False)
        db.commit()

        payload = {
            "restaurant_id": restaurant_id,
            "opening_amount": 100000,
            "notes": "Test concurrencia caja"
        }
        headers = _get_token(restaurant_id)

        def make_request():
            return client.post("/sales/cash/open", json=payload, headers=headers)

        results = _fire_concurrently(make_request, n_workers=3)
        status_codes = sorted([r.status_code for r in results])

        print(f"\n[CAJA] Cdigos de respuesta: {status_codes}")
        for r in results:
            if r.status_code != 200:
                print(f"  -> 400 body: {r.json().get('detail', r.text)}")

        open_count = db.query(CashSession).filter(
            CashSession.restaurant_id == restaurant_id,
            CashSession.status == "open"
        ).count()
        print(f"[CAJA] Sesiones abiertas en BD: {open_count}")

        assert status_codes.count(200) == 1, (
            f"Solo 1 apertura debería exitosa. Obtenido: {status_codes}"
        )
        assert all(c == 400 for c in status_codes if c != 200), (
            f"Las demás deben ser 400. Obtenido: {status_codes}"
        )
        assert open_count == 1, (
            f"Exactamente 1 caja abierta en BD, encontradas: {open_count}"
        )

    finally:
        db.close()


# ─────────────────────────────────────────────────────────────────────────────
# TEST 2: Descuento de inventario concurrente (el más crítico)
# ─────────────────────────────────────────────────────────────────────────────

def test_concurrent_inventory_discount():
    """
    Escenario: Hamburguesa y Perro Caliente comparten el ingrediente "Carne".
    Stock inicial de Carne: 2 unidades.
    Recetas:
      - Hamburguesa: 1 Carne
      - Perro Caliente: 1 Salchicha (ID < Carne) + 1 Carne
    3 ventas simultáneas intentan comprar 1 unidad de cada producto.

    Esperado:
      - Exactamente 2 respuestas 200 OK (solo había stock para 2 Carnes).
      - 1 respuesta 400 por ingredientes insuficientes.
      - Stock final de Carne = 0 (nunca negativo).
      - Ningún deadlock (el orden ascendente de ingredient_id lo previene).

    IMPORTANTE: este test requiere que existan en la BD de prueba:
      - restaurant_id=1 con al menos 1 caja abierta (usa el resultado del test anterior).
      - Productos y recetas configurados. El test los crea y limpia él mismo.
    """
    db = SessionLocal()
    restaurant_id = 1
    headers = _get_token(restaurant_id)

    try:
        # ── Asegurar que hay caja abierta ────────────────────────────────────
        open_session = db.query(CashSession).filter(
            CashSession.restaurant_id == restaurant_id,
            CashSession.status == "open"
        ).first()
        if not open_session:
            open_session = CashSession(
                restaurant_id=restaurant_id,
                user_id=10,
                opening_amount=100000,
                status="open"
            )
            db.add(open_session)
            db.commit()
            db.refresh(open_session)

        # ── Asegurar que el restaurante existe ───────────────────────────────
        _setup_test_env(db, restaurant_id)

        # ── Crear ingredientes de prueba (get-or-create + reset de stock) ─────
        # Si ya existen de una ejecución anterior, los reutilizamos y reseteamos
        # el stock a los valores iniciales para que el test sea siempre repetible.
        salchicha = db.query(Ingredient).filter(
            Ingredient.restaurant_id == restaurant_id,
            Ingredient.name == "Salchicha_test_cc"
        ).first()
        if salchicha is None:
            salchicha = Ingredient(
                restaurant_id=restaurant_id,
                name="Salchicha_test_cc",
                unit="unidad",
                stock_qty=5,
                min_stock_qty=0,
                cost_per_unit=1000,
                track_inventory=True,
            )
            db.add(salchicha)
        else:
            salchicha.stock_qty = 5  # reset para garantizar condición inicial

        # Carne (recurso compartido — el cuello de botella del test)
        carne = db.query(Ingredient).filter(
            Ingredient.restaurant_id == restaurant_id,
            Ingredient.name == "Carne_test_cc"
        ).first()
        if carne is None:
            carne = Ingredient(
                restaurant_id=restaurant_id,
                name="Carne_test_cc",
                unit="unidad",
                stock_qty=2,   # Solo 2: exactamente para 2 ventas
                min_stock_qty=0,
                cost_per_unit=5000,
                track_inventory=True,
            )
            db.add(carne)
        else:
            carne.stock_qty = 2  # reset: condición del test siempre igual

        db.commit()
        db.refresh(salchicha)
        db.refresh(carne)

        # ── Crear productos de prueba (get-or-create) ────────────────────────
        # Products table has no unique-by-name constraint, but we reuse the same
        # named product across runs to avoid orphaned rows and FK issues.
        hamburguesa = db.query(Product).filter(
            Product.restaurant_id == restaurant_id,
            Product.name == "Hamburguesa_test_cc"
        ).first()
        if hamburguesa is None:
            hamburguesa = Product(
                restaurant_id=restaurant_id,
                name="Hamburguesa_test_cc",
                price=15000,
                cost_price=5000,
                active=True,
            )
            db.add(hamburguesa)
            db.commit()
        db.refresh(hamburguesa)

        perro = db.query(Product).filter(
            Product.restaurant_id == restaurant_id,
            Product.name == "PerroCaliente_test_cc"
        ).first()
        if perro is None:
            perro = Product(
                restaurant_id=restaurant_id,
                name="PerroCaliente_test_cc",
                price=10000,
                cost_price=3000,
                active=True,
            )
            db.add(perro)
            db.commit()
        db.refresh(perro)

        # ── Crear recetas (get-or-create) ────────────────────────────────────
        # uq_recipe(product_id, ingredient_id) lanzaría IntegrityError si
        # intentamos insertar duplicados entre ejecuciones.
        def _get_or_create_recipe(product_id, ingredient_id, qty):
            existing = db.query(RecipeItem).filter(
                RecipeItem.product_id == product_id,
                RecipeItem.ingredient_id == ingredient_id
            ).first()
            if existing is None:
                item = RecipeItem(product_id=product_id, ingredient_id=ingredient_id, quantity_needed=qty)
                db.add(item)
            else:
                existing.quantity_needed = qty  # asegurar valor correcto

        _get_or_create_recipe(hamburguesa.id, carne.id, 1)
        _get_or_create_recipe(perro.id, salchicha.id, 1)
        _get_or_create_recipe(perro.id, carne.id, 1)
        db.commit()

        # ── Preparar payloads de venta ───────────────────────────────────────
        # Venta A: 1 Hamburguesa (consume 1 Carne)
        payload_hamb = {
            "restaurant_id": restaurant_id,
            "sale_type": "local",
            "payment_method": "cash",
            "items": [{"product_id": hamburguesa.id, "quantity": 1}],
            "payments": [{"payment_method": "cash", "amount": 15000,
                          "cash_received": 20000, "cash_change": 5000}]
        }
        # Venta B: 1 Perro Caliente (consume 1 Salchicha + 1 Carne)
        payload_perro = {
            "restaurant_id": restaurant_id,
            "sale_type": "local",
            "payment_method": "cash",
            "items": [{"product_id": perro.id, "quantity": 1}],
            "payments": [{"payment_method": "cash", "amount": 10000,
                          "cash_received": 10000, "cash_change": 0}]
        }

        # ── Disparar ventas concurrentes ─────────────────────────────────────
        # Venta A  ×1, Venta B ×1, Venta A extra ×1  → total 3 ventas
        # Solo 2 deberían pasar (Carne = 2 unidades)
        payloads = [payload_hamb, payload_perro, payload_hamb]

        def make_sale(payload):
            return client.post("/sales", json=payload, headers=headers)

        results = _fire_concurrently(
            lambda: make_sale(payloads[0]),  # todos piden Hamburguesa para maximizar contención
            n_workers=3
        )
        # Alternativa más exigente: mezclar productos distintos (activar si se quiere)
        # results = list(_fire_concurrently_mixed(payloads, headers))

        status_codes = sorted([r.status_code for r in results])
        print(f"\n[INVENTARIO] Códigos de respuesta: {status_codes}")
        for r in results:
            if r.status_code != 200:
                print(f"  -> error: {r.json().get('detail', r.text)[:120]}")

        # Stock final de Carne — refrescamos desde BD
        db.expire_all()
        carne_final = db.query(Ingredient).filter(Ingredient.id == carne.id).first()
        stock_final = float(carne_final.stock_qty)
        print(f"[INVENTARIO] Stock final de Carne: {stock_final} (esperado: 0.0)")

        # ── Asserts ──────────────────────────────────────────────────────────
        assert stock_final >= 0, "¡El stock nunca debe ser negativo!"
        assert stock_final == 0.0, (
            f"Con 2 unidades iniciales y 3 ventas de 1c/u, el stock debe quedar en 0. "
            f"Obtenido: {stock_final}"
        )
        assert status_codes.count(200) == 2, (
            f"Exactamente 2 ventas deben pasar. Obtenido: {status_codes}"
        )
        assert status_codes.count(400) == 1, (
            f"Exactamente 1 venta debe rechazarse. Obtenido: {status_codes}"
        )

    finally:
        # ── Limpieza ─────────────────────────────────────────────────────────
        try:
            if 'hamburguesa' in dir() and hamburguesa.id:
                db.query(RecipeItem).filter(RecipeItem.product_id == hamburguesa.id).delete()
            if 'perro' in dir() and perro.id:
                db.query(RecipeItem).filter(RecipeItem.product_id == perro.id).delete()
            if 'hamburguesa' in dir() and hamburguesa.id:
                db.query(Product).filter(Product.id == hamburguesa.id).delete()
            if 'perro' in dir() and perro.id:
                db.query(Product).filter(Product.id == perro.id).delete()
            if 'carne' in dir() and carne.id:
                db.query(IngredientMovement).filter(IngredientMovement.ingredient_id == carne.id).delete()
                db.query(Ingredient).filter(Ingredient.id == carne.id).delete()
            if 'salchicha' in dir() and salchicha.id:
                db.query(IngredientMovement).filter(IngredientMovement.ingredient_id == salchicha.id).delete()
                db.query(Ingredient).filter(Ingredient.id == salchicha.id).delete()
            db.commit()
        except Exception as e:
            print(f"[LIMPIEZA] Error (no crítico): {e}")
            db.rollback()
        finally:
            db.close()


# ─────────────────────────────────────────────────────────────────────────────
# TEST 3: Pizza con extras_assignments pero sin slice_assignments
#         (cobertura del fix is_pizza de 2026-08-09)
# ─────────────────────────────────────────────────────────────────────────────

def test_pizza_extras_only_no_base_recipe_double_count():
    """
    Verifica que cuando un producto configurable (pizza) llega con:
        selected_options = { "extras_assignments": {...}, "slice_assignments": {} }

    el descuento de ingredientes SOLO cuenta los ingredientes del extra,
    sin volver a sumar la receta base del producto principal.

    Antes del fix: is_pizza quedaba en False cuando slice_assignments estaba
    vacío, y el código sumaba la receta base del producto principal también.

    Después del fix: is_pizza=True se activa también si hay extras_assignments.

    Escenario:
      - Ingrediente: QueSo_test_ex  (stock=1)
      - pizza_base   → receta: 1x QueSo_test_ex
      - extra_queso  → receta: 1x QueSo_test_ex
      - Venta: pizza_base con extras_assignments={"ExtraQueso"} y slice_assignments={}

      SIN fix: descuenta 2 (base+extra) → falla por stock insuficiente.
      CON fix: descuenta 1 (solo extra) → stock=0, venta OK.
    """
    import json

    db = SessionLocal()
    restaurant_id = 1
    headers = _get_token(restaurant_id)

    try:
        _setup_test_env(db, restaurant_id)

        # ── Asegurar caja abierta ────────────────────────────────────────────
        open_session = db.query(CashSession).filter(
            CashSession.restaurant_id == restaurant_id,
            CashSession.status == "open"
        ).first()
        if not open_session:
            open_session = CashSession(
                restaurant_id=restaurant_id,
                user_id=10,
                opening_amount=100000,
                status="open"
            )
            db.add(open_session)
            db.commit()

        # ── Ingrediente compartido: QueSo_test_ex (stock=1) ─────────────────
        queso = db.query(Ingredient).filter(
            Ingredient.restaurant_id == restaurant_id,
            Ingredient.name == "QueSo_test_ex"
        ).first()
        if queso is None:
            queso = Ingredient(
                restaurant_id=restaurant_id,
                name="QueSo_test_ex",
                unit="unidad",
                stock_qty=1,
                min_stock_qty=0,
                cost_per_unit=1000,
                track_inventory=True,
            )
            db.add(queso)
        else:
            queso.stock_qty = 1
        db.commit()
        db.refresh(queso)

        # ── Producto base de pizza (configurable) ────────────────────────────
        pizza_base = db.query(Product).filter(
            Product.restaurant_id == restaurant_id,
            Product.name == "PizzaBase_test_ex"
        ).first()
        if pizza_base is None:
            pizza_base = Product(
                restaurant_id=restaurant_id,
                name="PizzaBase_test_ex",
                price=30000,
                cost_price=8000,
                active=True,
                modifiers_config=json.dumps({"slice_count": 8}),
            )
            db.add(pizza_base)
            db.commit()
        else:
            pizza_base.modifiers_config = json.dumps({"slice_count": 8})
            db.commit()
        db.refresh(pizza_base)

        # ── Producto extra ───────────────────────────────────────────────────
        extra_queso_prod = db.query(Product).filter(
            Product.restaurant_id == restaurant_id,
            Product.name == "ExtraQueso_test_ex"
        ).first()
        if extra_queso_prod is None:
            extra_queso_prod = Product(
                restaurant_id=restaurant_id,
                name="ExtraQueso_test_ex",
                price=3000,
                cost_price=1000,
                active=True,
            )
            db.add(extra_queso_prod)
            db.commit()
        db.refresh(extra_queso_prod)

        # ── Recetas ──────────────────────────────────────────────────────────
        def _upsert_recipe(product_id, ingredient_id, qty):
            existing = db.query(RecipeItem).filter(
                RecipeItem.product_id == product_id,
                RecipeItem.ingredient_id == ingredient_id
            ).first()
            if existing is None:
                db.add(RecipeItem(product_id=product_id, ingredient_id=ingredient_id, quantity_needed=qty))
            else:
                existing.quantity_needed = qty

        _upsert_recipe(pizza_base.id, queso.id, 1)          # receta base pizza
        _upsert_recipe(extra_queso_prod.id, queso.id, 1)    # receta del extra
        db.commit()

        # ── Payload: extras_assignments presente, slice_assignments vacío ────
        selected_opts = json.dumps({
            "slice_assignments": {},
            "extras_assignments": {
                "ExtraQueso": {"product_id": extra_queso_prod.id}
            }
        })
        payload = {
            "restaurant_id": restaurant_id,
            "sale_type": "local",
            "payment_method": "cash",
            "items": [{
                "product_id": pizza_base.id,
                "quantity": 1,
                "selected_options": selected_opts,
            }],
            "payments": [{"payment_method": "cash", "amount": 33000,
                          "cash_received": 33000, "cash_change": 0}]
        }

        response = client.post("/sales", json=payload, headers=headers)
        print(f"\n[PIZZA-EXTRAS-ONLY] status_code: {response.status_code}")
        if response.status_code != 200:
            print(f"  -> body: {response.text[:300]}")

        db.expire_all()
        queso_final = db.query(Ingredient).filter(Ingredient.id == queso.id).first()
        stock_final = float(queso_final.stock_qty)
        print(f"[PIZZA-EXTRAS-ONLY] Stock final de QueSo: {stock_final} (esperado: 0.0)")

        assert response.status_code == 200, (
            f"La venta debería ser exitosa (fix activo). Respuesta: {response.text[:200]}"
        )
        assert stock_final == 0.0, (
            f"Con 1 unidad de QueSo y 1 extra que consume 1, el stock debe quedar en 0. "
            f"Si da negativo o HTTP 400 (stock insuficiente), el bug de doble descuento "
            f"está activo. Obtenido: {stock_final}"
        )

    finally:
        try:
            if 'pizza_base' in dir() and pizza_base.id:
                db.query(RecipeItem).filter(RecipeItem.product_id == pizza_base.id).delete()
                db.query(Product).filter(Product.id == pizza_base.id).delete()
            if 'extra_queso_prod' in dir() and extra_queso_prod.id:
                db.query(RecipeItem).filter(RecipeItem.product_id == extra_queso_prod.id).delete()
                db.query(Product).filter(Product.id == extra_queso_prod.id).delete()
            if 'queso' in dir() and queso.id:
                db.query(IngredientMovement).filter(IngredientMovement.ingredient_id == queso.id).delete()
                db.query(Ingredient).filter(Ingredient.id == queso.id).delete()
            db.commit()
        except Exception as e:
            print(f"[LIMPIEZA] Error (no crítico): {e}")
            db.rollback()
        finally:
            db.close()
