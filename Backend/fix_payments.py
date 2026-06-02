import sys
import os

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.main import app # This forces all models to load

from app.db.session import SessionLocal
from app.models.sale_model import Sale, SalePayment

def fix_payments():
    db = SessionLocal()
    try:
        sales = db.query(Sale).all()
        fixed_count = 0
        for sale in sales:
            total_paid = sum(float(p.amount) for p in sale.payments)
            sale_total = float(sale.total)
            
            if total_paid < sale_total:
                diff = sale_total - total_paid
                # Create a payment record to make it fully paid
                new_payment = SalePayment(
                    sale_id=sale.id,
                    payment_method=sale.payment_method or "cash",
                    amount=diff
                )
                db.add(new_payment)
                fixed_count += 1
                print(f"Added payment of {diff} for Sale {sale.id} (Invoice: {sale.invoice_number})")
        
        db.commit()
        print(f"Successfully fixed {fixed_count} sales.")
    except Exception as e:
        db.rollback()
        print(f"Error: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    fix_payments()
