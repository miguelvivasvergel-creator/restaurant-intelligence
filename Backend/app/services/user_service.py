from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models.user_model import User
from app.core.security import hash_password, verify_password, create_access_token
from datetime import timedelta


def register_user(user_data, db: Session):
    existing_email = db.query(User).filter(User.email == user_data.email).first()
    if existing_email:
        raise HTTPException(
            status_code=400,
            detail="Este correo electrónico ya está registrado. Por favor usa otro o inicia sesión."
        )

    existing_username = db.query(User).filter(User.username == user_data.username).first()
    if existing_username:
        raise HTTPException(
            status_code=400,
            detail="Este nombre de usuario ya está en uso. Por favor elige otro."
        )

    hashed = hash_password(user_data.password)

    new_user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed,
        role="admin"
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    from app.models.restaurant_model import Restaurant
    new_restaurant = Restaurant(
        name=user_data.restaurant_name,
        email=user_data.email,
        phone=user_data.phone,
        address=user_data.address,
        owner_id=new_user.id
    )
    db.add(new_restaurant)
    db.commit()
    db.refresh(new_restaurant)

    new_user.restaurant_id = new_restaurant.id
    db.commit()
    db.refresh(new_user)

    return new_user


def login_user(form_data, db: Session):
    user = db.query(User).filter(
        (User.email == form_data.username) |
        (User.username == form_data.username)
    ).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    # Si por alguna razón el usuario no tiene restaurant_id vinculado, buscamos el que posee
    if not user.restaurant_id:
        from app.models.restaurant_model import Restaurant
        rest = db.query(Restaurant).filter(Restaurant.owner_id == user.id).first()
        if rest:
            user.restaurant_id = rest.id
            db.commit()

    access_token = create_access_token(
        data={
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "restaurant_id": user.restaurant_id
        },
        expires_delta=timedelta(minutes=30)
    )

    refresh_token = create_access_token(
        data={
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "restaurant_id": user.restaurant_id
        },
        expires_delta=timedelta(days=7)
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }