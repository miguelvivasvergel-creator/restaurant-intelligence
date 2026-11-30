"""
app/tests/test_costo_real.py

Pruebas unitarias para calcular_costo_real_plato en product_service.py.
Verifica el cálculo de costos con mock de base de datos.
"""
from unittest.mock import MagicMock
from app.services.product_service import calcular_costo_real_plato


def _make_ingredient(id_, cost_per_unit):
    ing = MagicMock()
    ing.id = id_
    ing.cost_per_unit = cost_per_unit
    return ing


def _make_recipe_item(ingredient_id, quantity_needed):
    ri = MagicMock()
    ri.ingredient_id = ingredient_id
    ri.quantity_needed = quantity_needed
    return ri


def _make_db(recipe_items, ingredients):
    db = MagicMock()
    
    # Query de RecipeItem
    q_recipe = MagicMock()
    q_recipe.filter.return_value.all.return_value = recipe_items
    
    # Query de Ingredient
    q_ingredient = MagicMock()
    q_ingredient.filter.return_value.all.return_value = ingredients
    
    def query_mock(model):
        from app.models.ingredient_model import RecipeItem, Ingredient
        if model is RecipeItem:
            return q_recipe
        elif model is Ingredient:
            return q_ingredient
        return MagicMock()
        
    db.query.side_effect = query_mock
    return db


def test_calcular_costo_real_plato_simple():
    # Receta simple:
    # Ing 1: qty = 2.0, cost = 1.5 -> cost = 3.0
    # Ing 2: qty = 0.5, cost = 4.0 -> cost = 2.0
    # Total esperado: 5.0
    ri1 = _make_recipe_item(1, 2.0)
    ri2 = _make_recipe_item(2, 0.5)
    
    ing1 = _make_ingredient(1, 1.5)
    ing2 = _make_ingredient(2, 4.0)
    
    db = _make_db([ri1, ri2], [ing1, ing2])
    cost = calcular_costo_real_plato(db, product_id=101)
    
    assert cost == 5.0, f"Se esperaba 5.0, se obtuvo {cost}"
    print(f"[COST-REAL-TEST] Costo de receta simple = {cost} (esperado: 5.0) OK")


def test_calcular_costo_real_plato_with_undefined_cost():
    # Receta con costo indefinido (None o cero):
    # Ing 1: qty = 1.0, cost = 2.5 -> cost = 2.5
    # Ing 2: qty = 3.0, cost = None -> cost = 0.0
    # Ing 3: qty = 2.0, cost = 0.0 -> cost = 0.0
    # Total esperado: 2.5
    ri1 = _make_recipe_item(1, 1.0)
    ri2 = _make_recipe_item(2, 3.0)
    ri3 = _make_recipe_item(3, 2.0)
    
    ing1 = _make_ingredient(1, 2.5)
    ing2 = _make_ingredient(2, None)
    ing3 = _make_ingredient(3, 0.0)
    
    db = _make_db([ri1, ri2, ri3], [ing1, ing2, ing3])
    cost = calcular_costo_real_plato(db, product_id=102)
    
    assert cost == 2.5, f"Se esperaba 2.5, se obtuvo {cost}"
    print(f"[COST-REAL-TEST] Costo con ingredientes nulos/cero = {cost} (esperado: 2.5) OK")
