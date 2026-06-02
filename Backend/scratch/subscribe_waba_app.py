import sys
import os
import json
import urllib.request
import urllib.error
from dotenv import load_dotenv

# Add Backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

load_dotenv()

access_token = os.getenv("WHATSAPP_ACCESS_TOKEN")
waba_id = "940453088612042"

print(f"WABA ID: {waba_id}")

# 1. Check current subscriptions
url_get = f"https://graph.facebook.com/v18.0/{waba_id}/subscribed_apps?access_token={access_token}"

try:
    print("Checking current subscriptions...")
    req = urllib.request.Request(url_get, method="GET")
    with urllib.request.urlopen(req, timeout=10) as response:
        data = json.loads(response.read().decode('utf-8'))
        print("Current subscribed apps:")
        print(json.dumps(data, indent=2))
except urllib.error.HTTPError as e:
    print(f"HTTPError checking subscriptions: {e}")
    try:
        print(e.read().decode('utf-8'))
    except Exception:
        pass
except Exception as e:
    print(f"Exception checking subscriptions: {e}")

# 2. Subscribe the app
url_post = f"https://graph.facebook.com/v18.0/{waba_id}/subscribed_apps"

try:
    print("\nAttempting to subscribe the app to the WABA...")
    # Send empty POST body or access token parameter
    req = urllib.request.Request(f"{url_post}?access_token={access_token}", method="POST")
    req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, b"{}", timeout=10) as response:
        data = json.loads(response.read().decode('utf-8'))
        print("Subscription response:")
        print(json.dumps(data, indent=2))
except urllib.error.HTTPError as e:
    print(f"HTTPError subscribing: {e}")
    try:
        print(e.read().decode('utf-8'))
    except Exception:
        pass
except Exception as e:
    print(f"Exception subscribing: {e}")
