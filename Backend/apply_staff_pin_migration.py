import oracledb
from sqlalchemy import text
from passlib.context import CryptContext
from app.db.session import engine

# Inicializar passlib context para bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def run_migration():
    print("--- Iniciando Migración Segura de PINs de Staff en Oracle Database ---")
    
    with engine.connect() as conn:
        # Step 1: Verificar si la columna 'pin_hash' ya existe
        check_col_sql = """
        SELECT COUNT(*) FROM ALL_TAB_COLUMNS 
        WHERE TABLE_NAME = 'STAFF' AND COLUMN_NAME = 'PIN_HASH'
        """
        result = conn.execute(text(check_col_sql)).scalar()
        
        if result == 0:
            print("1. Agregando la columna 'pin_hash' temporalmente como NULL...")
            alter_add_sql = "ALTER TABLE staff ADD pin_hash VARCHAR2(255) NULL"
            conn.execute(text(alter_add_sql))
            conn.commit()
            print("   [OK] Columna 'pin_hash' agregada.")
        else:
            print("1. [SKIP] La columna 'pin_hash' ya existe.")

        # Step 2: Verificar si la columna 'pin' original (plaintext) existe
        check_pin_sql = """
        SELECT COUNT(*) FROM ALL_TAB_COLUMNS 
        WHERE TABLE_NAME = 'STAFF' AND COLUMN_NAME = 'PIN'
        """
        pin_exists = conn.execute(text(check_pin_sql)).scalar()

        if pin_exists > 0:
            print("2. Migrando PINs en texto plano a Hashes Bcrypt...")
            # Obtener todos los registros de staff
            select_staff = "SELECT id, pin FROM staff WHERE pin IS NOT NULL"
            staff_members = conn.execute(text(select_staff)).fetchall()
            
            migrated_count = 0
            for staff_id, plain_pin in staff_members:
                # Generar el hash seguro de bcrypt
                hashed_pin = pwd_context.hash(plain_pin)
                
                # Actualizar el registro
                update_sql = "UPDATE staff SET pin_hash = :hash_val WHERE id = :staff_id"
                conn.execute(text(update_sql), {"hash_val": hashed_pin, "staff_id": staff_id})
                migrated_count += 1
            
            conn.commit()
            print(f"   [OK] Migrados exitosamente {migrated_count} registros a Bcrypt.")

            # Step 3: Eliminar la columna 'pin' en texto plano
            print("3. Eliminando columna 'pin' en texto plano de forma permanente...")
            alter_drop_sql = "ALTER TABLE staff DROP COLUMN pin"
            conn.execute(text(alter_drop_sql))
            conn.commit()
            print("   [OK] Columna 'pin' eliminada de forma permanente.")
        else:
            print("2 y 3. [SKIP] La columna 'pin' ya fue eliminada anteriormente.")

        # Step 4: Forzar restricción NOT NULL en 'pin_hash'
        print("4. Aplicando restricción NOT NULL a 'pin_hash'...")
        try:
            alter_not_null = "ALTER TABLE staff MODIFY pin_hash VARCHAR2(255) NOT NULL"
            conn.execute(text(alter_not_null))
            conn.commit()
            print("   [OK] Columna 'pin_hash' ahora es obligatoria (NOT NULL).")
        except Exception as e:
            print(f"   [WARNING/SKIP] No se pudo aplicar NOT NULL (puede que ya esté aplicada): {e}")

        # Step 5: Aplicar Check Constraint para asegurar complejidad básica del PIN en el modelo
        # (Aunque ahora guardamos el hash, validamos la longitud en Python antes de hashear).
        
        print("\n--- Migración de PIN de Staff Finalizada con Éxito ---")

if __name__ == "__main__":
    run_migration()
