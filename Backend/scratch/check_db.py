import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db.session import SessionLocal
import importlib
import glob

# Importar todos los modelos
for f in glob.glob(os.path.join(os.path.dirname(__file__), '..', 'app', 'models', '*_model.py')):
    name = os.path.basename(f)[:-3]
    importlib.import_module(f"app.models.{name}")

from app.models.product_model import Product
from app.models.ingredient_model import Ingredient

db = SessionLocal()
prods = db.query(Product).filter(Product.restaurant_id == 41).all()
ings = db.query(Ingredient).filter(Ingredient.restaurant_id == 41).all()

print(f"Productos encontrados: {len(prods)}")
for p in prods:
    print(f"- {p.name} (Cat: {p.category})")

print(f"\nIngredientes encontrados: {len(ings)}")
for i in ings:
    print(f"- {i.name}")
