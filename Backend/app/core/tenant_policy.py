"""
app/core/tenant_policy.py

Capa de Política de Aislamiento Multi-Tenant Centralizada.

REGLA ABSOLUTA: Todo acceso a un recurso de un tenant (restaurante) DEBE pasar
por esta capa antes de cualquier operación de lectura o escritura en la BD.

Esta capa resuelve:
- IDOR (Insecure Direct Object Reference)
- Cross-tenant data leakage
- Broken Object Level Authorization
- Privilege escalation inter-tenant
"""
import logging
from typing import Union
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.user_model import User
from app.models.staff_model import Staff
from app.models.restaurant_model import Restaurant
from app.core.exceptions import TenantMismatchException

logger = logging.getLogger("app.core.tenant_policy")

# Tipo union para anotaciones
TenantSubject = Union[User, Staff]


# ─────────────────────────────────────────────────────────────────────────────
# HELPER INTERNO: determina si el sujeto es Staff o User
# ─────────────────────────────────────────────────────────────────────────────
def _is_staff(subject: TenantSubject) -> bool:
    """Devuelve True si el sujeto es un miembro de personal (Staff)."""
    return hasattr(subject, "pin_hash")


def _get_subject_restaurant_id(subject: TenantSubject) -> int | None:
    """Extrae el restaurant_id del sujeto de forma segura."""
    return getattr(subject, "restaurant_id", None)


def _get_subject_display_name(subject: TenantSubject) -> str:
    """Nombre identificable del sujeto para logs (sin datos sensibles)."""
    if _is_staff(subject):
        return f"Staff(id={subject.id}, name='{subject.name}', role='{subject.role}')"
    return f"User(id={subject.id}, username='{subject.username}', role='{subject.role}')"


# ─────────────────────────────────────────────────────────────────────────────
# FUNCIÓN PRINCIPAL: verificar acceso al restaurante
# ─────────────────────────────────────────────────────────────────────────────
def assert_restaurant_access(
    db: Session,
    restaurant_id: int,
    subject: TenantSubject,
    action: str = "acceder"
) -> Restaurant:
    """
    Verificación central de acceso a un restaurante.

    Reglas:
      - Staff: SÓLO puede acceder a su restaurant_id asignado en BD.
      - User con rol 'admin' (dueño): debe ser owner_id del restaurante.
      - User con otros roles: debe tener restaurant_id == restaurant_id.

    Siempre consulta la BD. NUNCA confía únicamente en el JWT.

    Retorna el objeto Restaurant si el acceso es válido.
    Lanza TenantMismatchException (→ HTTP 403) si el acceso es denegado.
    """
    subject_name = _get_subject_display_name(subject)
    subject_rid = _get_subject_restaurant_id(subject)

    # ── RAMA 1: Staff ────────────────────────────────────────────────────────
    if _is_staff(subject):
        if subject_rid != restaurant_id:
            logger.error(
                f"TENANT_BREACH [Staff]: {subject_name} intentó {action} en "
                f"restaurante {restaurant_id} pero pertenece al restaurante {subject_rid}."
            )
            raise TenantMismatchException(
                f"Aislamiento de tenant: no tienes acceso al restaurante {restaurant_id}."
            )
        # Confirmar que el restaurante existe y está activo en BD
        restaurant = db.query(Restaurant).filter(
            Restaurant.id == restaurant_id,
            Restaurant.active == True
        ).first()
        if not restaurant:
            raise HTTPException(status_code=404, detail="Restaurante no encontrado o inactivo.")
        return restaurant

    # ── RAMA 2: User admin/dueño ─────────────────────────────────────────────
    if subject.role in ("admin", "administrador"):
        restaurant = db.query(Restaurant).filter(
            Restaurant.id == restaurant_id,
            Restaurant.owner_id == subject.id,
            Restaurant.active == True
        ).first()
        if restaurant:
            return restaurant  # Es el propietario legítimo

        # Fallback: también puede ser un admin asignado directamente a ese restaurante
        if subject_rid == restaurant_id:
            restaurant = db.query(Restaurant).filter(
                Restaurant.id == restaurant_id,
                Restaurant.active == True
            ).first()
            if restaurant:
                return restaurant

        logger.error(
            f"TENANT_BREACH [Admin]: {subject_name} intentó {action} en restaurante "
            f"{restaurant_id} sin ser propietario ni estar asignado."
        )
        raise TenantMismatchException(
            f"Aislamiento de tenant: no eres propietario del restaurante {restaurant_id}."
        )

    # ── RAMA 3: User con otros roles (manager, cashier, waiter, kitchen...) ──
    if subject_rid != restaurant_id:
        logger.error(
            f"TENANT_BREACH [User]: {subject_name} intentó {action} en "
            f"restaurante {restaurant_id} pero pertenece al restaurante {subject_rid}."
        )
        raise TenantMismatchException(
            f"Aislamiento de tenant: no tienes acceso al restaurante {restaurant_id}."
        )

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id,
        Restaurant.active == True
    ).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurante no encontrado o inactivo.")
    return restaurant


