from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Boolean, Identity
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base

class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, Identity(start=1), primary_key=True)
    
    # Almacenamos únicamente hashes SHA-256 de 64 caracteres en hexadecimal
    token_jti_hash = Column(String(64), unique=True, nullable=False, index=True)
    refresh_token_hash = Column(String(64), unique=True, nullable=False, index=True)
    
    # Vinculación del Tenant y Sujeto
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff.id", ondelete="CASCADE"), nullable=True, index=True)
    restaurant_id = Column(Integer, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=True, index=True)
    
    # Hash del JTI padre para rastrear la genealogía del token (RTR) y detectar Replay Attacks
    parent_jti_hash = Column(String(64), nullable=True, index=True)
    
    # Expiración y auditoría básica
    expires_at = Column(DateTime, nullable=False, index=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)
    
    # Estado lógico del token (Compatibilidad nativa con Oracle usando Boolean)
    revoked = Column(Boolean, default=False, nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    
    # Fingerprinting y metadatos del dispositivo / sesión
    session_id = Column(String(50), nullable=False, index=True)
    device_id = Column(String(100), nullable=True, index=True)
    ip_address = Column(String(45), nullable=True)
    user_agent = Column(String(255), nullable=True)

    # Relaciones limpias con modelos existentes
    user = relationship("User", foreign_keys=[user_id])
    staff = relationship("Staff", foreign_keys=[staff_id])
    restaurant = relationship("Restaurant", foreign_keys=[restaurant_id])
