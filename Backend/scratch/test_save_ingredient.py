import sys
import traceback
from datetime import datetime
from decimal import Decimal

# Add backend app to path
sys.path.append(r"c:\Users\Fahida\Desktop\Rivelis\Backend")

from app.db.session import SessionLocal
# Import all models to ensure mapper is fully configured
from app.models.user_model import User
from app.models.restaurant_model import Restaurant
from app.models.product_model import Product
from app.models.sale_model import Sale, SaleDetail, SalePayment
from app.models.customer_model import Customer
from app.models.expense_model import Expense
from app.models.staff_model import Staff
from app.models.refresh_token_model import RefreshToken
from app.models.revoked_token_model import RevokedToken
from app.models.ingredient_model import Ingredient, RecipeItem, InventoryAlert, IngredientMovement
from app.schemas.ingredient_schema import IngredientCreate
from app.routers.ingredients import create_ingredient

def test_insert_duplicate_inactive():
    db = SessionLocal()
    try:
        # Create schema data representing what the router receives
        data = IngredientCreate(
            restaurant_id=21,
            name="carne molida",
            description="Reactivated test",
            unit="kg",
            stock_qty=50.0,
            min_stock_qty=2.0,
            cost_per_unit=3000.0,
            supplier_name="carnes",
            supplier_phone="5511",
            track_inventory=True
        )
        
        print("Calling create_ingredient...")
        res = create_ingredient(data=data, db=db, current_user=None)
        print("Success! Ingredient details:")
        print(f"ID: {res.id}, Name: {res.name}, Active: {res.active}, Stock: {res.stock_qty}")
        
    except Exception as e:
        print("Error during create_ingredient:")
        traceback.print_exc()
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    test_insert_duplicate_inactive()
