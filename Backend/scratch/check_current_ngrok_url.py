import urllib.request
import json

url = "http://127.0.0.1:4040/api/tunnels"

try:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=5) as response:
        data = json.loads(response.read().decode('utf-8'))
        tunnels = data.get("tunnels", [])
        for t in tunnels:
            if t.get("proto") == "https":
                print(f"Current ngrok HTTPS URL: {t.get('public_url')}")
except Exception as e:
    print(f"Error querying ngrok API: {e}")
