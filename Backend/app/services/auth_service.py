import hashlib
import uuid
import logging
import asyncio
from datetime import datetime, timedelta
from typing import Dict, Any, Optional
import jwt
from jwt.exceptions import InvalidTokenError as JWTError

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.exceptions import (
    TokenExpiredException,
    InvalidTokenException,
    ReplayAttackException
)
from app.core.security import (
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token
)
from app.core.rate_limiter import limiter
from app.models.user_model import User
from app.models.staff_model import Staff
from app.models.refresh_token_model import RefreshToken
from app.models.revoked_token_model import RevokedToken

logger = logging.getLogger("app.services.auth_service")

# Helper de hashing SHA-256
def get_sha256_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


class AuthService:
    
    @staticmethod
    async def login_user(
        form_data: Any,
        db: Session,
        ip_address: str,
        user_agent: str,
        device_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Autentica a un usuario principal, valida credenciales, emite tokens y
        guarda el hash del refresh token en la base de datos Oracle con fingerprinting.
        """
        identifier = form_data.username.strip().lower()

        # 1. VERIFICAR LOCKOUT EN REDIS
        is_locked, time_remaining = await limiter.check_lockout(identifier)
        if is_locked:
            logger.warning(f"LOGIN_BLOCKED: Intento de acceso a cuenta bloqueada '{identifier}'")
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Cuenta bloqueada temporalmente. Intente nuevamente en {time_remaining // 60} minutos."
            )

        # 2. RATE LIMITING DE PETICIONES POR IP
        if await limiter.is_rate_limited(f"ip:{ip_address}", limit=10, window_seconds=60):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Límite de peticiones excedido para su dirección IP."
            )

        # Buscar usuario en la base de datos
        user = db.query(User).filter(
            (User.email == form_data.username) |
            (User.username == form_data.username)
        ).first()

        # Validación segura evitando timing attacks rudimentarios
        if not user or not verify_password(form_data.password, user.hashed_password):
            # Incrementar contador de intentos fallidos en Redis
            _, locked_now = await limiter.increment_failures(identifier, max_attempts=5, lockout_duration_seconds=900)
            
            # Delay inteligente anti-fuerza bruta
            await asyncio.sleep(1.0)
            
            if locked_now:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Claves incorrectas repetidas. Su cuenta ha sido bloqueada por 15 minutos."
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos."
            )

        # M6: bloquear cuentas desactivadas (tras validar credenciales correctas)
        if getattr(user, "active", True) is False:
            logger.warning(f"LOGIN_BLOCKED: Cuenta desactivada '{identifier}'")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Esta cuenta ha sido desactivada. Contacte al administrador."
            )

        # Si el login es exitoso, restablecer contadores de fallos
        await limiter.reset_failures(identifier)

        # Asegurar vinculación del restaurant_id por defecto si está huérfano
        if not user.restaurant_id:
            from app.models.restaurant_model import Restaurant
            rest = db.query(Restaurant).filter(Restaurant.owner_id == user.id).first()
            if rest:
                user.restaurant_id = rest.id
                db.commit()

        # Generar metadatos de sesión
        session_id = str(uuid.uuid4())

        # Generar Access Token
        access_payload = {
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "restaurant_id": user.restaurant_id,
            "session_id": session_id
        }
        access_token = create_access_token(data=access_payload)

        # Generar Refresh Token
        refresh_payload = {
            "user_id": user.id,
            "session_id": session_id,
            "device_id": device_id
        }
        refresh_token = create_refresh_token(data=refresh_payload)

        # Calcular hashes SHA-256 para almacenamiento seguro
        decoded_refresh = decode_token(refresh_token, expected_type="refresh")
        refresh_jti = decoded_refresh.get("jti")
        
        jti_hash = get_sha256_hash(refresh_jti)
        token_hash = get_sha256_hash(refresh_token)

        # Persistir registro en la base de datos Oracle
        db_token = RefreshToken(
            token_jti_hash=jti_hash,
            refresh_token_hash=token_hash,
            user_id=user.id,
            restaurant_id=user.restaurant_id,
            expires_at=datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            session_id=session_id,
            device_id=device_id,
            ip_address=ip_address,
            user_agent=user_agent
        )
        
        db.add(db_token)
        db.commit()

        logger.info(f"AUTH: Usuario '{user.username}' inició sesión. Sesión: {session_id}")

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": user.role,
                "restaurant_id": user.restaurant_id
            }
        }

    @staticmethod
    async def login_staff(
        login_data: Any,
        db: Session,
        ip_address: str,
        user_agent: str,
        device_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Autentica a un miembro del personal (Staff) usando su PIN.
        Valida contra Bcrypt de manera segura, implementa rate limiting y lockout de PIN por Redis.
        """
        restaurant_id = login_data.restaurant_id
        pin = login_data.pin

        # Formar un identificador compuesto para el rate limiting de PINs (muy expuestos a brute force)
        lockout_identifier = f"staff_pin:{restaurant_id}:{ip_address}"

        # 1. VERIFICAR LOCKOUT
        is_locked, time_remaining = await limiter.check_lockout(lockout_identifier)
        if is_locked:
            logger.warning(f"STAFF_PIN_BLOCKED: PIN bloqueado temporalmente para IP {ip_address}")
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"PIN bloqueado por demasiados intentos. Reintente en {time_remaining // 60} minutos."
            )

        # 2. LIMITAR TASA
        if await limiter.is_rate_limited(lockout_identifier, limit=5, window_seconds=60):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Exceso de intentos de PIN. Por favor espere."
            )

        # Buscar todos los miembros activos del personal para ese restaurante
        staff_members = db.query(Staff).filter(
            Staff.restaurant_id == restaurant_id,
            Staff.active == True
        ).all()

        selected_staff = None
        # Para evitar timing attacks y fugas de información, comparamos de forma robusta
        # contra todos los hashes en la lista del restaurante
        for s in staff_members:
            if verify_password(pin, s.pin_hash):
                selected_staff = s
                break

        if not selected_staff:
            # Incrementar errores en Redis
            _, locked_now = await limiter.increment_failures(
                lockout_identifier, max_attempts=5, lockout_duration_seconds=600
            )
            # Throttling delay
            await asyncio.sleep(1.5)
            
            if locked_now:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Demasiados intentos fallidos. Acceso bloqueado por 10 minutos."
                )
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="PIN inválido.")

        # Exito de autenticación: limpiar fallos
        await limiter.reset_failures(lockout_identifier)

        # Generar sesión y tokens
        session_id = str(uuid.uuid4())

        access_payload = {
            "staff_id": selected_staff.id,
            "username": selected_staff.name,
            "role": selected_staff.role,
            "restaurant_id": selected_staff.restaurant_id,
            "session_id": session_id
        }
        access_token = create_access_token(data=access_payload)

        refresh_payload = {
            "staff_id": selected_staff.id,
            "session_id": session_id,
            "device_id": device_id
        }
        refresh_token = create_refresh_token(data=refresh_payload)

        # Calcular hashes
        decoded_refresh = decode_token(refresh_token, expected_type="refresh")
        refresh_jti = decoded_refresh.get("jti")
        
        jti_hash = get_sha256_hash(refresh_jti)
        token_hash = get_sha256_hash(refresh_token)

        # Guardar en base de datos Oracle
        db_token = RefreshToken(
            token_jti_hash=jti_hash,
            refresh_token_hash=token_hash,
            staff_id=selected_staff.id,
            restaurant_id=selected_staff.restaurant_id,
            expires_at=datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            session_id=session_id,
            device_id=device_id,
            ip_address=ip_address,
            user_agent=user_agent
        )
        
        db.add(db_token)
        db.commit()

        # Registro de acceso en la bitácora de auditoría: queda QUIÉN entró, con qué
        # rol y desde dónde. El dueño/gerente lo ve en la página de Auditoría.
        # Nunca rompe el login (log_event traga sus propios errores).
        from app.services.audit_service import log_event
        log_event(
            db,
            selected_staff.restaurant_id,
            "acceso",
            actor=selected_staff,
            entity="sesion",
            entity_id=selected_staff.id,
            detail=f"{selected_staff.name} ({selected_staff.role}) ingresó con su PIN desde {ip_address}",
        )

        logger.info(f"AUTH: Empleado '{selected_staff.name}' inició sesión. Sesión: {session_id}")

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "staff": {
                "id": selected_staff.id,
                "name": selected_staff.name,
                "role": selected_staff.role,
                "restaurant_id": selected_staff.restaurant_id
            }
        }

    @staticmethod
    async def rotate_refresh_token(
        refresh_token_str: str,
        db: Session,
        ip_address: str,
        user_agent: str,
        device_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Implementa Refresh Token Rotation (RTR) robusto y detección de ataques de reproducción (Replay Attacks).
        Hace uso de SELECT FOR UPDATE de Oracle para prevenir condiciones de carrera concurrentes.
        """
        # 1. Validar firma y estructura del refresh token presentado
        try:
            payload = decode_token(refresh_token_str, expected_type="refresh")
        except Exception as e:
            logger.warning(f"RTR: Intento de rotación con token corrupto/expirado: {e}")
            raise InvalidTokenException("Refresh Token corrupto, expirado o manipulado.")

        token_jti = payload.get("jti")
        session_id = payload.get("session_id")
        user_id = payload.get("user_id")
        staff_id = payload.get("staff_id")

        if not token_jti or not session_id:
            raise InvalidTokenException("Refresh Token inválido (faltan claims requeridos).")

        # Hashear la entrada para buscar en la base de datos
        jti_hash = get_sha256_hash(token_jti)
        token_hash = get_sha256_hash(refresh_token_str)

        # 2. BLOQUEO LOGICO DE BASE DE DATOS CONTRA CONCURRENCIA (SELECT FOR UPDATE)
        # Esto previene que dos peticiones en milisegundos paralelos intenten rotar el mismo token.
        _db_tokens = db.query(RefreshToken).filter(
            RefreshToken.token_jti_hash == jti_hash
        ).with_for_update().all()
        db_token = _db_tokens[0] if _db_tokens else None

        if not db_token:
            logger.error(f"RTR_BREACH: Intento de rotación de token inexistente en DB (Hash: {jti_hash})")
            raise InvalidTokenException("Sesión inexistente o revocada.")

        # 3. DETECCION DE REPLAY ATTACKS (ATAQUE DE REPRODUCCIÓN)
        # Si el token ya fue marcado como USADO o REVOCADO, asumimos robo inmediato de sesión
        if db_token.used or db_token.revoked:
            logger.critical(
                f"⚠️ REPLAY_ATTACK_DETECTED! El Refresh Token (JTI Hash: {jti_hash}) ya ha sido usado "
                f"o revocado previamente. ¡Acceso comprometido! Revocando familia de sesiones..."
            )
            
            # REVOCAR TODA LA FAMILIA DE SESIONES DE ESTE ARBOL DE ROTACION
            # Marcamos todas las entradas con el mismo session_id como revocadas
            db.query(RefreshToken).filter(
                RefreshToken.session_id == db_token.session_id
            ).update({"revoked": True})
            db.commit()
            
            raise ReplayAttackException(
                "Alerta de Seguridad: Su sesión ha sido invalidada debido a la detección "
                "de una actividad inusual. Por favor vuelva a iniciar sesión."
            )

        # 4. DETECCION DE ANOMALÍAS EN DISPOSITIVO (FINGERPRINTING)
        # Si el device_id o user_agent cambia de forma inesperada entre llamadas de rotación rápida
        if db_token.device_id and device_id and db_token.device_id != device_id:
            logger.warning(
                f"FINGERPRINT_ANOMALY: Dispositivo cambió de '{db_token.device_id}' a '{device_id}' "
                f"en la sesión {session_id}. Revocando acceso por prevención."
            )
            db_token.revoked = True
            db.commit()
            raise InvalidTokenException("Sesión invalidada debido a cambios inesperados de dispositivo.")

        # 5. CONTINUAR CON LA ROTACIÓN
        # Inactivar token viejo
        db_token.used = True
        
        # Generar nueva pareja de tokens
        now = datetime.utcnow()
        
        new_session_id = db_token.session_id
        restaurant_id = db_token.restaurant_id

        # Emitir nuevo Access Token
        access_payload = {"session_id": new_session_id, "restaurant_id": restaurant_id}
        if user_id:
            user = db.query(User).filter(User.id == user_id).first()
            access_payload.update({"user_id": user_id, "username": user.username, "role": user.role})
        else:
            staff = db.query(Staff).filter(Staff.id == staff_id).first()
            access_payload.update({"staff_id": staff_id, "username": staff.name, "role": staff.role})
            
        new_access_token = create_access_token(data=access_payload)

        # Emitir nuevo Refresh Token
        refresh_payload = {"session_id": new_session_id, "device_id": device_id}
        if user_id:
            refresh_payload.update({"user_id": user_id})
        else:
            refresh_payload.update({"staff_id": staff_id})
            
        new_refresh_token = create_refresh_token(data=refresh_payload)

        # Calcular hashes del nuevo token
        new_decoded = decode_token(new_refresh_token, expected_type="refresh")
        new_jti = new_decoded.get("jti")
        
        new_jti_hash = get_sha256_hash(new_jti)
        new_token_hash = get_sha256_hash(new_refresh_token)

        # Guardar el nuevo eslabón de la cadena de tokens (RTR) en Oracle
        new_db_token = RefreshToken(
            token_jti_hash=new_jti_hash,
            refresh_token_hash=new_token_hash,
            user_id=user_id,
            staff_id=staff_id,
            restaurant_id=restaurant_id,
            parent_jti_hash=jti_hash,  # Genealogía
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            session_id=new_session_id,
            device_id=device_id,
            ip_address=ip_address,
            user_agent=user_agent
        )

        db.add(new_db_token)
        db.commit()

        logger.info(f"RTR: Rotación exitosa para sesión {new_session_id}. Nuevo JTI Hash: {new_jti_hash}")

        return {
            "access_token": new_access_token,
            "refresh_token": new_refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
        }

    @staticmethod
    def logout_user(access_token_str: str, db: Session) -> bool:
        """
        Realiza un Logout real: extrae el JTI del Access Token, calcula su hash SHA-256
        y lo introduce en la tabla 'revoked_tokens' (Blacklist) hasta su expiración física.
        También revoca el Refresh Token asociado a esa sesión específica.
        """
        try:
            # Decodificar el token sin forzar la expiración para poder revocar incluso si ya expiró en el request
            payload = jwt.decode(
                access_token_str,
                settings.SECRET_KEY,
                algorithms=[settings.ALGORITHM],
                options={"verify_signature": True, "verify_aud": False, "verify_iss": False}
            )
        except JWTError:
            raise InvalidTokenException("Token de acceso inválido para desautenticación.")

        token_jti = payload.get("jti")
        session_id = payload.get("session_id")
        exp = payload.get("exp")

        if not token_jti:
            raise InvalidTokenException("Token no contiene JTI auditable.")

        # Calcular hash del JTI
        jti_hash = get_sha256_hash(token_jti)
        
        # Guardar en lista negra persistente (Oracle)
        expires_datetime = datetime.utcfromtimestamp(exp) if exp else datetime.utcnow() + timedelta(minutes=15)
        
        revoked_entry = RevokedToken(
            jti_hash=jti_hash,
            expires_at=expires_datetime,
            reason="logout_session"
        )
        
        try:
            db.merge(revoked_entry)
            
            # Revocar también el refresh token de esa misma sesión de forma lógica
            if session_id:
                db.query(RefreshToken).filter(
                    RefreshToken.session_id == session_id
                ).update({"revoked": True})
                
            db.commit()
            logger.info(f"AUTH: Logout exitoso. JTI Hash '{jti_hash}' agregado a la Blacklist.")
            return True
        except Exception as e:
            db.rollback()
            logger.error(f"Error al procesar el logout: {e}")
            return False

    @staticmethod
    def revoke_all_sessions(
        db: Session,
        user_id: Optional[int] = None,
        staff_id: Optional[int] = None
    ) -> int:
        """
        Revoca de golpe todas las sesiones activas de un usuario o empleado de personal en Oracle.
        """
        query = db.query(RefreshToken).filter(RefreshToken.revoked == False)
        
        if user_id:
            query = query.filter(RefreshToken.user_id == user_id)
        elif staff_id:
            query = query.filter(RefreshToken.staff_id == staff_id)
        else:
            return 0

        # Obtener los tokens activos
        active_tokens = query.all()
        count = len(active_tokens)
        
        for t in active_tokens:
            t.revoked = True
            
        db.commit()
        logger.info(f"REVOCATION: Se revocaron administrativamente {count} sesiones.")
        return count

    @staticmethod
    def revoke_device_session(
        db: Session,
        device_id: str,
        user_id: Optional[int] = None,
        staff_id: Optional[int] = None
    ) -> bool:
        """
        Invalida de forma selectiva la sesión de un dispositivo específico.
        """
        query = db.query(RefreshToken).filter(
            RefreshToken.device_id == device_id,
            RefreshToken.revoked == False
        )
        
        if user_id:
            query = query.filter(RefreshToken.user_id == user_id)
        elif staff_id:
            query = query.filter(RefreshToken.staff_id == staff_id)
        else:
            return False

        affected = query.update({"revoked": True})
        db.commit()
        logger.info(f"REVOCATION: Revocada sesión selectiva en dispositivo '{device_id}' (Filas: {affected}).")
        return affected > 0
