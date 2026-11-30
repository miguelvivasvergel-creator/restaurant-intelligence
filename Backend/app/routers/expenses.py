from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.db.session import get_db
from app.schemas.expense_schema import ExpenseCreate, ExpenseResponse
from app.models.user_model import User
from app.core.security import require_manager
from app.core.business_time import normalize_range
from app.services.expense_service import (
    create_expense_service,
    get_expenses_service,
    delete_expense_service
)

router = APIRouter(prefix="/expenses", tags=["Expenses"])

@router.post("", response_model=ExpenseResponse)
def create_expense(
    expense: ExpenseCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    return create_expense_service(db, expense, current_user)

@router.get("", response_model=List[ExpenseResponse])
def get_expenses(
    restaurant_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    # Fechas del cliente (hora local del negocio) -> UTC naive [inicio, fin)
    start_date, end_date = normalize_range(start_date, end_date)
    return get_expenses_service(db, restaurant_id, current_user, start_date, end_date)

@router.delete("/{expense_id}")
def delete_expense(
    expense_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(require_manager)
):
    return delete_expense_service(db, expense_id, current_user)
