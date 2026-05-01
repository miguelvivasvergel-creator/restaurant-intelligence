import sys
import os

# Add Backend folder to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.db.session import engine
from sqlalchemy import text

def run_migration():
    with engine.connect() as conn:
        print("Adding logo_url to restaurants...")
        try:
            conn.execute(text("ALTER TABLE restaurants ADD logo_url VARCHAR(MAX) NULL;"))
            conn.commit()
            print("Success")
        except Exception as e:
            print(f"Error: {e}")

        print("Adding image_url to products...")
        try:
            conn.execute(text("ALTER TABLE products ADD image_url VARCHAR(MAX) NULL;"))
            conn.commit()
            print("Success")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    run_migration()
