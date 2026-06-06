import os
import sys
from sqlalchemy.orm import Session
from app.db.session import SessionLocal, engine
from app.models.restaurant_model import Restaurant
from app.models.ingredient_model import Ingredient, RecipeItem
from app.models.product_model import Product
from app.models.user_model import User
from app.models.staff_model import Staff
from app.models.sale_model import Sale, SaleDetail
from app.models.customer_model import Customer
from app.models.expense_model import Expense
from app.models.delivery_service_model import DeliveryService

def seed_data():
    db: Session = SessionLocal()
    
    # Get restaurant ID 21
    restaurant = db.query(Restaurant).filter_by(id=21).first()
    if not restaurant:
        print("Error: Restaurante con ID 21 no encontrado. Abortando.")
        return
        
    print(f"Using Restaurant ID: {restaurant.id}")

    # Define ingredients
    ingredients_data = [
        {"name": "Carne de Res Mólida", "unit": "kg", "stock_qty": 50, "min_stock_qty": 10, "cost_per_unit": 25000},
        {"name": "Pan de Hamburguesa", "unit": "unidades", "stock_qty": 200, "min_stock_qty": 50, "cost_per_unit": 1000},
        {"name": "Queso Cheddar", "unit": "kg", "stock_qty": 10, "min_stock_qty": 2, "cost_per_unit": 35000},
        {"name": "Lechuga", "unit": "kg", "stock_qty": 5, "min_stock_qty": 1, "cost_per_unit": 4000},
        {"name": "Tomate", "unit": "kg", "stock_qty": 8, "min_stock_qty": 2, "cost_per_unit": 3500},
        {"name": "Cebolla", "unit": "kg", "stock_qty": 10, "min_stock_qty": 3, "cost_per_unit": 3000},
        {"name": "Tocineta", "unit": "kg", "stock_qty": 15, "min_stock_qty": 5, "cost_per_unit": 45000},
        {"name": "Pechuga de Pollo", "unit": "kg", "stock_qty": 30, "min_stock_qty": 10, "cost_per_unit": 18000},
        {"name": "Pan de Hot Dog", "unit": "unidades", "stock_qty": 100, "min_stock_qty": 20, "cost_per_unit": 800},
        {"name": "Salchicha Americana", "unit": "unidades", "stock_qty": 150, "min_stock_qty": 30, "cost_per_unit": 1500},
        {"name": "Papas Fritas", "unit": "kg", "stock_qty": 40, "min_stock_qty": 15, "cost_per_unit": 6000},
        {"name": "Aceite para Freír", "unit": "litros", "stock_qty": 20, "min_stock_qty": 5, "cost_per_unit": 12000},
        {"name": "Salsa de Tomate", "unit": "litros", "stock_qty": 10, "min_stock_qty": 2, "cost_per_unit": 8000},
        {"name": "Mayonesa", "unit": "litros", "stock_qty": 10, "min_stock_qty": 2, "cost_per_unit": 9000},
        {"name": "Mostaza", "unit": "litros", "stock_qty": 5, "min_stock_qty": 1, "cost_per_unit": 10000},
        {"name": "Tortilla de Maíz", "unit": "unidades", "stock_qty": 300, "min_stock_qty": 50, "cost_per_unit": 200},
        {"name": "Carne de Cerdo", "unit": "kg", "stock_qty": 20, "min_stock_qty": 5, "cost_per_unit": 22000},
        {"name": "Masa para Pizza", "unit": "unidades", "stock_qty": 50, "min_stock_qty": 10, "cost_per_unit": 3000},
        {"name": "Queso Mozzarella", "unit": "kg", "stock_qty": 25, "min_stock_qty": 5, "cost_per_unit": 28000},
        {"name": "Pepperoni", "unit": "kg", "stock_qty": 10, "min_stock_qty": 2, "cost_per_unit": 55000},
        {"name": "Pasta Espagueti", "unit": "kg", "stock_qty": 15, "min_stock_qty": 5, "cost_per_unit": 7000},
        {"name": "Crema de Leche", "unit": "litros", "stock_qty": 8, "min_stock_qty": 2, "cost_per_unit": 14000},
        {"name": "Champiñones", "unit": "kg", "stock_qty": 5, "min_stock_qty": 1, "cost_per_unit": 16000},
        {"name": "Queso Parmesano", "unit": "kg", "stock_qty": 4, "min_stock_qty": 1, "cost_per_unit": 48000},
        {"name": "Refresco Cola", "unit": "unidades", "stock_qty": 100, "min_stock_qty": 20, "cost_per_unit": 1500},
        {"name": "Agua Mineral", "unit": "unidades", "stock_qty": 50, "min_stock_qty": 10, "cost_per_unit": 1000},
    ]

    ingredient_objs = {}
    for data in ingredients_data:
        # Check if exists
        ing = db.query(Ingredient).filter_by(restaurant_id=restaurant.id, name=data["name"]).first()
        if not ing:
            ing = Ingredient(
                restaurant_id=restaurant.id,
                name=data["name"],
                unit=data["unit"],
                stock_qty=data["stock_qty"],
                min_stock_qty=data["min_stock_qty"],
                cost_per_unit=data["cost_per_unit"],
                supplier_name="Proveedor General"
            )
            db.add(ing)
        ingredient_objs[data["name"]] = ing
    
    db.commit()
    for ing in ingredient_objs.values():
        db.refresh(ing)
        
    print(f"Loaded {len(ingredient_objs)} ingredients.")

    # Define products and their recipes
    products_data = [
        {
            "name": "Hamburguesa Clásica",
            "description": "Jugosa carne de res con queso, lechuga y tomate",
            "price": 25000,
            "category": "Hamburguesas",
            "recipe": [
                {"ing_name": "Carne de Res Mólida", "qty": 0.150},
                {"ing_name": "Pan de Hamburguesa", "qty": 1},
                {"ing_name": "Queso Cheddar", "qty": 0.020},
                {"ing_name": "Lechuga", "qty": 0.030},
                {"ing_name": "Tomate", "qty": 0.040},
                {"ing_name": "Salsa de Tomate", "qty": 0.015},
                {"ing_name": "Mayonesa", "qty": 0.015},
            ]
        },
        {
            "name": "Hamburguesa Bacon",
            "description": "Doble queso y tocineta crujiente",
            "price": 32000,
            "category": "Hamburguesas",
            "recipe": [
                {"ing_name": "Carne de Res Mólida", "qty": 0.180},
                {"ing_name": "Pan de Hamburguesa", "qty": 1},
                {"ing_name": "Queso Cheddar", "qty": 0.040},
                {"ing_name": "Tocineta", "qty": 0.050},
                {"ing_name": "Cebolla", "qty": 0.020},
                {"ing_name": "Salsa de Tomate", "qty": 0.015},
                {"ing_name": "Mayonesa", "qty": 0.015},
            ]
        },
        {
            "name": "Hamburguesa de Pollo",
            "description": "Pechuga a la plancha con vegetales frescos",
            "price": 24000,
            "category": "Hamburguesas",
            "recipe": [
                {"ing_name": "Pechuga de Pollo", "qty": 0.150},
                {"ing_name": "Pan de Hamburguesa", "qty": 1},
                {"ing_name": "Lechuga", "qty": 0.030},
                {"ing_name": "Tomate", "qty": 0.040},
                {"ing_name": "Mayonesa", "qty": 0.020},
            ]
        },
        {
            "name": "Hot Dog Americano",
            "description": "Salchicha premium con salsas tradicionales",
            "price": 15000,
            "category": "Comida Rápida",
            "recipe": [
                {"ing_name": "Pan de Hot Dog", "qty": 1},
                {"ing_name": "Salchicha Americana", "qty": 1},
                {"ing_name": "Cebolla", "qty": 0.010},
                {"ing_name": "Salsa de Tomate", "qty": 0.010},
                {"ing_name": "Mayonesa", "qty": 0.010},
                {"ing_name": "Mostaza", "qty": 0.010},
            ]
        },
        {
            "name": "Porción de Papas Fritas",
            "description": "Papas crujientes recién hechas",
            "price": 8000,
            "category": "Acompañamientos",
            "recipe": [
                {"ing_name": "Papas Fritas", "qty": 0.200},
                {"ing_name": "Aceite para Freír", "qty": 0.050},
            ]
        },
        {
            "name": "Tacos al Pastor (x3)",
            "description": "Tres tacos de cerdo marinado con piña y cebolla",
            "price": 18000,
            "category": "Mexicana",
            "recipe": [
                {"ing_name": "Tortilla de Maíz", "qty": 3},
                {"ing_name": "Carne de Cerdo", "qty": 0.120},
                {"ing_name": "Cebolla", "qty": 0.030},
            ]
        },
        {
            "name": "Pizza Pepperoni (Personal)",
            "description": "Masa artesanal con abundante pepperoni y queso",
            "price": 28000,
            "category": "Pizzas",
            "recipe": [
                {"ing_name": "Masa para Pizza", "qty": 1},
                {"ing_name": "Queso Mozzarella", "qty": 0.100},
                {"ing_name": "Salsa de Tomate", "qty": 0.050},
                {"ing_name": "Pepperoni", "qty": 0.050},
            ]
        },
        {
            "name": "Pizza Margarita (Personal)",
            "description": "Clásica con queso mozzarella y salsa de tomate",
            "price": 22000,
            "category": "Pizzas",
            "recipe": [
                {"ing_name": "Masa para Pizza", "qty": 1},
                {"ing_name": "Queso Mozzarella", "qty": 0.150},
                {"ing_name": "Salsa de Tomate", "qty": 0.060},
                {"ing_name": "Tomate", "qty": 0.050},
            ]
        },
        {
            "name": "Pasta Carbonara",
            "description": "Espagueti en salsa cremosa con tocineta",
            "price": 30000,
            "category": "Pastas",
            "recipe": [
                {"ing_name": "Pasta Espagueti", "qty": 0.150},
                {"ing_name": "Crema de Leche", "qty": 0.100},
                {"ing_name": "Tocineta", "qty": 0.060},
                {"ing_name": "Queso Parmesano", "qty": 0.020},
            ]
        },
        {
            "name": "Pasta con Pollo y Champiñones",
            "description": "Pasta con trozos de pechuga y salsa de champiñones",
            "price": 32000,
            "category": "Pastas",
            "recipe": [
                {"ing_name": "Pasta Espagueti", "qty": 0.150},
                {"ing_name": "Pechuga de Pollo", "qty": 0.100},
                {"ing_name": "Crema de Leche", "qty": 0.080},
                {"ing_name": "Champiñones", "qty": 0.050},
                {"ing_name": "Queso Parmesano", "qty": 0.015},
            ]
        },
        {
            "name": "Refresco Cola",
            "description": "Gaseosa negra fría",
            "price": 5000,
            "category": "Bebidas",
            "recipe": [
                {"ing_name": "Refresco Cola", "qty": 1},
            ]
        },
        {
            "name": "Agua Mineral",
            "description": "Botella de agua natural",
            "price": 3500,
            "category": "Bebidas",
            "recipe": [
                {"ing_name": "Agua Mineral", "qty": 1},
            ]
        }
    ]

    for p_data in products_data:
        # Check if product exists
        prod = db.query(Product).filter_by(restaurant_id=restaurant.id, name=p_data["name"]).first()
        if not prod:
            # Calculate cost_price based on recipe
            cost_price = 0
            for item in p_data["recipe"]:
                from decimal import Decimal
                ing = ingredient_objs[item["ing_name"]]
                cost_price += ing.cost_per_unit * Decimal(str(item["qty"]))

            prod = Product(
                restaurant_id=restaurant.id,
                name=p_data["name"],
                description=p_data["description"],
                price=p_data["price"],
                category=p_data["category"],
                cost_price=cost_price,
                active=True
            )
            db.add(prod)
            db.commit()
            db.refresh(prod)

            # Add recipe items
            for item in p_data["recipe"]:
                ing = ingredient_objs[item["ing_name"]]
                recipe_item = RecipeItem(
                    product_id=prod.id,
                    ingredient_id=ing.id,
                    quantity_needed=item["qty"]
                )
                db.add(recipe_item)
            
            db.commit()

    print("Data seeded successfully!")

if __name__ == "__main__":
    seed_data()
