/**
 * printFactura — Tirilla de venta en formato térmico 80 mm (B/N puro).
 *
 * Diseñada para el documento equivalente POS colombiano: razón social, NIT,
 * leyenda de régimen, consecutivo fiscal, impuesto discriminado (incluido en
 * el precio), propina sugerida VOLUNTARIA y QR de seguimiento del pedido.
 *
 * Sin datos fiscales configurados degrada con elegancia: imprime un
 * comprobante de venta simple con solo el total.
 *
 * El cálculo de impuestos refleja a Backend/app/core/fiscal.py — la autoridad
 * es el backend; aquí solo se replica para mostrar en papel.
 */

const TAX_MODES = {
  inc8: { rate: 0.08, label: "Impoconsumo 8%" },
  iva19: { rate: 0.19, label: "IVA 19%" },
};

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const money = (v) =>
  new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(
    Math.round(Number(v) || 0)
  );

const flavorSummary = (detail) => {
  if (detail.options_summary) return detail.options_summary;
  if (!detail.selected_options) return null;
  try {
    const opts = JSON.parse(detail.selected_options);
    if (!opts.flavors || opts.flavors.length === 0) return null;
    let s =
      opts.flavors.length === 1
        ? `Sabor: ${opts.flavors[0]}`
        : opts.flavors.length === 2
        ? `Mitad y Mitad (${opts.flavors.join(", ")})`
        : `Combinada (${opts.flavors.join(", ")})`;
    if (opts.extras?.length) s += ` + ${opts.extras.join(", ")}`;
    return s;
  } catch {
    return null;
  }
};

const PAYMENT_LABELS = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  nequi: "Nequi",
  daviplata: "DaviPlata",
};

export function printFactura(sale, restaurant = {}) {
  const win = window.open("", "_blank", "width=420,height=680");
  if (!win) return false;

  const total = Number(sale.total) || 0;
  const taxMode = TAX_MODES[(restaurant.tax_mode || "").toLowerCase()] || null;
  const base = taxMode ? Math.round((total / (1 + taxMode.rate)) * 100) / 100 : total;
  const tax = taxMode ? Math.round((total - base) * 100) / 100 : 0;

  const tipPct = Number(restaurant.tip_suggestion_pct ?? 10);
  const tip = tipPct > 0 ? Math.round(total * tipPct) / 100 : 0;

  const payments = sale.payments || [];
  const totalPaid = payments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const change = totalPaid > total ? totalPaid - total : 0;

  const fecha = new Date(
    sale.created_at?.endsWith("Z") ? sale.created_at : (sale.created_at || "") + "Z"
  );
  const hasFiscalData = Boolean(restaurant.nit);
  const docTitle = hasFiscalData ? "DOCUMENTO EQUIVALENTE P.O.S." : "COMPROBANTE DE VENTA";
  const docNumber = sale.fiscal_number || sale.invoice_number || "";

  const trackUrl = `${window.location.origin}/menu/${sale.restaurant_id}?pedido=${encodeURIComponent(sale.invoice_number || "")}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=4&data=${encodeURIComponent(trackUrl)}`;

  const itemsHtml = (sale.details || [])
    .map((d) => {
      const opts = flavorSummary(d);
      return `
      <div class="item">
        <div class="row"><span>${esc(d.quantity)}  ${esc(d.product_name)}</span><span>${money(d.line_total)}</span></div>
        ${Number(d.quantity) > 1 ? `<div class="sub">${esc(d.quantity)} x ${money(d.unit_price)}</div>` : ""}
        ${opts ? `<div class="sub">&gt; ${esc(opts)}</div>` : ""}
      </div>`;
    })
    .join("");

  const paymentsHtml = payments
    .map(
      (p) =>
        `<div class="row"><span>Pago: ${esc(PAYMENT_LABELS[p.payment_method] || p.payment_method)}</span><span>${money(p.amount)}</span></div>`
    )
    .join("");

  win.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)} ${esc(docNumber)}</title>
  <style>
    @page { margin: 3mm; }
    body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; line-height: 1.35; }
    .center { text-align: center; }
    .name { font-size: 14px; font-weight: bold; text-transform: uppercase; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .row span:last-child { white-space: nowrap; }
    .sub { font-size: 11px; padding-left: 14px; }
    .item { margin-bottom: 4px; }
    .doc { font-weight: bold; }
    .num { font-size: 14px; font-weight: bold; }
    .total { font-size: 15px; font-weight: bold; }
    hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
    .tip { font-size: 11px; }
    .footer { font-size: 11px; text-align: center; margin-top: 8px; }
    img.qr { display: block; margin: 6px auto 2px auto; width: 100px; height: 100px; }
  </style>
</head>
<body>
  <div class="center">
    <div class="name">${esc(restaurant.legal_name || restaurant.name || sale.restaurant?.name || "")}</div>
    ${restaurant.nit ? `<div>NIT ${esc(restaurant.nit)}</div>` : ""}
    ${restaurant.tax_regime_label ? `<div>${esc(restaurant.tax_regime_label)}</div>` : ""}
    ${restaurant.address ? `<div>${esc(restaurant.address)}</div>` : ""}
    ${restaurant.phone ? `<div>Tel: ${esc(restaurant.phone)}</div>` : ""}
  </div>
  <hr />
  <div class="center">
    <div class="doc">${esc(docTitle)}</div>
    <div class="num">${esc(docNumber)}</div>
  </div>
  <div class="row">
    <span>${isNaN(fecha) ? "" : fecha.toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</span>
    <span>${sale.table_number ? `Mesa ${esc(sale.table_number)}` : esc(sale.sale_type === "delivery" ? "Domicilio" : sale.sale_type === "pickup" ? "Para recoger" : "")}</span>
  </div>
  ${sale.attendant_name ? `<div>Atiende: ${esc(sale.attendant_name)}</div>` : ""}
  ${sale.customer_name ? `<div>Cliente: ${esc(sale.customer_name)}</div>` : ""}
  <hr />
  <div class="row" style="font-weight:bold"><span>CANT DESCRIPCION</span><span>VALOR</span></div>
  ${itemsHtml}
  <hr />
  ${Number(sale.delivery_fee) > 0 ? `<div class="row"><span>Domicilio</span><span>${money(sale.delivery_fee)}</span></div>` : ""}
  ${taxMode ? `
  <div class="row"><span>Base</span><span>${money(base)}</span></div>
  <div class="row"><span>${esc(taxMode.label)}</span><span>${money(tax)}</span></div>` : ""}
  <div class="row total"><span>TOTAL</span><span>$${money(total)}</span></div>
  ${tip > 0 ? `<div class="row tip"><span>Propina sugerida (${tipPct}%)</span><span>$${money(tip)}</span></div><div class="tip">(voluntaria — no incluida en el total)</div>` : ""}
  <hr />
  ${paymentsHtml || `<div>Pago pendiente</div>`}
  ${change > 0 ? `<div class="row"><span>Cambio</span><span>${money(change)}</span></div>` : ""}
  <hr />
  <div class="footer">
    <img class="qr" src="${qrSrc}" alt="QR seguimiento" />
    Escanea para seguir tu pedido<br />
    Gracias por su compra<br />
    Software: Rivelis
  </div>
  <script>
    Promise.all(Array.from(document.images).map(img =>
      img.complete ? Promise.resolve() : new Promise(res => { img.onload = res; img.onerror = res; })
    )).then(() => { window.print(); window.onafterprint = () => window.close(); });
  </script>
</body>
</html>`);
  win.document.close();
  return true;
}
