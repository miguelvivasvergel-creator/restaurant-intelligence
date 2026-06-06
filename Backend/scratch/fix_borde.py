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
    
    new_groups = []
    for g in config.get("flavor_groups", []):
        if g.get("name") == "Adicionales" or g.get("name", "").startswith("Adicionales"):
            # Omit the old invalid one
            continue
        new_groups.append(g)
    
    precio_extra = precios_adicional[pizza.name]
    
    # Insert new correct format
    adicionales_group = {
        "name": "Adicionales",
        "price_impact": precio_extra,
        "flavors": ["Borde de Queso", "Extra Queso"]
    }
    
    new_groups.append(adicionales_group)
    config["flavor_groups"] = new_groups
    
    pizza.modifiers_config = json.dumps(config, ensure_ascii=False)

db.commit()
print("Fixed adicionales")
