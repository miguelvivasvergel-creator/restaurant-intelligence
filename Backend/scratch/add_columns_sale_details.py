import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.db.session import SessionLocal
from sqlalchemy import text

def add_columns():
    db = SessionLocal()
    try:
        # Check if selected_options exists
        try:
            db.execute(text("ALTER TABLE sale_details ADD selected_options CLOB"))
            print("Added selected_options")
        except Exception as e:
            print("selected_options might already exist:", e)

        # Check if options_summary exists
        try:
            db.execute(text("ALTER TABLE sale_details ADD options_summary VARCHAR2(500)"))
            print("Added options_summary")
        except Exception as e:
            print("options_summary might already exist:", e)
            
        db.commit()
        print("Success")
    finally:
        db.close()

if __name__ == "__main__":
    add_columns()
