import urllib.request
import json

url = "http://127.0.0.1:4040/api/requests/http"

try:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=5) as response:
        data = json.loads(response.read().decode('utf-8'))
        requests = data.get("requests", [])
        print(f"Total requests captured: {len(requests)}")
        for r in requests:
            resp_status = r.get('response', {}).get('status_code')
            print(f" - Method: {r.get('method')}, URI: {r.get('uri')}, Status: {resp_status}")
except Exception as e:
    print(f"Error querying ngrok API: {e}")
