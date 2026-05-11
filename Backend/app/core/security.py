from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
import os
from dotenv import load_dotenv
import logging

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user_model import User
from app.models.staff_model import Staff

# Configurar logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = os.getenv("ALGORITHM")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


# 🔐 Hash
def hash_password(password: str):
    return pwd_context.hash(password)


# 🔐 Verify
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)


# 🔐 Create JWT
def create_access_token(data: dict, expires_delta: timedelta = None):
    to_encode = data.copy()

    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


# 🔐 Get current user from token
def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])

        user_id = payload.get("user_id")
        staff_id = payload.get("staff_id")

        if user_id is None and staff_id is None:
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            raise credentials_exception
        return user
    
    if staff_id:
        from app.models.staff_model import Staff
        staff = db.query(Staff).filter(Staff.id == staff_id).first()
        if staff is None or not staff.active:
            raise credentials_exception
        return staff

    raise credentials_exception


# 🔐 Require roles (MEJORADO)
def require_role(roles: list):
    def role_checker(current_user = Depends(get_current_user)):
        # Normalizamos el rol del usuario/staff para el chequeo
        raw_role = current_user.role.lower() if current_user.role else ""
        logger.info(f"AUTH - raw_role: '{raw_role}'")
        
        # Mapeo de nombres en español a nombres de permisos en el código
        role_map = {
            "cajero": "cashier",
            "mesero": "waiter",
            "cocina": "kitchen",
            "domicilio": "delivery",
            "gerente": "manager",
            "administrador": "admin",
            "admin": "admin",
            "manager": "manager",
            "cashier": "cashier",
            "waiter": "waiter",
            "kitchen": "kitchen",
            "delivery": "delivery"
        }
        
        normalized_role = role_map.get(raw_role, raw_role)
        logger.info(f"AUTH - normalized_role: '{normalized_role}'")
        logger.info(f"AUTH - required_roles: {roles}")
        
        # El administrador (admin) siempre tiene acceso a todo
        if normalized_role == "admin":
            logger.info("AUTH - Access granted as admin")
            return current_user

        if normalized_role not in roles:
            logger.error(f"AUTH - Access DENIED. {normalized_role} not in {roles}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No tienes permisos para esta acción. Rol detectado: {normalized_role}"
            )
        logger.info(f"AUTH - Access granted as {normalized_role}")
        return current_user
    return role_checker


# 🔥 Helpers listos
def require_admin(user = Depends(require_role(["admin"]))):
    return user


def require_manager(user = Depends(require_role(["admin", "manager"]))):
    return user


def require_employee(user = Depends(require_role(["admin", "manager", "employee", "cashier", "waiter", "kitchen", "delivery"]))):
    return user


def require_cashier(user = Depends(require_role(["admin", "manager", "cashier"]))):
    return user