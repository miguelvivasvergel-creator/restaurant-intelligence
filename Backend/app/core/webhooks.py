import urllib.request
import json
import os
import logging
from fastapi import BackgroundTasks
from datetime import datetime

logger = logging.getLogger(__name__)

def json_serial(obj):
    """JSON serializer for objects not serializable by default json code"""
    if isinstance(obj, datetime):
        return obj.isoformat()
    raise TypeError(f"Type {type(obj)} not serializable")

def send_webhook(url: str, payload: dict):
    if not url or url.strip() == "":
        return
    try:
        req = urllib.request.Request(url, method="POST")
        req.add_header('Content-Type', 'application/json; charset=utf-8')
        
        # Serialize the payload handling datetimes automatically
        jsondata = json.dumps(payload, default=json_serial).encode('utf-8')
        req.add_header('Content-Length', len(jsondata))
        
        with urllib.request.urlopen(req, jsondata, timeout=5) as response:
            logger.info(f"n8n Webhook sent successfully to {url}, status: {response.status}")
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8')
        logger.error(f"HTTPError sending n8n webhook to {url}: {e.code} - {error_body}")
    except Exception as e:
        logger.error(f"Error sending n8n webhook to {url}: {e}")

def trigger_new_customer_webhook(background_tasks: BackgroundTasks, customer_data: dict):
    webhook_url = os.getenv("N8N_WEBHOOK_NEW_CUSTOMER")
    if webhook_url:
        background_tasks.add_task(send_webhook, webhook_url, customer_data)

def trigger_cash_close_webhook(background_tasks: BackgroundTasks, cash_data: dict):
    webhook_url = os.getenv("N8N_WEBHOOK_CASH_CLOSE")
    if webhook_url:
        background_tasks.add_task(send_webhook, webhook_url, cash_data)
