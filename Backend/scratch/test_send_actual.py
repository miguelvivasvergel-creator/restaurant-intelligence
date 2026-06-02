import sys
import os
import json
import urllib.request
import urllib.error
from dotenv import load_dotenv

# Add Backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

load_dotenv()

phone_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID")
access_token = os.getenv("WHATSAPP_ACCESS_TOKEN")

print(f"Phone ID: {phone_id}")
print(f"Token length: {len(access_token) if access_token else 0}")

url = f"https://graph.facebook.com/v18.0/{phone_id}/messages"
# We can use the test number from the logs: 573001234567 or the verified recipient number.
# Let's test with '573001234567' or another number if known.
to_phone = "573223611906" 

payload = {
    "messaging_product": "whatsapp",
    "recipient_type": "individual",
    "to": to_phone,
    "type": "text",
    "text": {
        "preview_url": False,
        "body": "Hola, esto es una prueba de Rivelis bot."
    }
}

try:
    req = urllib.request.Request(url, method="POST")
    req.add_header("Authorization", f"Bearer {access_token}")
    req.add_header("Content-Type", "application/json")
    data = json.dumps(payload).encode("utf-8")
    
    print("Enviando petición a Meta...")
    with urllib.request.urlopen(req, data, timeout=10.0) as response:
        print(f"Response Status: {response.status}")
        resp_data = json.loads(response.read().decode("utf-8"))
        print("Respuesta exitosa de Meta:")
        print(json.dumps(resp_data, indent=2))
except urllib.error.HTTPError as e:
    print(f"HTTPError: {e.code} - {e.reason}")
    try:
        err_body = e.read().decode("utf-8")
        print("Cuerpo del error:")
        print(json.dumps(json.loads(err_body), indent=2))
    except Exception as e_inner:
        print(f"No se pudo decodificar el cuerpo del error: {e_inner}")
except Exception as e:
    print(f"Excepción general: {e}")
