"""
app/tests/test_stock_disponible.py

Pruebas unitarias (sin BD real) para _calcular_stock_disponible en products.py.

Usa objetos mock para la sesión de SQLAlchemy, evitando conexión a Neon.
Se verifica el algoritmo puro: floor(stock / qty) para cada ingrediente,
tomando el mínimo (el ingrediente más escaso limita la producción).
"""
from math import floor
from unittest.mock import MagicMock, patch
from app.routers.products import _calcular_stock_disponible


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS PARA MOCKS
# ─────────────────────────────────────────────────────────────────────────────

def _make_ingredient(id_, stock_qty, active=True, track_inventory=True, unit="unidad"):
    ing = MagicMock()
    ing.id = id_
    ing.stock_qty = stock_qty
    ing.active = active
    ing.track_inventory = track_inventory
    ing.unit = unit
    return ing


def _make_recipe_item(ingredient_id, quantity_needed):
    ri = MagicMock()
    ri.ingredient_id = ingredient_id
    ri.quantity_needed = quantity_needed
    return ri


def _make_db(recipe_items, ingredients_by_id):
    """
    Devuelve un mock de Session que responde a:
      db.query(RecipeItem).filter(...).all()  → recipe_items
      db.query(Ingredient).filter(...).first() → ingredients_by_id[id]
    """
    db = MagicMock()

    # mock para query(RecipeItem).filter().all()
    recipe_query = MagicMock()
    recipe_query.filter.return_value.all.return_value = recipe_items

    # mock para query(Ingredient).filter().first() — devuelve por id
    def ingredient_side_effect(*args, **kwargs):
        # Extraer el id del filter: Ingredient.id == X
        # La cadena de filtros es opaca, usamos un contador de llamadas
        return _IngredientByIdHelper(ingredients_by_id)

    db.query.side_effect = lambda model: _dispatch_query(
        model, recipe_items, ingredients_by_id
    )
    return db


class _IngredientByIdHelper:
    """
    Intercepta .filter(...).first() y devuelve el ingrediente correcto
    inspeccionando el primer argumento del filter (BinaryExpression).
    """
    def __init__(self, ingredients_by_id):
        self._map = ingredients_by_id
        self._active_id = None

    def filter(self, *args):
        # args[0] es la comparación Ingredient.id == valor
        # Intentamos extraer el valor derecho de la expresión
        try:
            for arg in args:
                right = getattr(arg, "right", None)
                if right is not None:
                    val = getattr(right, "value", None)
                    if val is not None and isinstance(val, int):
                        self._active_id = val
                        break
        except Exception:
            pass
        return self

    def first(self):
        if self._active_id is not None and self._active_id in self._map:
            return self._map[self._active_id]
        # fallback: devolver el único ingrediente si hay solo uno
        if len(self._map) == 1:
            return next(iter(self._map.values()))
        return None


def _dispatch_query(model, recipe_items, ingredients_by_id):
    from app.models.ingredient_model import RecipeItem, Ingredient
    if model is RecipeItem:
        q = MagicMock()
        q.filter.return_value.all.return_value = recipe_items
        return q
    if model is Ingredient:
        return _IngredientByIdHelper(ingredients_by_id)
    return MagicMock()


# ─────────────────────────────────────────────────────────────────────────────
# TEST 1: Caso concreto pedido en el plan
#   Ingrediente A alcanza para 5 unidades, B solo para 3 → resultado = 3
# ─────────────────────────────────────────────────────────────────────────────

def test_stock_disponible_limitado_por_ingrediente_mas_escaso():
    """
    Producto con receta de 2 ingredientes:
      - Ing A: stock=10, qty_needed=2  → porciones = floor(10/2) = 5
      - Ing B: stock=9,  qty_needed=3  → porciones = floor(9/3)  = 3
    Resultado esperado: 3 (el mínimo).
    """
    ing_a = _make_ingredient(id_=1, stock_qty=10)
    ing_b = _make_ingredient(id_=2, stock_qty=9)

    recipe_items = [
        _make_recipe_item(ingredient_id=1, quantity_needed=2),
        _make_recipe_item(ingredient_id=2, quantity_needed=3),
    ]

    db = _make_db(recipe_items, {1: ing_a, 2: ing_b})
    result = _calcular_stock_disponible(db, product_id=99)

    assert result == 3, (
        f"Con stock A=5 porciones y stock B=3 porciones, el resultado debe ser 3. "
        f"Obtenido: {result}"
    )
    print(f"[STOCK-DISPONIBLE] Resultado: {result} (esperado: 3) OK")


