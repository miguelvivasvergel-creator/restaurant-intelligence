import sys
import os
from sqlalchemy import text
from dotenv import load_dotenv

# Add Backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import engine

load_dotenv()

def run_migrations():
    with engine.connect() as conn:
        print("Connected to Oracle Database.")
        
        # 1. Add transfer_instructions to restaurants table
        try:
            res = conn.execute(text(
                "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                "WHERE TABLE_NAME = 'RESTAURANTS' AND COLUMN_NAME = 'TRANSFER_INSTRUCTIONS'"
            ))
            if res.scalar() == 0:
                print("Adding TRANSFER_INSTRUCTIONS column to RESTAURANTS...")
                conn.execute(text("ALTER TABLE restaurants ADD transfer_instructions VARCHAR2(1000) NULL"))
                conn.commit()
                print("TRANSFER_INSTRUCTIONS column added successfully.")
            else:
                print("TRANSFER_INSTRUCTIONS column already exists.")
        except Exception as e:
            print(f"Error adding TRANSFER_INSTRUCTIONS: {e}")
            
        # 2. Add delivery_service_id to sales table
        try:
            res = conn.execute(text(
                "SELECT COUNT(*) FROM ALL_TAB_COLUMNS "
                "WHERE TABLE_NAME = 'SALES' AND COLUMN_NAME = 'DELIVERY_SERVICE_ID'"
            ))
            if res.scalar() == 0:
                print("Adding DELIVERY_SERVICE_ID column to SALES...")
                conn.execute(text("ALTER TABLE sales ADD delivery_service_id NUMBER NULL"))
                conn.commit()
                print("DELIVERY_SERVICE_ID column added successfully.")
            else:
                print("DELIVERY_SERVICE_ID column already exists.")
        except Exception as e:
            print(f"Error adding DELIVERY_SERVICE_ID: {e}")

if __name__ == "__main__":
    run_migrations()
