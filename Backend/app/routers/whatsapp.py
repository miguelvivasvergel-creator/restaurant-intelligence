import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Query, status, BackgroundTasks
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.config import settings
from app.core.security import require_employee
from app.services.whatsapp_service import process_whatsapp_message

logger = logging.getLogger("app.routers.whatsapp")

router = APIRouter(prefix="/whatsapp", tags=["WhatsApp"])

@router.get("/webhook")
def verify_webhook(
    hub_mode: str = Query(None, alias="hub.mode"),
    hub_verify_token: str = Query(None, alias="hub.verify_token"),
    hub_challenge: str = Query(None, alias="hub.challenge")
):
    """
    Endpoint para la verificación del Webhook de WhatsApp de Meta.
    Se ejecuta una sola vez cuando se configura el webhook en la plataforma de Meta Developers.
    """
    token_verify = settings.WHATSAPP_VERIFY_TOKEN
    
    if hub_mode == "subscribe":
        if hub_verify_token == token_verify:
            logger.info("WhatsApp webhook verificado correctamente.")
            # Retorna el challenge en texto plano como lo espera Meta
            from fastapi.responses import Response
            return Response(content=hub_challenge, media_type="text/plain")
        else:
            logger.warning("Fallo en la verificación del token de WhatsApp.")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Token de verificación inválido."
            )
            
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Modo de verificación inválido."
    )


async def background_process_whatsapp(
    from_phone: str,
    customer_name: str,
    msg_type: str,
    msg_body: Optional[str] = None,
    media_id: Optional[str] = None,
    phone_number_id: Optional[str] = None
):
    """
    Procesa el mensaje de WhatsApp en segundo plano con su propia sesión de base de datos.
    """
    if msg_type == "text" and msg_body:
        from app.services.whatsapp_service import message_debouncer
        import asyncio
        
        tick = await message_debouncer.add_message(from_phone, msg_body)
        
        # Enviar typing_on para mejorar UX y reducir percepción de latencia
        try:
            from app.services.whatsapp_service import send_typing_indicator
            from app.core.config import settings
            
            # Obtener access token global o usar uno vacío por ahora (se validará en el manager si el restaurante tiene propio)
            # Para enviar el typing de inmediato, intentaremos con los tokens globales
            wa_token = settings.WHATSAPP_ACCESS_TOKEN
            wa_phone_id = phone_number_id or settings.WHATSAPP_PHONE_NUMBER_ID
            if wa_token and wa_phone_id:
                await send_typing_indicator(from_phone, wa_token, wa_phone_id)
        except Exception as e:
            logger.warning(f"No se pudo enviar typing_indicator inmediato: {e}")
            
        await asyncio.sleep(1.5)
        
        current_tick = await message_debouncer.get_tick(from_phone)
        if current_tick != tick:
            # Llegó otro mensaje, abortamos esta tarea para que la nueva tarea procese todo
            return
            
        msg_body = await message_debouncer.pop_all_messages(from_phone)

    from app.db.session import SessionLocal
    db = SessionLocal()
    try:
        await process_whatsapp_message(
            db=db,
            from_phone=from_phone,
            customer_name=customer_name,
            msg_type=msg_type,
            msg_body=msg_body,
            media_id=media_id,
            phone_number_id=phone_number_id
        )
    except Exception as e:
        logger.error(f"Error procesando mensaje de WhatsApp en segundo plano: {e}", exc_info=True)
    finally:
        db.close()


@router.post("/webhook")
async def receive_webhook(request: Request, background_tasks: BackgroundTasks):
    """
    Recibe los webhooks en tiempo real de WhatsApp (mensajes de texto, imágenes, audios, etc).
    Responde HTTP 200 de inmediato a Meta y procesa la lógica en segundo plano.
    """
    from app.core.whatsapp_security import verify_meta_signature
    import json
    
    try:
        # Validar la firma HMAC-SHA256
        raw_body = await request.body()
        signature = request.headers.get("X-Hub-Signature-256", "")
        
        if not verify_meta_signature(raw_body, signature):
            logger.warning("Firma de Meta inválida. Se rechaza la solicitud.")
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Firma inválida")
            
        payload = json.loads(raw_body)
        logger.debug(f"WhatsApp webhook recibido: {payload}")
        
        # Validar estructura básica
        if payload.get("object") != "whatsapp_business_account":
            return {"status": "ignored"}
            
        entries = payload.get("entry", [])
        for entry in entries:
            changes = entry.get("changes", [])
            for change in changes:
                value = change.get("value", {})
                
                # Extraer contactos y mensajes
                contacts = value.get("contacts", [])
                messages = value.get("messages", [])
                
                customer_name = "Cliente"
                if contacts:
                    customer_name = contacts[0].get("profile", {}).get("name", "Cliente")
                    
                for msg in messages:
                    from_phone = msg.get("from")
                    msg_type = msg.get("type")
                    
                    # Extraer el phone_number_id
                    phone_number_id = value.get("metadata", {}).get("phone_number_id")
                    
                    msg_body = None
                    media_id = None
                    
                    if msg_type == "text":
                        msg_body = msg.get("text", {}).get("body")
                    elif msg_type == "audio":
                        media_id = msg.get("audio", {}).get("id")
                    elif msg_type == "image":
                        media_id = msg.get("image", {}).get("id")
                        msg_body = msg.get("image", {}).get("caption") # Opcional caption en imagen
                    elif msg_type == "document":
                        media_id = msg.get("document", {}).get("id")
                        msg_body = msg.get("document", {}).get("caption")
                        
                    if from_phone:
                        logger.info(f"Encolando procesamiento de mensaje de WhatsApp de {from_phone} (Tipo: {msg_type})")
                        background_tasks.add_task(
                            background_process_whatsapp,
                            from_phone=from_phone,
                            customer_name=customer_name,
                            msg_type=msg_type,
                            msg_body=msg_body,
                            media_id=media_id,
                            phone_number_id=phone_number_id
                        )
                        
    except Exception as e:
        logger.error(f"Error en receive_webhook de WhatsApp: {e}", exc_info=True)
        # Retornamos 200 siempre para que Meta no reintente indefinitely bloqueando el webhook
        
    return {"status": "ok"}


@router.post("/session/{phone}/reset")
async def reset_whatsapp_session(
    phone: str,
    db: Session = Depends(get_db),
    current_user = Depends(require_employee)
):
    """
    Elimina la sesión de WhatsApp de un cliente para reactivar el bot automático.
    Requiere autenticación de empleado (C2).
    """
    from app.services.whatsapp_service import session_manager
    clean_phone = "".join(filter(str.isdigit, phone))
    await session_manager.delete(clean_phone)
    logger.info(f"Sesión de bot de WhatsApp reseteada manualmente para el número: {clean_phone}")
    return {"status": "ok", "message": "Bot reactivado para este cliente."}


@router.get("/sessions/paused")
async def get_paused_sessions(current_user = Depends(require_employee)):
    """
    Retorna la lista de teléfonos que tienen el bot pausado (step == "HUMAN_ASSISTANCE").
    Requiere autenticación de empleado (C2): expone números de clientes.
    """
    from app.services.whatsapp_service import session_manager
    paused_phones = await session_manager.get_paused_phones()
    return {"paused_phones": paused_phones}
