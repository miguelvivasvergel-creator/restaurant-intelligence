import sys
import os
import asyncio
import re
from sqlalchemy.orm import Session

# Reconfigurar codificación de consola para evitar UnicodeEncodeError en Windows
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')

# Agregar directorio Backend al PATH de Python
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal
import app.services.whatsapp_service as wa_service
from app.core.config import settings

# Importar todos los modelos para registrar las relaciones en SQLAlchemy
from app.models import (
    user_model,
    restaurant_model,
    product_model,
    sale_model,
    customer_model,
    expense_model,
    staff_model,
    refresh_token_model,
    revoked_token_model,
)


# ──────────────────────────────────────────────────────────────────────────────
# MOCKING DE INTEGRACIONES EXTERNAS (Para testear de manera offline)
# ──────────────────────────────────────────────────────────────────────────────

async def mock_send_message(phone: str, text_message: str) -> bool:
    """Mockea el envío de mensajes imprimiéndolo en la consola."""
    print(f"\n[BOT] (enviado a {phone}):")
    print(f"{text_message}\n")
    return True

async def mock_download_media(media_id: str) -> str:
    """Mockea la descarga de imágenes creando un archivo comprobante ficticio."""
    print(f"[MOCK] Descargando y guardando imagen con ID: {media_id}...")
    upload_dir = os.path.join("app", "static", "uploads", "proofs")
    os.makedirs(upload_dir, exist_ok=True)
    
    filename = f"comprobante_mock_{media_id}.jpg"
    filepath = os.path.join(upload_dir, filename)
    
    with open(filepath, "wb") as f:
        f.write(b"MOCK IMAGE CONTENT - PROOF OF TRANSFER")
        
    return f"/static/uploads/proofs/{filename}"

# Inyectar los mocks en el servicio
wa_service.send_whatsapp_message = mock_send_message
wa_service.download_whatsapp_media = mock_download_media


# ──────────────────────────────────────────────────────────────────────────────
# DETECTOR LOCAL DE REGLAS (Fallback si no hay API Key de Gemini)
# ──────────────────────────────────────────────────────────────────────────────

def local_rule_parser(prompt: str) -> dict:
    """
    Simula las respuestas estructuradas de Gemini de forma offline basándose en palabras clave.
    """
    text_lower = prompt.lower().strip()
    
    response = {
        "intent": "other",
        "items": [],
        "address": None,
        "sector": None,
        "zone": "desconocido",
        "payment_method": "unknown",
        "confirmation": None
    }
    
    # 1. Intención de cancelar
    if any(w in text_lower for w in ["cancelar", "borrar", "clear", "cancel"]):
        response["intent"] = "cancel"
        return response

    # 2. Confirmación
    if text_lower in ["si", "sí", "confirmar", "correcto", "de acuerdo", "esa", "habitual", "la misma"]:
        response["intent"] = "confirm"
        response["confirmation"] = True
        return response
    if text_lower in ["no", "incorrecto", "cambiar", "nueva"]:
        response["intent"] = "confirm"
        response["confirmation"] = False
        return response

    # 3. Metodo de pago
    if any(w in text_lower for w in ["efectivo", "recibir", "en mano", "cash"]):
        response["intent"] = "confirm"
        response["payment_method"] = "cash"
        return response
    if any(w in text_lower for w in ["transfer", "nequi", "bancolombia", "transferencia"]):
        response["intent"] = "confirm"
        response["payment_method"] = "transfer"
        return response

    # 4. Dirección / Domicilio
    # Si contiene palabras típicas de direcciones o sectores de Medellín
    medellin_sectors = ["laureles", "poblado", "belen", "belén", "envigado", "sabaneta", "centro", "bello", "robledo", "guayabal", "itagui", "itagüí"]
    has_sector = None
    for sec in medellin_sectors:
        if sec in text_lower:
            has_sector = sec
            break
            
    if "calle" in text_lower or "carrera" in text_lower or "cl " in text_lower or "cra " in text_lower or "diagonal" in text_lower or "transversal" in text_lower or has_sector:
        response["intent"] = "address"
        response["address"] = prompt
        response["sector"] = has_sector or "Laureles"
        
        # Asignar zona según el sector para calcular el costo
        if response["sector"] in ["laureles", "belen", "belén"]:
            response["zone"] = "cerca"
        elif response["sector"] in ["poblado", "envigado", "centro", "sabaneta", "guayabal", "robledo"]:
            response["zone"] = "medio"
        elif response["sector"] in ["bello", "itagui", "itagüí"]:
            response["zone"] = "lejos"
        else:
            response["zone"] = "desconocido"
            
        return response

    # 5. Detección de platos del menú
    # Ejemplos: "Hamburguesa Especial", "Papas Fritas" o ingredientes comunes
    items_detected = []
    
    # Expresión regular para capturar cantidad (opcional) y plato
    # ej. "2 hamburguesas" o "quiero una hamburguesa"
    qty_matches = re.findall(r'(\d+)\s*(x|s|as|es)?\s*(hamburguesa|papa|papas|gaseosa|perro|combo|salchipapa)', text_lower)
    
    if qty_matches:
        for match in qty_matches:
            qty = int(match[0])
            name = match[2]
            if "hamburguesa" in name:
                items_detected.append({"product_name": "Hamburguesa Especial", "quantity": qty})
            elif "papa" in name:
                items_detected.append({"product_name": "Papas Fritas", "quantity": qty})
            elif "gaseosa" in name:
                items_detected.append({"product_name": "Gaseosa", "quantity": qty})
    else:
        # Búsqueda de palabra clave sin cantidad (asume 1)
        if "hamburguesa" in text_lower:
            items_detected.append({"product_name": "Hamburguesa Especial", "quantity": 1})
        if "papa" in text_lower:
            items_detected.append({"product_name": "Papas Fritas", "quantity": 1})
        if "gaseosa" in text_lower:
            items_detected.append({"product_name": "Gaseosa", "quantity": 1})
            
    if items_detected:
        response["intent"] = "order"
        response["items"] = items_detected
        return response

    return response