# ─────────────────────────────────────────────────────────────────────────────
# TEST 2: Sin receta → retorna 0
# ─────────────────────────────────────────────────────────────────────────────

def test_stock_disponible_sin_receta_retorna_cero():
    db = _make_db(recipe_items=[], ingredients_by_id={})
    result = _calcular_stock_disponible(db, product_id=1)
    assert result == 0, f"Sin receta debe retornar 0. Obtenido: {result}"
    print(f"[STOCK-DISPONIBLE] Sin receta -> {result} (esperado: 0) OK")


# ─────────────────────────────────────────────────────────────────────────────
# TEST 3: Un ingrediente sin track_inventory no limita la producción
# ─────────────────────────────────────────────────────────────────────────────

def test_stock_disponible_ignora_ingrediente_sin_track():
    """
    Receta de 2 ingredientes:
      - Ing A: track_inventory=False (stock=0, no limita)
      - Ing B: stock=6, qty_needed=2 → porciones=3
    Resultado esperado: 3 (solo B limita).
    """
    ing_a = _make_ingredient(id_=1, stock_qty=0, track_inventory=False)
    ing_b = _make_ingredient(id_=2, stock_qty=6)

    recipe_items = [
        _make_recipe_item(ingredient_id=1, quantity_needed=1),
        _make_recipe_item(ingredient_id=2, quantity_needed=2),
    ]

    db = _make_db(recipe_items, {1: ing_a, 2: ing_b})
    result = _calcular_stock_disponible(db, product_id=99)

    assert result == 3, (
        f"Ingrediente sin track_inventory no debe limitar. Esperado: 3. Obtenido: {result}"
    )
    print(f"[STOCK-DISPONIBLE] Sin track_inventory -> {result} (esperado: 3) OK")


# ─────────────────────────────────────────────────────────────────────────────
# TEST 4: Stock = 0 en ingrediente crítico → retorna 0
# ─────────────────────────────────────────────────────────────────────────────

def test_stock_disponible_con_ingrediente_agotado():
    ing_a = _make_ingredient(id_=1, stock_qty=0)

    recipe_items = [_make_recipe_item(ingredient_id=1, quantity_needed=1)]
    db = _make_db(recipe_items, {1: ing_a})
    result = _calcular_stock_disponible(db, product_id=99)

    assert result == 0, f"Con stock=0 debe retornar 0. Obtenido: {result}"
    print(f"[STOCK-DISPONIBLE] Stock agotado -> {result} (esperado: 0) OK")


# ─────────────────────────────────────────────────────────────────────────────
# porciones_posibles (fuente única): M7 sin límite y M8 precisión decimal
# ─────────────────────────────────────────────────────────────────────────────
from decimal import Decimal as _D  # noqa: E402
from types import SimpleNamespace as _NS  # noqa: E402

from app.services.inventory_service import STOCK_SIN_LIMITE, porciones_posibles  # noqa: E402


def test_porciones_receta_sin_control_de_inventario_no_es_agotado():
    receta = [_NS(ingredient_id=1, quantity_needed=_D("1"))]
    ings = {1: _NS(id=1, active=True, track_inventory=False, stock_qty=_D("0"))}
    assert porciones_posibles(receta, ings) == STOCK_SIN_LIMITE


def test_porciones_usa_decimal_no_float():
    # En float 0.3 // 0.1 == 2.0; con Decimal son 3 porciones exactas.
    receta = [_NS(ingredient_id=1, quantity_needed=_D("0.1"))]
    ings = {1: _NS(id=1, active=True, track_inventory=True, stock_qty=_D("0.3"))}
    assert porciones_posibles(receta, ings) == 3


def test_porciones_ingrediente_inactivo_o_sin_receta():
    receta = [_NS(ingredient_id=1, quantity_needed=_D("1"))]
    assert porciones_posibles(receta, {1: _NS(id=1, active=False, track_inventory=True, stock_qty=_D("9"))}) == 0
    assert porciones_posibles(receta, {}) == 0
    assert porciones_posibles([], {}) == 0
