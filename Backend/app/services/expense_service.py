from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models.expense_model import Expense
from app.models.restaurant_model import Restaurant
from app.models.user_model import User
from app.schemas.expense_schema import ExpenseCreate, ExpenseUpdate
from datetime import datetime

def _get_owned_restaurant(db: Session, restaurant_id: int, current_user):
    if current_user.restaurant_id and current_user.restaurant_id == restaurant_id:
        return True
    
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id,
        Restaurant.owner_id == current_user.id
    ).first()
    if not restaurant:
        raise HTTPException(status_code=403, detail="No autorizado para este restaurante")
    return restaurant

def create_expense_service(db: Session, expense_data: ExpenseCreate, current_user):
    if expense_data.amount <= 0:
        raise HTTPException(status_code=400, detail="El monto del gasto debe ser mayor a cero")
    
    _get_owned_restaurant(db, expense_data.restaurant_id, current_user)
    
    new_expense = Expense(
        restaurant_id=expense_data.restaurant_id,
        user_id=current_user.id if not hasattr(current_user, "pin") else None,
        staff_id=current_user.id if hasattr(current_user, "pin") else None,
        category=expense_data.category,
        amount=expense_data.amount,
        description=expense_data.description,
        date=expense_data.date or datetime.utcnow()
    )
    db.add(new_expense)
    db.commit()
    db.refresh(new_expense)
    return new_expense

def get_expenses_service(
    db: Session, 
    restaurant_id: int, 
    current_user,
    start_date=None,
    end_date=None
):
    _get_owned_restaurant(db, restaurant_id, current_user)
    
    query = db.query(Expense).filter(Expense.restaurant_id == restaurant_id)
    
    if start_date:
        query = query.filter(Expense.date >= start_date)
    if end_date:
        query = query.filter(Expense.date <= end_date)
        
    return query.order_by(Expense.date.desc()).all()

def delete_expense_service(db: Session, expense_id: int, current_user):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Gasto no encontrado")
    
    _get_owned_restaurant(db, expense.restaurant_id, current_user)
    
    db.delete(expense)
    db.commit()
    return {"detail": "Gasto eliminado"}
