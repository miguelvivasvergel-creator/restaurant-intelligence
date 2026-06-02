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

# 1. Query phone number details including its whatsapp_business_account
url = f"https://graph.facebook.com/v18.0/{phone_id}?fields=name,display_phone_number,whatsapp_business_account&access_token={access_token}"

waba_id = None
# Query debug_token to get WABA ID or other assets
url = f"https://graph.facebook.com/debug_token?input_token={access_token}&access_token={access_token}"

try:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=10) as response:
        data = json.loads(response.read().decode('utf-8'))
        print("Meta Debug Token Details:")
        print(json.dumps(data, indent=2))
        
        # Look for WABA ID in granular_scopes or other fields
        data_inner = data.get("data", {})
        granular_scopes = data_inner.get("granular_scopes", [])
        for gs in granular_scopes:
            if gs.get("scope") == "whatsapp_business_management":
                target_ids = gs.get("target_ids", [])
                if target_ids:
                    print(f"\nFound WABA ID(s) from scopes: {target_ids}")
                    waba_id = target_ids[0]
except urllib.error.HTTPError as e:
    print(f"Error querying debug token: {e}")
    try:
        print("Cuerpo del error:")
        print(e.read().decode('utf-8'))
    except Exception:
        pass
except Exception as e:
    print(f"Error querying debug token: {e}")

if not waba_id:
    # Try getting WABA ID using another method
    # Let's try querying: graph.facebook.com/v18.0/me/accounts to see if we can get the WABA or page
    print("\nTrying to query /me/accounts...")
    try:
        url_me = f"https://graph.facebook.com/v18.0/me?fields=id,name&access_token={access_token}"
        req = urllib.request.Request(url_me, method="GET")
        with urllib.request.urlopen(req, timeout=10) as response:
            print("Me details:")
            print(json.dumps(json.loads(response.read().decode('utf-8')), indent=2))
    except Exception as e:
         print(f"Error querying /me: {e}")
    sys.exit(1)
