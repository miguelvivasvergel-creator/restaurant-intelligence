import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

if not os.getenv("DATABASE_URL"):
    load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

# Si estamos en el host intentando conectar al contenedor mapeado en 1533
if DATABASE_URL and "host.docker.internal" in DATABASE_URL and os.name == 'nt':
    # Intentar detectar si estamos fuera de docker y usar localhost
    print("Detected host.docker.internal in DATABASE_URL, using localhost for local execution...")
    DATABASE_URL = DATABASE_URL.replace("host.docker.internal", "localhost")

if not DATABASE_URL:
    print("Error: DATABASE_URL not found.")
    exit(1)

engine = create_engine(DATABASE_URL)

def fix_database():
    with engine.connect() as conn:
        print("Checking and adding missing columns...")
        
        # Add logo_url to restaurants
        try:
            conn.execute(text("ALTER TABLE restaurants ADD logo_url VARCHAR(500)"))
            conn.commit()
            print("Added logo_url to restaurants table.")
        except Exception as e:
            print(f"Note: logo_url check: {str(e)[:100]}...")

        # Add image_url to products
        try:
            conn.execute(text("ALTER TABLE products ADD image_url VARCHAR(500)"))
            conn.commit()
            print("Added image_url to products table.")
        except Exception as e:
            print(f"Note: image_url check: {str(e)[:100]}...")
            
        # Add staff_id to cash_sessions
        try:
            # Oracle no permite FOREIGN KEY inline en ALTER TABLE.
            # Se debe declarar como CONSTRAINT separado.
            conn.execute(text("ALTER TABLE cash_sessions ADD staff_id NUMBER(10)"))
            conn.execute(text("ALTER TABLE cash_sessions ADD CONSTRAINT fk_cs_staff FOREIGN KEY (staff_id) REFERENCES staff(id)"))
            conn.commit()
            print("Added staff_id to cash_sessions table.")
        except Exception as e:
            if "already" in str(e).lower() or "207" in str(e) or "column names in each table must be unique" in str(e).lower():
                print("Column staff_id already exists in cash_sessions.")
            else:
                print(f"Note: staff_id check (cash_sessions): {str(e)[:100]}...")

        # Add staff_id to sales
        try:
            # Oracle no permite FOREIGN KEY inline en ALTER TABLE.
            conn.execute(text("ALTER TABLE sales ADD staff_id NUMBER(10)"))
            conn.execute(text("ALTER TABLE sales ADD CONSTRAINT fk_sales_staff FOREIGN KEY (staff_id) REFERENCES staff(id)"))
            conn.commit()
            print("Added staff_id to sales table.")
        except Exception as e:
            if "already" in str(e).lower() or "column names in each table must be unique" in str(e).lower():
                print("Column staff_id already exists in sales.")
            else:
                print(f"Note: staff_id check (sales): {str(e)[:100]}...")

        # Add staff_id to expenses
        try:
            # Oracle no permite FOREIGN KEY inline en ALTER TABLE.
            conn.execute(text("ALTER TABLE expenses ADD staff_id NUMBER(10)"))
            conn.execute(text("ALTER TABLE expenses ADD CONSTRAINT fk_expenses_staff FOREIGN KEY (staff_id) REFERENCES staff(id)"))
            conn.commit()
            print("Added staff_id to expenses table.")
        except Exception as e:
            if "already" in str(e).lower() or "column names in each table must be unique" in str(e).lower():
                print("Column staff_id already exists in expenses.")
            else:
                print(f"Note: staff_id check (expenses): {str(e)[:100]}...")

        # Add created_at to sale_payments
        try:
            # Oracle usa TIMESTAMP en lugar de DATETIME.
            # SYSTIMESTAMP es el equivalente Oracle de GETUTCDATE() de SQL Server.
            conn.execute(text("ALTER TABLE sale_payments ADD created_at TIMESTAMP DEFAULT SYSTIMESTAMP"))
            conn.commit()
            print("Added created_at to sale_payments table.")
        except Exception as e:
            if "already" in str(e).lower() or "column names in each table must be unique" in str(e).lower():
                print("Column created_at already exists in sale_payments.")
            else:
                print(f"Note: created_at check (sale_payments): {str(e)[:100]}...")
        
        print("Database fix completed.")

if __name__ == "__main__":
    # From host, use localhost instead of host.docker.internal if needed
    # But since this script might be run inside docker or host, we can try to detect or just use .env
    fix_database()
