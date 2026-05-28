# ==========================================
# EXCEPCIONES EXISTENTES (MANTENER COMPATIBILIDAD)
# ==========================================
class NotAuthorizedException(Exception):
    """Lanzada cuando un usuario no tiene permisos suficientes."""
    pass


class ProductNotFoundException(Exception):
    """Lanzada cuando un producto no existe en el inventario."""
    pass


class InsufficientStockException(Exception):
    """Lanzada cuando el stock es insuficiente para una venta."""
    pass


# ==========================================
# NUEVAS EXCEPCIONES DE SEGURIDAD JWT Y MULTI-TENANT
# ==========================================
class TokenExpiredException(Exception):
    """Lanzada cuando un token JWT ha expirado."""
    def __init__(self, detail: str = "El token de acceso ha expirado"):
        self.detail = detail
        super().__init__(self.detail)


class InvalidTokenException(Exception):
    """Lanzada cuando un token JWT es inválido, malformado o su firma es incorrecta."""
    def __init__(self, detail: str = "Token inválido o firma incorrecta"):
        self.detail = detail
        super().__init__(self.detail)


class ReplayAttackException(Exception):
    """Lanzada ante la sospecha o detección de un ataque de reproducción de Refresh Token."""
    def __init__(self, detail: str = "Alerta de Seguridad: Se ha detectado un intento de reutilización de sesión"):
        self.detail = detail
        super().__init__(self.detail)


class TenantMismatchException(Exception):
    """Lanzada cuando se detecta un intento de acceso no autorizado cross-tenant (IDOR)."""
    def __init__(self, detail: str = "Aislamiento de Tenant: Acceso no autorizado a este recurso"):
        self.detail = detail
        super().__init__(self.detail)


class RateLimitExceededException(Exception):
    """Lanzada cuando se excede el límite de tasa (Rate Limiting) o la cuenta está bloqueada."""
    def __init__(self, detail: str = "Demasiadas peticiones. Intente nuevamente más tarde"):
        self.detail = detail
        super().__init__(self.detail)