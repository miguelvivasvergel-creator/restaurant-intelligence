import hmac
import hashlib
import logging
from cryptography.fernet import Fernet
from cryptography.fernet import InvalidToken

from app.core.config import settings

logger = logging.getLogger("app.core.whatsapp_security")

# Initialize Fernet instance if key is provided
_fernet = None
if settings.FERNET_SECRET_KEY:
    try:
        _fernet = Fernet(settings.FERNET_SECRET_KEY.encode())
    except ValueError as e:
        logger.error(f"Error inicializando Fernet con FERNET_SECRET_KEY: {e}")

def verify_meta_signature(raw_body: bytes, signature_header: str) -> bool:
    """
    Verifica la firma HMAC-SHA256 del webhook de Meta.
    Previene timing attacks usando hmac.compare_digest.
    """
    if not settings.WHATSAPP_APP_SECRET:
        logger.warning("WHATSAPP_APP_SECRET no configurado. Saltando verificación de firma de Meta (Modo Dev).")
        return True
        
    if not signature_header or not signature_header.startswith("sha256="):
        logger.warning("Header X-Hub-Signature-256 faltante o con formato incorrecto.")
        return False
        
    received_signature = signature_header.replace("sha256=", "", 1)
    
    expected_signature = hmac.new(
        settings.WHATSAPP_APP_SECRET.encode(),
        raw_body,
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(expected_signature, received_signature)

def encrypt_whatsapp_token(token: str) -> str:
    """
    Cifra un token de WhatsApp en texto plano para guardarlo de forma segura en la base de datos.
    """
    if not token:
        return token
        
    if not _fernet:
        logger.warning("FERNET_SECRET_KEY no está configurado. El token se guardará en texto plano.")
        return token
        
    try:
        return _fernet.encrypt(token.encode()).decode()
    except Exception as e:
        logger.error(f"Error al cifrar el token: {e}")
        return token

def decrypt_whatsapp_token(encrypted_token: str) -> str:
    """
    Descifra un token de WhatsApp cifrado recuperado de la base de datos.
    """
    if not encrypted_token:
        return encrypted_token
        
    if not _fernet:
        logger.warning("FERNET_SECRET_KEY no está configurado. Se asume que el token está en texto plano.")
        return encrypted_token
        
    try:
        return _fernet.decrypt(encrypted_token.encode()).decode()
    except InvalidToken:
        logger.warning("Token inválido o cifrado con otra clave. Devolviendo el valor original (quizás está en texto plano).")
        return encrypted_token
    except Exception as e:
        logger.error(f"Error al descifrar el token: {e}")
        return encrypted_token
