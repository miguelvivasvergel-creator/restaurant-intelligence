from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel
from datetime import timedelta
from app.core.security import get_current_user, create_access_token
from app.models.staff_model import Staff

from app.db.session import get_db
from app.schemas.user_schema import UserCreate, UserResponse
from app.services.user_service import register_user, login_user
from app.models.user_model import User

router = APIRouter(tags=["Auth"])


# =========================
# REGISTER
# =========================
@router.post("/register", response_model=UserResponse)
def register(user: UserCreate, db: Session = Depends(get_db)):
    return register_user(user, db)


# =========================
# LOGIN
# =========================
@router.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    return login_user(form_data, db)


# =========================
# STAFF LOGIN (VIA PIN)
# =========================
class StaffLoginRequest(BaseModel):
    restaurant_id: int
    pin: str

@router.post("/staff-login")
async def staff_login(
    login_data: StaffLoginRequest,
    db: Session = Depends(get_db)
):
    staff = db.query(Staff).filter(
        Staff.restaurant_id == login_data.restaurant_id,
        Staff.pin == login_data.pin,
        Staff.active == True
    ).first()
    
    if not staff:
        import asyncio
        await asyncio.sleep(2)  # Anti-bruteforce delay
        raise HTTPException(status_code=401, detail="PIN inválido")
    
    access_token = create_access_token(
        data={
            "user_id": None,
            "staff_id": staff.id,
            "username": staff.name,
            "role": staff.role,
            "restaurant_id": staff.restaurant_id
        },
        expires_delta=timedelta(days=1)
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "staff": {
            "id": staff.id,
            "name": staff.name,
            "role": staff.role
        }
    }


# =========================
# CURRENT USER
# =========================
@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user