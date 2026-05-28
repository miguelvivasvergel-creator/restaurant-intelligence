import asyncio
import logging
from datetime import datetime
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.db.session import SessionLocal

logger = logging.getLogger("app.services.cleanup_service")

class TokenCleanupService:
    
    @staticmethod
    def purge_expired_tokens(db: Session) -> dict:
        """
        Ejecuta consultas nativas Oracle de alta velocidad para limpiar
        registros expirados de la base de datos de forma transaccional.
        """
        now = datetime.utcnow()
        logger.info(f"CLEANUP_JOB: Iniciando depuración de tokens expirados. Hora UTC: {now}")

        # 1. Eliminar access tokens revocados cuya expiración ya pasó (ya no son útiles en la blacklist)
        delete_revoked_sql = """
        DELETE FROM revoked_tokens 
        WHERE expires_at < :now
        """
        
        # 2. Eliminar refresh tokens expirados de la base de datos (ya no pueden ser rotados)
        delete_refresh_sql = """
        DELETE FROM refresh_tokens 
        WHERE expires_at < :now
        """

        try:
            # Ejecutar de forma directa
            revoked_result = db.execute(text(delete_revoked_sql), {"now": now})
            refresh_result = db.execute(text(delete_refresh_sql), {"now": now})
            
            db.commit()
            
            revoked_count = revoked_result.rowcount
            refresh_count = refresh_result.rowcount
            
            logger.info(
                f"CLEANUP_JOB: Depuración completada con éxito. "
                f"Registros purgados: {revoked_count} en revoked_tokens, {refresh_count} en refresh_tokens."
            )
            
            return {
                "status": "success",
                "purged_revoked": revoked_count,
                "purged_refresh": refresh_count
            }
            
        except Exception as e:
            db.rollback()
            logger.error(f"CLEANUP_JOB: Falló la depuración de base de datos Oracle: {e}")
            return {
                "status": "error",
                "detail": str(e)
            }

    @classmethod
    async def start_periodic_cleanup_loop(cls, interval_hours: int = 24):
        """
        Bucle de ejecución asíncrono y periódico que corre en segundo plano dentro de FastAPI
        para depurar la base de datos cada 'interval_hours' de forma automatizada y sin cron externo.
        """
        logger.info(f"CLEANUP_DAEMON: Iniciando demonio de limpieza automática (Intervalo: {interval_hours} horas).")
        
        # Esperar un delay inicial al arrancar para no interferir con el inicio de la app
        await asyncio.sleep(60)
        
        while True:
            try:
                # Usar SessionLocal de forma limpia cerrando siempre el context
                with SessionLocal() as db:
                    cls.purge_expired_tokens(db)
            except Exception as e:
                logger.error(f"CLEANUP_DAEMON: Error inesperado en el ciclo periódico de limpieza: {e}")
            
            # Dormir hasta la próxima ejecución (intervalo en segundos)
            await asyncio.sleep(interval_hours * 3600)
