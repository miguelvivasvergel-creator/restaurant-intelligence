from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.staff_model import Staff
from app.models.expense_model import Expense
from app.schemas.staff_schema import StaffCreate, StaffUpdate, StaffResponse, StaffPublic, StaffPinRequest
from app.core.security import require_employee, require_manager, hash_password, verify_password
from app.models.user_model import User
from datetime import datetime

from app.models.sale_model import Sale

router = APIRouter(prefix="/staff", tags=["Staff"])

@router.post("/", response_model=StaffResponse)
def create_staff(
    staff: StaffCreate,
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    if current_user.restaurant_id and current_user.restaurant_id != restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado para este restaurante")

    # Anti-escalada de roles: solo un administrador puede crear personal con rol admin.
    # Sin esto, un gerente (require_manager) podría crear un PIN con privilegios totales.
    raw_role = (current_user.role or "").lower()
    if (staff.role or "").lower() in ("admin", "administrador") and raw_role not in ("admin", "administrador"):
        raise HTTPException(
            status_code=403,
            detail="Solo administradores pueden crear personal con rol administrativo"
        )

    staff_dict = staff.dict()
    pin = staff_dict.pop("pin")
    pin_hash = hash_password(pin)
        
    new_staff = Staff(
        **staff_dict,
        pin_hash=pin_hash,
        restaurant_id=restaurant_id
    )
    db.add(new_staff)
    db.commit()
    db.refresh(new_staff)
    return new_staff

@router.post("/public/validate/{restaurant_id}", response_model=StaffPublic)
async def validate_staff_pin(
    restaurant_id: int,
    data: StaffPinRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    ip_address = request.client.host if request.client else "127.0.0.1"
    lockout_identifier = f"staff_pin_val:{restaurant_id}:{ip_address}"

    # 1. VERIFICAR LOCKOUT EN REDIS
    from app.core.rate_limiter import limiter
    is_locked, time_remaining = await limiter.check_lockout(lockout_identifier)
    if is_locked:
        raise HTTPException(
            status_code=429,
            detail=f"PIN bloqueado por excesivos intentos fallidos. Reintente en {time_remaining // 60} minutos."
        )

    # 2. LIMITAR TASA
    if await limiter.is_rate_limited(lockout_identifier, limit=5, window_seconds=60):
        raise HTTPException(status_code=429, detail="Exceso de intentos de PIN. Por favor espere.")

    staff_members = db.query(Staff).filter(
        Staff.restaurant_id == restaurant_id,
        Staff.active == True
    ).all()

    selected_staff = None
    # Prevenir timing attacks loopando y verificando
    for s in staff_members:
        if verify_password(data.pin, s.pin_hash):
            selected_staff = s
            break

    if not selected_staff:
        await limiter.increment_failures(lockout_identifier, max_attempts=5, lockout_duration_seconds=600)
        import asyncio
        await asyncio.sleep(1.5)  # Anti-bruteforce delay
        raise HTTPException(status_code=401, detail="PIN inválido")

    # Éxito: reiniciar contadores
    await limiter.reset_failures(lockout_identifier)
    return selected_staff

@router.get("/list/{restaurant_id}", response_model=list[StaffResponse])
def get_staff_list(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    if current_user.restaurant_id and current_user.restaurant_id != restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado para este restaurante")
    
    staff_members = db.query(Staff).filter(Staff.restaurant_id == restaurant_id).all()
    
    # Obtener ventas activas de tipo domicilio que tengan un repartidor asignado y estén en curso
    active_sales = db.query(Sale).filter(
        Sale.restaurant_id == restaurant_id,
        Sale.sale_type == "delivery",
        Sale.status.in_(["despachada", "en_camino"]),
        Sale.staff_id.isnot(None)
    ).all()
    
    active_driver_ids = {sale.staff_id for sale in active_sales}
    
    for s in staff_members:
        if s.role == "Domicilio":
            s.availability = "Ocupado" if s.id in active_driver_ids else "Libre"
        else:
            s.availability = None
            
    return staff_members

@router.put("/{staff_id}", response_model=StaffResponse)
def update_staff(
    staff_id: int,
    staff_data: StaffUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff member not found")
    
    if current_user.restaurant_id and staff.restaurant_id != current_user.restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado para editar este personal")

    # Anti-escalada de roles (case-insensitive y compatible español/inglés).
    # El frontend envía "Admin" con mayúscula, por eso normalizamos antes de comparar.
    new_role = (staff_data.role or "").lower()
    current_role = (current_user.role or "").lower()
    if new_role in ("admin", "administrador") and current_role not in ("admin", "administrador"):
        raise HTTPException(status_code=403, detail="Solo administradores pueden asignar roles administrativos")

    update_data = staff_data.dict(exclude_unset=True)
    if "pin" in update_data:
        pin = update_data.pop("pin")
        update_data["pin_hash"] = hash_password(pin)

    for key, value in update_data.items():
        setattr(staff, key, value)
    
    db.commit()
    db.refresh(staff)
    return staff

@router.delete("/{staff_id}")
def delete_staff(
    staff_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff member not found")
    
    if current_user.restaurant_id and staff.restaurant_id != current_user.restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado")

    db.delete(staff)
    db.commit()
    return {"message": "Staff member deleted"}

@router.post("/{staff_id}/pay-salary")
def pay_salary(
    staff_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff member not found")
    
    if current_user.restaurant_id and staff.restaurant_id != current_user.restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado")

    if staff.salary <= 0:
        raise HTTPException(status_code=400, detail="El personal no tiene un salario configurado válido")

    # Crear gasto automáticamente
    new_expense = Expense(
        restaurant_id=staff.restaurant_id,
        user_id=current_user.id if not hasattr(current_user, "pin") else None,
        staff_id=current_user.id if hasattr(current_user, "pin") else None,
        description=f"PAGO NÓMINA: {staff.name} ({staff.role})",
        amount=float(staff.salary),
        category="Nómina",
        date=datetime.utcnow()
    )
    db.add(new_expense)
    db.commit()
    db.refresh(new_expense)
    
    return {"message": "Sueldo pagado y registrado como gasto", "expense_id": new_expense.id, "amount": staff.salary}