# ──────────────────────────────────────────────────────────────────────────────
# SIMULADOR CONVERSACIONAL EN CONSOLA
# ──────────────────────────────────────────────────────────────────────────────

async def main():
    print("=" * 60)
    print("      SIMULADOR DE CONVERSACIÓN DE WHATSAPP - RIVELIS AI      ")
    print("=" * 60)
    
    using_fallback = False
    if not settings.GEMINI_API_KEY:
        print("\nℹ️  [INFO] GEMINI_API_KEY no está configurada en tu .env.")
        print("Activando el Analizador Local de Reglas (Simulado offline) para pruebas.\n")
        
        # Reemplazar la llamada a Gemini por el analizador local
        async def mock_query_gemini(prompt: str, system_instruction: str = None) -> dict:
            return local_rule_parser(prompt)
            
        wa_service.query_gemini = mock_query_gemini
        using_fallback = True

    # Usar número de pruebas
    test_phone = "573001234567"
    test_name = "Carlos Gomez"
    
    db = SessionLocal()
    try:
        print(f"Simulando chat con: {test_name} ({test_phone})")
        print("Escribe tus mensajes a continuación para interactuar.")
        print("Comandos especiales:")
        print("  - 'audio' : Simula el envío de una nota de voz.")
        print("  - 'comprobante' : Simula el envío de la foto de la transferencia.")
        print("  - 'cancelar' : Simula cancelar la orden.")
        print("  - 'exit' o 'salir' : Termina la simulación.\n")
        
        # Iniciar la conversación forzando un saludo para mostrar el menú
        await wa_service.process_whatsapp_message(
            db=db,
            from_phone=test_phone,
            customer_name=test_name,
            msg_type="text",
            msg_body="hola"
        )
        
        while True:
            # Obtener estado actual de la sesión
            session = await wa_service.session_manager.get(test_phone)
            step = session.get("step", "COLLECTING_ITEMS") if session else "COLLECTING_ITEMS"
            
            # Formatear el prompt de entrada indicando el estado del bot
            prompt = f"\n👤 [{step}] Carlos >> "
            user_input = input(prompt).strip()
            
            if not user_input:
                continue
                
            if user_input.lower() in ["exit", "salir"]:
                print("\nSimulación finalizada.")
                break
                
            if user_input.lower() == "audio":
                await wa_service.process_whatsapp_message(
                    db=db,
                    from_phone=test_phone,
                    customer_name=test_name,
                    msg_type="audio"
                )
            elif user_input.lower() == "comprobante":
                await wa_service.process_whatsapp_message(
                    db=db,
                    from_phone=test_phone,
                    customer_name=test_name,
                    msg_type="image",
                    media_id="1234567890abcdef"
                )
            else:
                await wa_service.process_whatsapp_message(
                    db=db,
                    from_phone=test_phone,
                    customer_name=test_name,
                    msg_type="text",
                    msg_body=user_input
                )
    finally:
        db.close()

if __name__ == "__main__":
    # Ejecutar loop asíncrono
    asyncio.run(main())
