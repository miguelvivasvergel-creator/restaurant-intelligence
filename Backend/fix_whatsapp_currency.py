import os

def fix_whatsapp_currency():
    fpath = r"c:\Users\Fahida\Desktop\Rivelis\Backend\app\services\whatsapp_service.py"
    with open(fpath, 'r', encoding='utf-8') as file:
        content = file.read()

    helper = """
def format_cop(value: float) -> str:
    \"\"\"Formatea un valor numérico como moneda colombiana (ej. 20.000)\"\"\"
    return f"{int(value or 0):,}".replace(",", ".")
"""
    
    if "def format_cop" not in content:
        # Insert before get_active_menu
        content = content.replace("def get_active_menu", helper + "\ndef get_active_menu")

    # Replace occurrences
    replacements = [
        ("f\"- {p['name']}: ${p['price']} COP (ID: {p['id']})\"", "f\"- {p['name']}: ${format_cop(p['price'])} COP (ID: {p['id']})\""),
        ("f\"• Subtotal: ${subtotal:,.0f} COP\\n\"", "f\"• Subtotal: ${format_cop(subtotal)} COP\\n\""),
        ("f\"• Domicilio: ${session['delivery_fee']:,.0f} COP\\n\"", "f\"• Domicilio: ${format_cop(session['delivery_fee'])} COP\\n\""),
        ("f\"• *TOTAL A PAGAR EN EFECTIVO:* *${total:,.0f} COP*\\n\"", "f\"• *TOTAL A PAGAR EN EFECTIVO:* *${format_cop(total)} COP*\\n\""),
        ("f\"• {item['quantity']}x {item['name']}: ${item['price'] * item['quantity']:,.0f} COP\"", "f\"• {item['quantity']}x {item['name']}: ${format_cop(item['price'] * item['quantity'])} COP\""),
        ("f\"💵 *Subtotal:* ${subtotal:,.0f} COP\"", "f\"💵 *Subtotal:* ${format_cop(subtotal)} COP\""),
        ("f\"🛵 *Domicilio:* ${delivery_fee:,.0f} COP\"", "f\"🛵 *Domicilio:* ${format_cop(delivery_fee)} COP\""),
        ("f\"💰 *TOTAL A PAGAR:* *${total:,.0f} COP*\"", "f\"💰 *TOTAL A PAGAR:* *${format_cop(total)} COP\"")
    ]

    for old, new in replacements:
        content = content.replace(old, new)

    with open(fpath, 'w', encoding='utf-8') as file:
        file.write(content)
        
    print("Fixed formatting in whatsapp_service.py")

if __name__ == "__main__":
    fix_whatsapp_currency()
