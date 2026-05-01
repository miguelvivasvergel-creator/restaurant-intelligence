from app.db.session import engine
from sqlalchemy import text

with engine.connect() as conn:
    conn.execute(text("""
        UPDATE restaurants 
        SET phone = '+57 315 789 4562', 
            address = 'Carrera 12 # 15-20, Centro Histórico, Valledupar', 
            logo_url = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=1974&auto=format&fit=crop'
        WHERE id = 1
    """))
    conn.commit()
    print("Información de 'Donde Churry' actualizada con éxito.")
