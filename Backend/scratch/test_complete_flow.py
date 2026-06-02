import sys
import os
import asyncio
from dotenv import load_dotenv

# Add Backend directory to path
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

# Reconfigure stdout for Windows console
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from app.db.session import SessionLocal
import app.services.whatsapp_service as wa_service

# Mock WhatsApp message sending to print to console
async def mock_send_message(phone: str, text_message: str) -> bool:
    print(f"\n[BOT RESPONSE to {phone}]:")
    print(text_message)
    print("-" * 40)
    return True

wa_service.send_whatsapp_message = mock_send_message

async def run_flow():
    load_dotenv()
    db = SessionLocal()
    phone = "573001234567"
    name = "Carlos Gomez"
    
    try:
        # Step 1: Greet the bot to get the menu
        print("\n=== STEP 1: GREETING ===")
        await wa_service.process_whatsapp_message(
            db=db, from_phone=phone, customer_name=name, msg_type="text", msg_body="hola"
        )
        
        # Step 2: Order "hamburguesa sencilla"
        print("\n=== STEP 2: ORDERING HAMBURGER ===")
        await wa_service.process_whatsapp_message(
            db=db, from_phone=phone, customer_name=name, msg_type="text", msg_body="quiero una hamburguesa sencilla"
        )
        
        # Step 3: Proceed to shipping details
        print("\n=== STEP 3: PROCEEDING TO SHIPPING ===")
        await wa_service.process_whatsapp_message(
            db=db, from_phone=phone, customer_name=name, msg_type="text", msg_body="listo"
        )
        
        # Step 4: Provide address
        print("\n=== STEP 4: PROVIDING ADDRESS ===")
        await wa_service.process_whatsapp_message(
            db=db, from_phone=phone, customer_name=name, msg_type="text", msg_body="Calle 10 # 5-6 Laureles"
        )
        
        # Step 5: Choose payment method "efectivo"
        print("\n=== STEP 5: SELECTING CASH PAYMENT (FINAL STEP) ===")
        await wa_service.process_whatsapp_message(
            db=db, from_phone=phone, customer_name=name, msg_type="text", msg_body="efectivo al recibir"
        )
        
    except Exception as e:
        print(f"\nCRITICAL FLOW ERROR: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    asyncio.run(run_flow())
