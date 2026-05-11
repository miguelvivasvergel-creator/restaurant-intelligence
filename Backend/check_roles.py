
from sqlalchemy.orm import sessionmaker
from app.db.session import engine  # Reutilizamos la conexión central del proyecto.
                                   # Esta conexión ya está configurada para Oracle
                                   # y lee las credenciales desde el archivo .env
from app.models.staff_model import Staff
from app.models.user_model import User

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
