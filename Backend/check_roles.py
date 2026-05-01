
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models.staff_model import Staff
from app.models.user_model import User

DATABASE_URL = "mssql+pyodbc://sa:MiguelJv%402026@db:1433/RestaurantDB?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
db = SessionLocal()

print("--- STAFF MEMBERS ---")
staff = db.query(Staff).all()
for s in staff:
    print(f"ID: {s.id}, Name: {s.name}, Role: {s.role}, RestaurantID: {s.restaurant_id}")

print("\n--- USERS ---")
users = db.query(User).all()
for u in users:
    print(f"ID: {u.id}, Username: {u.username}, Role: {u.role}")

db.close()
