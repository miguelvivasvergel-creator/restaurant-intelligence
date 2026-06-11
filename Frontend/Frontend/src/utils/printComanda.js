/**
 * printComanda — Impresión de comanda de cocina (formato térmico 80 mm).
 *
 * Genera una ventana de impresión con tipografía grande y alto contraste,
 * pensada para que el cocinero la lea de un vistazo: mesa/cliente, items con
 * sabores del pizza builder y notas especiales. Funciona con cualquier
 * impresora instalada en el sistema (térmica o láser) vía el diálogo nativo.
 */

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const flavorSummary = (item) => {
  if (item.options_summary) return item.options_summary;
  if (!item.selected_options) return null;
  try {
    const opts = JSON.parse(item.selected_options);
    if (!opts.flavors || opts.flavors.length === 0) return null;
    let summary =
      opts.flavors.length === 1
        ? `Sabor: ${opts.flavors[0]}`
        : opts.flavors.length === 2
        ? `Mitad y Mitad (${opts.flavors.join(", ")})`
        : `Combinada (${opts.flavors.join(", ")})`;
    if (opts.extras && opts.extras.length > 0) {
      summary += ` | Extras: ${opts.extras.join(", ")}`;
    }
    return summary;
  } catch {
    return null;
  }
};

export function printComanda(order, restaurantName = "") {
  const win = window.open("", "_blank", "width=420,height=640");
  if (!win) return false;

  const shortInvoice = (order.invoice_number || "").split("-").pop();
  const who = order.table_number
    ? `MESA ${order.table_number}`
    : order.customer_name || "CLIENTE GENERAL";
  const tipo =
    order.sale_type === "onsite"
      ? "SALÓN"
      : order.sale_type === "delivery"
      ? "DOMICILIO"
      : "PARA RECOGER";
  const fecha = new Date(
    order.created_at?.endsWith("Z") ? order.created_at : (order.created_at || "") + "Z"
  );

  const itemsHtml = (order.details || [])
    .map((item) => {
      const summary = flavorSummary(item);
      return `
      <div class="item">
        <div class="item-line"><span class="qty">${esc(item.quantity)}x</span> ${esc(item.product_name)}</div>
        ${summary ? `<div class="item-opts">&rsaquo; ${esc(summary)}</div>` : ""}
      </div>`;
    })
    .join("");

  win.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Comanda #${esc(shortInvoice)}</title>
  <style>
    @page { margin: 4mm; }
    body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; color: #000; }
    .center { text-align: center; }
    .rest { font-size: 13px; font-weight: bold; text-transform: uppercase; }
    .title { font-size: 20px; font-weight: bold; margin: 4px 0; }
    .who { font-size: 22px; font-weight: bold; border: 2px solid #000; padding: 6px; margin: 8px 0; text-align: center; }
    .meta { font-size: 12px; display: flex; justify-content: space-between; }
    hr { border: none; border-top: 2px dashed #000; margin: 8px 0; }
    .item { margin-bottom: 8px; }
    .item-line { font-size: 17px; font-weight: bold; }
    .qty { display: inline-block; min-width: 34px; }
    .item-opts { font-size: 13px; font-weight: bold; margin-left: 34px; }
    .notes { border: 2px solid #000; padding: 6px; font-size: 14px; font-weight: bold; margin-top: 8px; }
    .footer { font-size: 11px; margin-top: 10px; text-align: center; }
  </style>
</head>
<body>
  <div class="center">
    ${restaurantName ? `<div class="rest">${esc(restaurantName)}</div>` : ""}
    <div class="title">COMANDA #${esc(shortInvoice)}</div>
  </div>
  <div class="meta"><span>${esc(tipo)}</span><span>${isNaN(fecha) ? "" : fecha.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}</span></div>
  <div class="who">${esc(who)}</div>
  ${order.attendant_name ? `<div class="meta"><span>Atiende: ${esc(order.attendant_name)}</span></div>` : ""}
  <hr />
  ${itemsHtml}
  ${order.notes ? `<div class="notes">NOTAS: ${esc(order.notes)}</div>` : ""}
  <hr />
  <div class="footer">Rivelis &middot; ${new Date().toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</div>
  <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}
