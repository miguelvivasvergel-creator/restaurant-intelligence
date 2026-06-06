import os
import sys
import json
from decimal import Decimal

# Setup path para importar la app
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db.session import SessionLocal
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.models.ingredient_model import Ingredient, RecipeItem, IngredientMovement
from app.models.product_model import Product
from app.models.sale_model import Sale, SaleDetail
from app.models.expense_model import Expense  # Importación requerida para SQLAlchemy relationships
from app.services.sale_service import _descontar_pizza_ingredientes

def run_test():
    print("🍕 Iniciando prueba End-to-End del Constructor de Pizzas...")
    db = SessionLocal()
    
    try:
        # 1. Obtener Restaurante y Usuario existentes
        print("1. Obteniendo Restaurante de prueba...")
        user = db.query(User).first()
        rest = db.query(Restaurant).first()
        
        if not rest or not user:
            print("❌ No hay restaurantes o usuarios en la base de datos para probar.")
            return
        
        # 2. Crear Ingredientes Base con 1000g iniciales
        print("2. Creando inventario (1000g de cada ingrediente)...")
        ing_queso = Ingredient(restaurant_id=rest.id, name="Queso Mozzarella", unit="g", stock_qty=1000, cost_per_unit=10, track_inventory=True, active=True)
        ing_pina = Ingredient(restaurant_id=rest.id, name="Piña en trozos", unit="g", stock_qty=1000, cost_per_unit=5, track_inventory=True, active=True)
        ing_peppe = Ingredient(restaurant_id=rest.id, name="Pepperoni", unit="g", stock_qty=1000, cost_per_unit=15, track_inventory=True, active=True)
        
        db.add_all([ing_queso, ing_pina, ing_peppe])
        db.commit()

        # 3. Crear Productos (Sabores) y sus Recetas
        print("3. Creando Productos Sabores y Recetas (Hawaiana, Pepperoni)...")
        prod_hawaiana = Product(restaurant_id=rest.id, name="Sabor Hawaiana", price=0, active=True)
        prod_pepperoni = Product(restaurant_id=rest.id, name="Sabor Pepperoni", price=0, active=True)
        db.add_all([prod_hawaiana, prod_pepperoni])
        db.commit()

        # Receta Hawaiana: 200g Queso, 150g Piña
        rec_haw_1 = RecipeItem(product_id=prod_hawaiana.id, ingredient_id=ing_queso.id, quantity_needed=200)
        rec_haw_2 = RecipeItem(product_id=prod_hawaiana.id, ingredient_id=ing_pina.id, quantity_needed=150)
        
        # Receta Pepperoni: 200g Queso, 100g Pepperoni
        rec_pep_1 = RecipeItem(product_id=prod_pepperoni.id, ingredient_id=ing_queso.id, quantity_needed=200)
        rec_pep_2 = RecipeItem(product_id=prod_pepperoni.id, ingredient_id=ing_peppe.id, quantity_needed=100)
        
        db.add_all([rec_haw_1, rec_haw_2, rec_pep_1, rec_pep_2])
        db.commit()

        # 4. Crear Producto Pizza Familiar con modifiers_config
        print("4. Creando Pizza Familiar con Configurador...")
        config = {
            "type": "pizza_builder",
            "slice_count": 8,
            "free_flavors_count": 2,
            "flavor_groups": [
                {
                    "name": "Tradicionales",
                    "price_impact": 0,
                    "flavors": ["Sabor Hawaiana", "Sabor Pepperoni"]
                }
            ]
        }
        prod_pizza = Product(restaurant_id=rest.id, name="Pizza Familiar", price=45000, modifiers_config=json.dumps(config), active=True)
        db.add(prod_pizza)
        db.commit()

        # 5. Simular Venta (Mitad Hawaiana, Mitad Pepperoni) = 4 porciones c/u
        print("5. Simulando Venta de 1 Pizza (4/8 Hawaiana, 4/8 Pepperoni)...")
        sale = Sale(restaurant_id=rest.id, invoice_number="TEST-001", sale_type="onsite", payment_method="cash", status="lista", total=45000, subtotal=45000, delivery_fee=0)
        db.add(sale)
        db.commit()

        slice_assignments = {
            "Sabor Hawaiana": {"product_id": prod_hawaiana.id, "slice_count": 4},
            "Sabor Pepperoni": {"product_id": prod_pepperoni.id, "slice_count": 4}
        }
        
        selected_options = json.dumps({
            "slice_assignments": slice_assignments
        })

        sale_detail = SaleDetail(sale_id=sale.id, product_id=prod_pizza.id, quantity=1, unit_price=45000, line_total=45000, selected_options=selected_options)
        db.add(sale_detail)
        db.commit()

        # Ejecutar la lógica de descuento fraccional!
        _descontar_pizza_ingredientes(
            db=db,
            config=config,
            slice_assignments=slice_assignments,
            total_slices=8,
            sale_id=sale.id,
            restaurant_id=rest.id
        )
        db.commit()

        # 6. Verificación Matemática
        print("\n📊 RESULTADOS DEL INVENTARIO (Mitad y Mitad de 8 porciones):")
        db.refresh(ing_queso)
        db.refresh(ing_pina)
        db.refresh(ing_peppe)
        
        # Cálculos esperados:
        # Hawaiana gasta: 200g Queso, 150g Piña (la mitad: 100g Queso, 75g Piña)
        # Pepperoni gasta: 200g Queso, 100g Pepperoni (la mitad: 100g Queso, 50g Pepperoni)
        # Total esperado a descontar: Queso = 200g, Piña = 75g, Pepperoni = 50g
        # Stock final esperado: Queso = 800g, Piña = 925g, Pepperoni = 950g
        
        print(f"🧀 Queso (Esperado: 800.0) -> Actual: {ing_queso.stock_qty}")
        print(f"🍍 Piña (Esperado: 925.0) -> Actual: {ing_pina.stock_qty}")
        print(f"🌶️ Pepperoni (Esperado: 950.0) -> Actual: {ing_peppe.stock_qty}")
        
        if (float(ing_queso.stock_qty) == 800.0 and 
            float(ing_pina.stock_qty) == 925.0 and 
            float(ing_peppe.stock_qty) == 950.0):
            print("\n✅ ¡ÉXITO! El descuento fraccional de ingredientes es matemáticamente perfecto.")
        else:
            print("\n❌ FALLO en los cálculos del inventario.")

        # Limpieza
        print("\nLimpiando datos de prueba...")
        db.execute(SaleDetail.__table__.delete().where(SaleDetail.sale_id == sale.id))
        db.execute(IngredientMovement.__table__.delete().where(IngredientMovement.sale_id == sale.id))
        db.execute(Sale.__table__.delete().where(Sale.id == sale.id))
        db.execute(RecipeItem.__table__.delete().where(RecipeItem.product_id.in_([prod_hawaiana.id, prod_pepperoni.id])))
        db.execute(Ingredient.__table__.delete().where(Ingredient.restaurant_id == rest.id))
        db.execute(Product.__table__.delete().where(Product.restaurant_id == rest.id))
        db.execute(Restaurant.__table__.delete().where(Restaurant.id == rest.id))
        db.execute(User.__table__.delete().where(User.id == user.id))
        db.commit()

    except Exception as e:
        print(f"❌ Error durante la prueba: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    run_test()
