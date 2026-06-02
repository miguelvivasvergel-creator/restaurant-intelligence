import urllib.request
import json
import os
from dotenv import load_dotenv

load_dotenv()
phone_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID")
access_token = os.getenv("WHATSAPP_ACCESS_TOKEN")

print(f"Phone ID: {phone_id}")
print(f"Token length: {len(access_token) if access_token else 0}")
print(f"Token prefix: {access_token[:15] if access_token else ''}...")

url = f"https://graph.facebook.com/v18.0/{phone_id}?access_token={access_token}"

try:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=10) as response:
        print(f"Response Status: {response.status}")
        data = json.loads(response.read().decode('utf-8'))
        print("Meta API response:")
        print(json.dumps(data, indent=2))
except Exception as e:
    print(f"Error querying Meta API: {e}")
    if hasattr(e, 'read'):
        try:
            error_details = json.loads(e.read().decode('utf-8'))
            print("Error details from Meta:")
            print(json.dumps(error_details, indent=2))
        except Exception:
            pass
