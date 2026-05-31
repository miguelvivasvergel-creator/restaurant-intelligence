"""
app/core/webhooks.py

Módulo de webhooks con protección SSRF completa.
Todos los webhooks salientes pasan por validate_webhook_url() antes de ejecutarse.
"""
import logging
from fastapi import BackgroundTasks

from app.core.ssrf_protection import send_secure_webhook

logger = logging.getLogger("app.core.webhooks")


def trigger_new_customer_webhook(
    background_tasks: BackgroundTasks,
    customer_data: dict
) -> None:
    """
    Dispara el webhook de nuevo cliente de forma asíncrona en background.
    La URL es validada contra la whitelist SSRF antes de cualquier request.
    Los datos del cliente se sanitizan para no exponer PII innecesaria.
    """
    import os
    webhook_url = os.getenv("N8N_WEBHOOK_NEW_CUSTOMER", "")
    if not webhook_url:
        return

    # Sanitizar payload: solo campos necesarios, sin datos sensibles
    safe_payload = _sanitize_customer_payload(customer_data)

    background_tasks.add_task(
        send_secure_webhook,
        url=webhook_url,
        payload=safe_payload,
        context="new_customer"
    )


def trigger_cash_close_webhook(
    background_tasks: BackgroundTasks,
    cash_data: dict
) -> None:
    """
    Dispara el webhook de cierre de caja de forma asíncrona en background.
    La URL es validada contra la whitelist SSRF antes de cualquier request.
    """
    import os
    webhook_url = os.getenv("N8N_WEBHOOK_CASH_CLOSE", "")
    if not webhook_url:
        return

    # Sanitizar payload
    safe_payload = _sanitize_cash_payload(cash_data)

    background_tasks.add_task(
        send_secure_webhook,
        url=webhook_url,
        payload=safe_payload,
        context="cash_close"
    )


# ──────────────────────────────────────────────────────────────────────────────
# SANITIZADORES DE PAYLOAD
# Garantizan que no se envíen datos sensibles a endpoints externos
# ──────────────────────────────────────────────────────────────────────────────

def _sanitize_customer_payload(data: dict) -> dict:
    """
    Extrae solo los campos permitidos del payload de cliente.
    NUNCA envía: passwords, tokens, hashes, datos bancarios, IDs internos críticos.
    """
    _ALLOWED_CUSTOMER_FIELDS = {
        "name", "email", "phone", "restaurant_id",
        "visit_count", "created_at", "loyalty_points",
        "event_type", "timestamp"
    }
    return {k: v for k, v in data.items() if k in _ALLOWED_CUSTOMER_FIELDS}


def _sanitize_cash_payload(data: dict) -> dict:
    """
    Extrae solo los campos permitidos del payload de cierre de caja.
    NUNCA envía: IDs de usuarios internos, tokens, hashes.
    """
    _ALLOWED_CASH_FIELDS = {
        "restaurant_id", "total_sales", "total_cash",
        "total_card", "close_time", "open_time",
        "shift_id", "event_type", "timestamp"
    }
    return {k: v for k, v in data.items() if k in _ALLOWED_CASH_FIELDS}


def trigger_delivery_notification_webhook(
    background_tasks: BackgroundTasks,
    sale_data: dict
) -> None:
    """
    Dispara el webhook de notificación al domiciliario cuando la orden está lista.
    """
    import os
    webhook_url = os.getenv("N8N_WEBHOOK_DELIVERY_NOTIFY", "")
    if not webhook_url:
        return

    # Estructurar payload limpio para el domiciliario
    delivery_payload = {
        "event": "order_ready",
        "invoice_number": sale_data.get("invoice_number"),
        "customer_name": sale_data.get("customer_name"),
        "customer_phone": sale_data.get("customer_phone"),
        "delivery_address": sale_data.get("delivery_address"),
        "delivery_fee": sale_data.get("delivery_fee", 0.0),
        "total": sale_data.get("total", 0.0),
        "items": [
            f"{d.get('quantity')}x {d.get('product_name')}"
            for d in sale_data.get("details", [])
        ]
    }

    background_tasks.add_task(
        send_secure_webhook,
        url=webhook_url,
        payload=delivery_payload,
        context="delivery_notification"
    )
