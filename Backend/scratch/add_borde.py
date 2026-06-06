import os
import sys
import json

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db.session import SessionLocal
import importlib
import glob

# Cargar modelos
for f in glob.glob(os.path.join(os.path.dirname(__file__), '..', 'app', 'models', '*_model.py')):
    name = os.path.basename(f)[:-3]
    importlib.import_module(f"app.models.{name}")

from app.models.product_model import Product

db = SessionLocal()

# Precios sugeridos por tamaño
precios_adicional = {
    "Pizza Personal": 2000,
    "Pizza Pequeña": 3000,
    "Pizza Mediana": 4000,
    "Pizza Familiar": 5000,
    "Pizza Mega": 6000
}

pizzas = db.query(Product).filter(
    Product.restaurant_id == 41,
    Product.name.in_(list(precios_adicional.keys()))
).all()

for pizza in pizzas:
    if not pizza.modifiers_config:
        continue
    
    config = json.loads(pizza.modifiers_config)
    
    # Check if "Adicionales" already exists
    has_adicionales = any(g.get("name") == "Adicionales" for g in config.get("flavor_groups", []))
    
    if not has_adicionales:
        precio_extra = precios_adicional[pizza.name]
        
        adicionales_group = {
            "name": "Adicionales",
            "price_impact": 0, # El precio lo tiene cada sabor individual
            "flavors": [
                {"name": "Borde de Queso", "price": precio_extra},
                {"name": "Extra Queso", "price": precio_extra}
            ]
        }
        config["flavor_groups"].append(adicionales_group)
        pizza.modifiers_config = json.dumps(config, ensure_ascii=False)
        print(f"✅ Adicionales agregados a {pizza.name} a ${precio_extra}")

try:
    db.commit()
    print("🎉 Base de datos actualizada con éxito!")
except Exception as e:
    db.rollback()
    print(f"❌ Error: {e}")
