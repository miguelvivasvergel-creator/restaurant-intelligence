from sqlalchemy import Column, String, DateTime
from datetime import datetime
from app.db.session import Base

class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    # Almacenamos el hash SHA-256 del JTI del Access Token para máxima privacidad y uniformidad
    jti_hash = Column(String(64), primary_key=True, index=True)
    
    # Expiración y auditoría de la revocación
    expires_at = Column(DateTime, nullable=False, index=True)
    revoked_at = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)
    
    # Motivo de la revocación (e.g. "logout", "admin_revocation", "compromised_session")
    reason = Column(String(255), nullable=True)
