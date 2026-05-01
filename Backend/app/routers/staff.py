from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.staff_model import Staff
from app.models.expense_model import Expense
from app.schemas.staff_schema import StaffCreate, StaffUpdate, StaffResponse, StaffPublic, StaffPinRequest
from app.core.security import require_employee, require_manager
from app.models.user_model import User
from datetime import datetime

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
        
    new_staff = Staff(
        **staff.dict(),
        restaurant_id=restaurant_id
    )
    db.add(new_staff)
    db.commit()
    db.refresh(new_staff)
    return new_staff

# Endpoint público para validación de PIN en el portal - VA ANTES de /{restaurant_id} para evitar colisión
@router.post("/public/validate/{restaurant_id}", response_model=StaffPublic)
async def validate_staff_pin(
    restaurant_id: int,
    data: StaffPinRequest,
    db: Session = Depends(get_db)
):
    staff = db.query(Staff).filter(
        Staff.restaurant_id == restaurant_id,
        Staff.pin == data.pin,
        Staff.active == True
    ).first()
    
    if not staff:
        import asyncio
        await asyncio.sleep(2) # Anti-bruteforce delay
        raise HTTPException(status_code=401, detail="PIN inválido")
    
    return staff

@router.get("/list/{restaurant_id}", response_model=list[StaffResponse])
def get_staff_list(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    if current_user.restaurant_id and current_user.restaurant_id != restaurant_id:
        raise HTTPException(status_code=403, detail="No autorizado para este restaurante")
    return db.query(Staff).filter(Staff.restaurant_id == restaurant_id).all()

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

    # Anti-escalada de roles
    if staff_data.role == "admin" and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Solo administradores pueden asignar roles administrativos")

    update_data = staff_data.dict(exclude_unset=True)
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

