import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal
from sqlalchemy import text

db = SessionLocal()
try:
    sql = """
    UPDATE sales 
    SET status = 'cancelada' 
    WHERE invoice_number LIKE '%UXXP%' 
       OR invoice_number LIKE '%ZOJZ%' 
       OR invoice_number LIKE '%P5NT%'
    """
    db.execute(text(sql))
    db.commit()
    print("Ordenes canceladas en BD exitosamente")
except Exception as e:
    print(f"Error: {e}")
    db.rollback()
finally:
    db.close()
