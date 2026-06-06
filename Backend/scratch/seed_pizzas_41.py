import os
import sys
import json
from decimal import Decimal

# Configurar path para importar la app de FastAPI
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db.session import SessionLocal
import importlib
import glob

# Importar TODOS los modelos para que SQLAlchemy resuelva las relaciones correctamente
for f in glob.glob(os.path.join(os.path.dirname(__file__), '..', 'app', 'models', '*_model.py')):
    name = os.path.basename(f)[:-3]
    importlib.import_module(f"app.models.{name}")

from app.models.ingredient_model import Ingredient, RecipeItem
from app.models.product_model import Product

def seed_pizzas_restaurant_41():
    db = SessionLocal()
    rest_id = 41
    print(f"🍕 Iniciando carga de menú para Restaurante ID: {rest_id}")

    try:
        # 1. CREAR INGREDIENTES
        nombres_ingredientes = [
            "Masa de Pizza", "Salsa Napolitana", "Queso Mozzarella", "Jamón", 
            "Tocineta", "Piña", "Pollo", "Salami", "Pepperoni", "Maíz", 
            "Salchicha Ranchera", "Champiñón", "Chorizo", "Carne Molida Picante", 
            "Nachos", "Pimentón", "Cebolla", "Beicon", "Borde de Queso", 
            "Tomate", "Queso Costeño", "Bocadillo"
        ]
        
        ingredientes_db = {}
        for nombre in nombres_ingredientes:
            # Buscar si ya existe para no duplicar
            ing = db.query(Ingredient).filter(Ingredient.restaurant_id == rest_id, Ingredient.name == nombre).first()
            if not ing:
                ing = Ingredient(
                    restaurant_id=rest_id,
                    name=nombre,
                    unit="g",
                    stock_qty=10000,
                    cost_per_unit=5,
                    track_inventory=True,
                    active=True
                )
                db.add(ing)
                db.commit()
                db.refresh(ing)
            ingredientes_db[nombre.lower()] = ing

        print("✅ Ingredientes creados.")

        # 2. DEFINIR SABORES Y SUS RECETAS
        sabores = {
            "Tradicionales": {
                "Sabor Napolitana": ["Salsa Napolitana", "Queso Mozzarella"],
                "Sabor Jamón": ["Salsa Napolitana", "Queso Mozzarella", "Jamón"],
                "Sabor Tocineta": ["Salsa Napolitana", "Queso Mozzarella", "Tocineta"],
                "Sabor Hawaiana": ["Salsa Napolitana", "Queso Mozzarella", "Jamón", "Piña"],
                "Sabor Pollo": ["Salsa Napolitana", "Queso Mozzarella", "Jamón", "Pollo"],
                "Sabor Salami": ["Salsa Napolitana", "Queso Mozzarella", "Salami"],
                "Sabor Pepperoni": ["Salsa Napolitana", "Queso Mozzarella", "Pepperoni"],
                "Sabor Maíz": ["Salsa Napolitana", "Queso Mozzarella", "Jamón", "Maíz"],
                "Sabor Ranchera": ["Salsa Napolitana", "Queso Mozzarella", "Salchicha Ranchera"],
                "Sabor Champiñón": ["Salsa Napolitana", "Queso Mozzarella", "Jamón", "Champiñón"],
                "Sabor Chorizo": ["Salsa Napolitana", "Queso Mozzarella", "Chorizo"],
            },
            "Especiales": {
                "Sabor Mexicana": ["Salsa Napolitana", "Queso Mozzarella", "Chorizo", "Carne Molida Picante", "Nachos", "Pimentón", "Cebolla"],
                "Sabor 4 Carnes": ["Salsa Napolitana", "Queso Mozzarella", "Salami", "Chorizo", "Beicon", "Jamón"],
                "Sabor Doble Queso": ["Salsa Napolitana", "Queso Mozzarella", "Borde de Queso"],
                "Sabor Vegetariana": ["Salsa Napolitana", "Queso Mozzarella", "Maíz", "Champiñón", "Cebolla", "Pimentón", "Tomate"]
            },
            "De la Casa": {
                "Sabor Super Airs": ["Salsa Napolitana", "Queso Mozzarella", "Pollo", "Salami", "Chorizo"],
                "Sabor La Costeña": ["Salsa Napolitana", "Queso Mozzarella", "Salchicha Ranchera", "Chorizo", "Queso Costeño", "Borde de Queso", "Bocadillo"]
            }
        }

        # Listas para el JSON
        flavor_lists = {"Tradicionales": [], "Especiales": [], "De la Casa": []}

        for categoria, lista_sabores in sabores.items():
            for nombre_sabor, receta in lista_sabores.items():
                nombre_limpio = nombre_sabor.replace("Sabor ", "")
                flavor_lists[categoria].append(nombre_limpio)

                # Buscar o crear producto sabor
                prod = db.query(Product).filter(Product.restaurant_id == rest_id, Product.name == nombre_sabor).first()
                if not prod:
                    prod = Product(
                        restaurant_id=rest_id,
                        name=nombre_sabor,
                        price=1, # Precio base para que la DB no rechace por restricción
                        category="Sabores Pizza",
                        active=True
                    )
                    db.add(prod)
                    db.commit()
                    db.refresh(prod)
                
                # Borrar receta anterior por si acaso
                db.execute(RecipeItem.__table__.delete().where(RecipeItem.product_id == prod.id))
                db.commit()

                # Añadir Masa a todos
                receta.append("Masa de Pizza")

                # Insertar receta
                for nombre_ing in receta:
                    ing_id = ingredientes_db[nombre_ing.lower()].id
                    # Dar cantidades genéricas (ej 100g)
                    ri = RecipeItem(product_id=prod.id, ingredient_id=ing_id, quantity_needed=100)
                    db.add(ri)
                db.commit()

        print("✅ Sabores y Recetas creados.")

        # 3. CREAR LOS TAMAÑOS DE PIZZA CON SU CONFIGURADOR
        tamanos = [
            {"name": "Pizza Personal", "price": 25000, "slices": 4},
            {"name": "Pizza Pequeña", "price": 35000, "slices": 8},
            {"name": "Pizza Mediana", "price": 50000, "slices": 10},
            {"name": "Pizza Familiar", "price": 60000, "slices": 12},
            {"name": "Pizza Mega", "price": 70000, "slices": 16},
        ]

        for t in tamanos:
            config = {
                "type": "pizza_builder",
                "slice_count": t["slices"],
                "free_flavors_count": t["slices"], # Pueden mezclar como quieran
                "extra_flavor_price": 0,
                "mix_logic": "highest_tier", # Siempre cobra el nivel más caro de los seleccionados
                "flavor_groups": [
                    {
                        "name": "Tradicionales",
                        "price_impact": 0,
                        "flavors": flavor_lists["Tradicionales"]
                    },
                    {
                        "name": "Especiales",
                        "price_impact": 5000,
                        "flavors": flavor_lists["Especiales"]
                    },
                    {
                        "name": "De la Casa",
                        "price_impact": 10000,
                        "flavors": flavor_lists["De la Casa"]
                    }
                ]
            }

            prod_pizza = db.query(Product).filter(Product.restaurant_id == rest_id, Product.name == t["name"]).first()
            if not prod_pizza:
                prod_pizza = Product(
                    restaurant_id=rest_id,
                    name=t["name"],
                    category="Pizzas",
                    price=t["price"],
                    active=True
                )
                db.add(prod_pizza)
            
            # Actualizar siempre la configuración
            prod_pizza.modifiers_config = json.dumps(config)
            db.commit()

        print("✅ Tamaños de pizza creados y configurados con éxito!")
        print("🎉 Proceso finalizado. Ve a tu panel a revisar.")

    except Exception as e:
        print(f"❌ Error crítico: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_pizzas_restaurant_41()
