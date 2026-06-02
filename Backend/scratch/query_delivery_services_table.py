import sys
import os
from sqlalchemy import text
from dotenv import load_dotenv

# Add Backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal

load_dotenv()

db = SessionLocal()
try:
    print("Checking if delivery_services table exists and querying it...")
    # Attempt to query
    res = db.execute(text("SELECT * FROM delivery_services")).fetchall()
    print(f"Table exists! Number of rows: {len(res)}")
except Exception as e:
    print(f"Error querying delivery_services table: {e}")
finally:
    db.close()
