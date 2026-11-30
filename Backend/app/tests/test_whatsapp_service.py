"""
app/tests/test_whatsapp_service.py

Pruebas unitarias para get_active_menu en whatsapp_service.py.
Verifica que calcula el stock disponible correctamente basándose en ingredientes.
"""
from math import floor
from unittest.mock import MagicMock
from app.services.whatsapp_service import get_active_menu


def test_get_active_menu_stock_calculation():
    # 1. Configurar Mocks de modelos
    product = MagicMock()
    product.id = 1
    product.name = "Pizza"
    product.price = 10000.0
    product.modifiers_config = None
    product.active = True

    recipe_item = MagicMock()
    recipe_item.product_id = 1
    recipe_item.ingredient_id = 10
    recipe_item.quantity_needed = 2.0

    ingredient = MagicMock()
    ingredient.id = 10
    ingredient.name = "Queso"
    ingredient.stock_qty = 5.0
    ingredient.active = True
    ingredient.track_inventory = True

    # 2. Configurar el Mock de la sesión DB
    db = MagicMock()
    
    # Mocking db.query(Product).filter().all()
    q_product = MagicMock()
    q_product.filter.return_value.all.return_value = [product]
    
    # Mocking db.query(RecipeItem).filter().all()
    q_recipe = MagicMock()
    q_recipe.filter.return_value.all.return_value = [recipe_item]
    
    # Mocking db.query(Ingredient).filter().first()
    q_ingredient = MagicMock()
    q_ingredient.filter.return_value.first.return_value = ingredient
    q_ingredient.filter.return_value.all.return_value = [ingredient]  # carga en lote

    def query_mock(model):
        from app.models.product_model import Product
        from app.models.ingredient_model import RecipeItem, Ingredient
        if model is Product:
            return q_product
        elif model is RecipeItem:
            return q_recipe
        elif model is Ingredient:
            return q_ingredient
        return MagicMock()

    db.query.side_effect = query_mock

    # 3. Ejecutar get_active_menu
    menu = get_active_menu(db, restaurant_id=1)
    
    # 4. Validaciones
    assert len(menu) == 1
    assert menu[0]["id"] == 1
    assert menu[0]["name"] == "Pizza"
    # 5.0 stock / 2.0 quantity_needed = 2.5 -> floor is 2
    assert menu[0]["stock"] == 2
    print(f"[WHATSAPP-SERVICE-TEST] Resultado: stock={menu[0]['stock']} (esperado: 2) OK")
