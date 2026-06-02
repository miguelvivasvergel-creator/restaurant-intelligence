---
name: whatsapp-ai-ordering
description: "Integration patterns for WhatsApp Cloud API, LLM-based order parsing, menu matching, and conversational state machines."
---

# WhatsApp AI Ordering - Conversational Commerce

Guidelines for designing AI-driven order takers over WhatsApp connected to the restaurant backend.

## WhatsApp Cloud API Integration
- **Interactive Elements**: Use WhatsApp list messages and buttons for checkout and address validation to reduce conversational friction.
- **Media Processing**: Handle voice notes by routing them to speech-to-text engines (e.g. Whisper API) before feeding the transcript to the AI agent.

## LLM Order Parsing (Messy Text to JSON)
- **Zero-Shot Extraction**: Instruct the LLM using a precise system prompt to extract items, quantities, and modifiers (e.g. "no onions") into a structured JSON array.
- **Fuzzy Matching**: Never query the database directly with raw customer strings. Use semantic or fuzzy text search to match extracted text to active database product IDs.

## Conversational State Machine
- Maintain a session state block in Redis:
  1. `COLLECTING_ITEMS`: Parsing customer messages and adding to a virtual cart.
  2. `CONFIRMING_CART`: Presenting summary and total price, asking for confirmation.
  3. `SHIPPING_DETAILS`: Requesting delivery address or pickup time.
  4. `CHECKOUT`: Generating a payment link or confirming cash on delivery, then inserting the order into the main database.
