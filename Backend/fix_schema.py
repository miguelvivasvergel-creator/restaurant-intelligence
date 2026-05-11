import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if DATABASE_URL and "host.docker.internal" in DATABASE_URL and os.name == 'nt':
    DATABASE_URL = DATABASE_URL.replace("host.docker.internal", "localhost")

engine = create_engine(DATABASE_URL)

def fix_nullability():
    with engine.connect() as conn:
        print("Modificando nullability de user_id en tablas...")
        
        try:
            # Oracle NO usa 'ALTER COLUMN'. La sintaxis correcta es 'MODIFY'.
            conn.execute(text("ALTER TABLE cash_sessions MODIFY (user_id NUMBER(10) NULL)"))
            conn.commit()
            print("user_id en cash_sessions ahora permite NULL.")
        except Exception as e:
            print(f"Error en cash_sessions: {str(e)[:100]}...")

        try:
            conn.execute(text("ALTER TABLE sales MODIFY (user_id NUMBER(10) NULL)"))
            conn.commit()
            print("user_id en sales ahora permite NULL.")
        except Exception as e:
            print(f"Error en sales: {str(e)[:100]}...")

        try:
            conn.execute(text("ALTER TABLE expenses MODIFY (user_id NUMBER(10) NULL)"))
            conn.commit()
            print("user_id en expenses ahora permite NULL.")
        except Exception as e:
            print(f"Error en expenses: {str(e)[:100]}...")
        
        print("Database fix completed.")

if __name__ == "__main__":
    fix_nullability()