# ─────────────────────────────────────────────────────────────────────────────
# OBJECT-LEVEL AUTHORIZATION: verificar que un objeto pertenece al tenant
# ─────────────────────────────────────────────────────────────────────────────
def assert_object_belongs_to_tenant(
    obj,
    subject: TenantSubject,
    db: Session,
    object_label: str = "recurso"
) -> None:
    """
    Verifica que un objeto de la BD (Sale, Product, Expense, Staff, etc.)
    pertenezca al mismo restaurante que el sujeto autenticado.

    Llama internamente a assert_restaurant_access para garantizar
    que el sujeto también tiene acceso a ese restaurante.

    Uso:
        sale = db.query(Sale).filter(Sale.id == sale_id).first()
        if not sale:
            raise HTTPException(404)
        assert_object_belongs_to_tenant(sale, current_user, db, "venta")
        # A partir de aquí, es seguro operar sobre `sale`
    """
    obj_restaurant_id = getattr(obj, "restaurant_id", None)
    if obj_restaurant_id is None:
        logger.critical(
            f"SECURITY: {object_label} no tiene campo restaurant_id. "
            "Imposible verificar aislamiento de tenant."
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error de configuración de seguridad interna."
        )

    # Primero verificamos que el sujeto tiene acceso al restaurante del objeto
    assert_restaurant_access(db, obj_restaurant_id, subject, action=f"operar {object_label}")


# ─────────────────────────────────────────────────────────────────────────────
# RBAC: verificar roles específicos del tenant
# ─────────────────────────────────────────────────────────────────────────────

# Mapa normalizado de roles (español → clave interna)
ROLE_MAP = {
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
    "delivery": "delivery",
    "employee": "employee",
}

# Jerarquía: cada rol implica los roles listados a su derecha (incluido él mismo)
ROLE_HIERARCHY = {
    "admin": {"admin", "manager", "cashier", "waiter", "kitchen", "delivery", "employee"},
    "manager": {"manager", "cashier", "waiter", "kitchen", "delivery", "employee"},
    "cashier": {"cashier", "employee"},
    "waiter": {"waiter", "employee"},
    "kitchen": {"kitchen", "employee"},
    "delivery": {"delivery", "employee"},
    "employee": {"employee"},
}


def normalize_role(raw_role: str) -> str:
    """Normaliza el rol del sujeto usando el mapa de roles."""
    return ROLE_MAP.get(raw_role.lower().strip(), raw_role.lower().strip())


def subject_has_role(subject: TenantSubject, required_role: str) -> bool:
    """
    Verifica si el sujeto tiene el rol requerido (considerando jerarquía).
    """
    raw_role = getattr(subject, "role", "") or ""
    normalized = normalize_role(raw_role)
    allowed_roles = ROLE_HIERARCHY.get(normalized, {normalized})
    return required_role in allowed_roles


def assert_role_in_tenant(
    db: Session,
    restaurant_id: int,
    subject: TenantSubject,
    required_role: str,
    action: str = "ejecutar esta acción"
) -> Restaurant:
    """
    Verifica aislamiento de tenant Y nivel de rol requerido.
    Lanza HTTP 403 si cualquiera de las dos falla.
    """
    restaurant = assert_restaurant_access(db, restaurant_id, subject, action)
    if not subject_has_role(subject, required_role):
        raw_role = getattr(subject, "role", "unknown")
        logger.warning(
            f"RBAC_DENIED: {_get_subject_display_name(subject)} intentó {action} "
            f"en restaurante {restaurant_id} con rol '{raw_role}' (requiere '{required_role}')."
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permiso denegado: se requiere rol '{required_role}' o superior."
        )
    return restaurant
