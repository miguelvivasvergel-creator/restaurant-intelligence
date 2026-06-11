import React from "react";
import { IconPizza } from "./ui/Icons";
import { printFactura } from "../utils/printFactura";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};

const ReceiptTicket = ({ sale, onClose }) => {
  if (!sale) return null;

  const payments = sale.payments || [];
  const totalPaid = payments.reduce(
    (acc, payment) => acc + Number(payment.amount || 0),
    0
  );
  const balance = Number(sale.total || 0) - totalPaid;

  const paymentStatus =
    totalPaid === 0 ? "Pendiente" : balance > 0 ? "Parcial" : "Pagado";

  // Imprime la tirilla térmica (80mm, B/N) con los datos de facturación del
  // restaurante. El modal en pantalla se mantiene; esto solo cambia el papel.
  const handlePrint = async () => {
    let restaurant = sale.restaurant || {};
    try {
      const full = await restaurantService.getFirst();
      if (full) restaurant = full;
    } catch {
      /* sin permiso o sin datos: se imprime con lo que haya en la venta */
    }
    if (!printFactura(sale, restaurant)) {
      toast.error("El navegador bloqueó la ventana de impresión");
    }
  };

  return (
    <div style={styles.overlay}>
      <style>
        {`
          @media print {
            body { background: white !important; }
            nav, header, footer, aside, button, .no-print { display: none !important; }
            body * { visibility: hidden; }
            .print-area, .print-area * { visibility: visible; }
            .print-area {
              position: absolute;
              left: 0;
              top: 0;
              width: 80mm !important;
              margin: 0 !important;
              padding: 5mm !important;
              border: none !important;
              box-shadow: none !important;
              background: white !important;
              color: black !important;
            }
            @page {
              size: auto;
              margin: 0mm;
            }
          }
        `}
      </style>
      <div style={styles.modal} className="print-area">
        <div style={styles.ticket}>
          <div style={styles.headerBlock}>
            {sale.restaurant?.logo_url && (
              <div style={styles.logoContainer}>
                <img src={sale.restaurant.logo_url} alt="Logo" style={styles.logoImg} />
              </div>
            )}
            <h2 style={styles.businessName}>{sale.restaurant?.name || "Rivelys"}</h2>
            <p style={styles.smallText}>{sale.restaurant?.address || "Sistema de Punto de Venta"}</p>
            <p style={styles.smallText}>Comprobante de Orden / Venta</p>
          </div>

          <div style={styles.separator} />

          <div style={styles.infoGrid}>
            <div style={styles.infoRow}>
              <span style={styles.label}>Recibo</span>
              <strong style={styles.value}>{sale.fiscal_number || sale.invoice_number}</strong>
            </div>

            {sale.fiscal_number && (
              <div style={styles.infoRow}>
                <span style={styles.label}>Pedido</span>
                <strong style={styles.value}>{sale.invoice_number}</strong>
              </div>
            )}

            <div style={styles.infoRow}>
              <span style={styles.label}>Fecha</span>
              <strong style={styles.value}>
                {new Date(sale.created_at.endsWith('Z') ? sale.created_at : sale.created_at + 'Z').toLocaleString('es-CO', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true
                })}
              </strong>
            </div>

            <div style={styles.infoRow}>
              <span style={styles.label}>Tipo</span>
              <strong style={styles.value}>{sale.sale_type || "—"}</strong>
            </div>

            <div style={styles.infoRow}>
              <span style={styles.label}>Estado</span>
              <strong style={styles.value}>{sale.status || "—"}</strong>
            </div>

            {sale.table_number && (
              <div style={styles.infoRow}>
                <span style={styles.label}>Mesa</span>
                <strong style={styles.value}>{sale.table_number}</strong>
              </div>
            )}

            {sale.attendant_name && (
              <div style={styles.infoRow}>
                <span style={styles.label}>Atiende</span>
                <strong style={styles.value}>{sale.attendant_name}</strong>
              </div>
            )}
          </div>

          <div style={styles.separator} />

          <div style={styles.clientBlock}>
            <h3 style={styles.blockTitle}>Cliente</h3>

            <div style={styles.infoRow}>
              <span style={styles.label}>Nombre</span>
              <strong style={styles.value}>
                {sale.customer_name || "Consumidor final"}
              </strong>
            </div>

            {sale.customer_phone && (
              <div style={styles.infoRow}>
                <span style={styles.label}>Teléfono</span>
                <strong style={styles.value}>{sale.customer_phone}</strong>
              </div>
            )}

            {sale.delivery_address && (
              <div style={styles.addressBox}>
                <span style={styles.label}>Dirección</span>
                <p style={styles.addressText}>{sale.delivery_address}</p>
              </div>
            )}

            {sale.notes && (
              <div style={styles.addressBox}>
                <span style={styles.label}>Notas</span>
                <p style={styles.addressText}>{sale.notes}</p>
              </div>
            )}
          </div>

          <div style={styles.separator} />

          <div>
            <h3 style={styles.blockTitle}>Detalle de productos</h3>

            <div style={styles.tableHeader}>
              <span>Producto</span>
              <span>Total</span>
            </div>

            {(sale.details || []).map((detail) => {
              let summary = detail.options_summary;
              if (!summary && detail.selected_options) {
                try {
                  const parsed = JSON.parse(detail.selected_options);
                  if (parsed.flavors && parsed.flavors.length > 0) {
                    if (parsed.flavors.length === 1) summary = `Sabor: ${parsed.flavors[0]}`;
                    else if (parsed.flavors.length === 2) summary = `Mitad y Mitad (${parsed.flavors.join(", ")})`;
                    else summary = `Combinada (${parsed.flavors.join(", ")})`;
                    
                    if (parsed.extras && parsed.extras.length > 0) {
                      summary += ` | Extras: ${parsed.extras.join(", ")}`;
                    }
                  }
                } catch(e) {}
              }
              return (
              <div key={detail.id} style={styles.itemBlock}>
                <div style={styles.itemLeft}>
                  <p style={styles.itemName}>{detail.product_name}</p>
                  <p style={styles.itemMeta}>
                    {detail.quantity} x {formatCurrency(detail.unit_price)}
                  </p>
                  {summary && (
                    <div style={{ margin: "4px 0 0 0", fontSize: 12, color: "#111827", fontWeight: 600, display: "flex", alignItems: "center" }}>
                      <IconPizza size={14} color="#111827" style={{ marginRight: 4 }} />
                      {summary}
                    </div>
                  )}
                </div>

                <strong style={styles.itemTotal}>
                  {formatCurrency(detail.line_total)}
                </strong>
              </div>
              );
            })}
          </div>

          <div style={styles.separator} />

          <div style={styles.totalsBlock}>
            <div style={styles.totalRow}>
              <span>Subtotal</span>
              <strong>{formatCurrency(sale.subtotal)}</strong>
            </div>

            <div style={styles.totalRow}>
              <span>Total</span>
              <strong>{formatCurrency(sale.total)}</strong>
            </div>

            <div style={styles.totalRow}>
              <span>Total pagado</span>
              <strong>{formatCurrency(totalPaid)}</strong>
            </div>

            <div style={styles.totalRow}>
              <span>Saldo pendiente</span>
              <strong
                style={{
                  color: balance > 0 ? "#b45309" : "#0B7D72",
                }}
              >
                {formatCurrency(balance)}
              </strong>
            </div>

            <div style={styles.paymentStatusRow}>
              <span style={styles.label}>Estado de pago</span>
              <strong style={styles.paymentStatus}>{paymentStatus}</strong>
            </div>
          </div>

          <div style={styles.separator} />

          <div>
            <h3 style={styles.blockTitle}>Métodos de pago</h3>

            {payments.length === 0 ? (
              <div style={styles.noPaymentsBox}>
                Aún no se han registrado pagos para esta orden.
              </div>
            ) : (
              <div style={styles.paymentList}>
                {payments.map((payment, index) => (
                  <div key={`${payment.payment_method}-${index}`} style={styles.paymentRow}>
                    <span style={styles.paymentMethod}>{payment.payment_method}</span>
                    <strong>{formatCurrency(payment.amount)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={styles.separator} />

          <div style={styles.footerBlock}>
            <p style={styles.footerText}>Gracias por su compra</p>
            <p style={styles.footerText}>Conserve este comprobante</p>
            <p style={styles.footerTextMuted}>
              Generado por Rivelys
            </p>
          </div>
        </div>

        <div style={styles.actions} className="no-print">
          <button onClick={handlePrint} style={styles.primaryButton}>
            Imprimir
          </button>
          <button onClick={onClose} style={styles.secondaryButton}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.7)",
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    zIndex: 9999,
    padding: "40px 20px",
    overflowY: "auto",
  },
  modal: {
    width: "100%",
    maxWidth: 420,
    background: "#ffffff",
    borderRadius: 22,
    padding: 24,
    boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
    margin: "auto",
  },
  ticket: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 18,
    padding: 20,
    fontFamily: "Inter, Arial, sans-serif",
  },
  headerBlock: {
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
  },
  logoContainer: {
    width: "60px",
    height: "60px",
    borderRadius: "12px",
    overflow: "hidden",
    background: "#fff",
    border: "1px solid #e5e7eb",
    marginBottom: "4px",
  },
  logoImg: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
  },
  businessName: {
    margin: 0,
    fontSize: 24,
    color: "#0f172a",
    fontWeight: 800,
    letterSpacing: "0.2px",
  },
  smallText: {
    margin: "4px 0 0 0",
    fontSize: 13,
    color: "#64748b",
  },
  separator: {
    height: 1,
    background: "#e5e7eb",
    margin: "18px 0",
  },
  blockTitle: {
    marginTop: 0,
    marginBottom: 12,
    color: "#111827",
    fontSize: 16,
  },
  infoGrid: {
    display: "grid",
    gap: 10,
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 14,
    alignItems: "center",
  },
  label: {
    color: "#64748b",
    fontSize: 14,
  },
  value: {
    color: "#111827",
    fontSize: 14,
    textAlign: "right",
  },
  clientBlock: {
    display: "grid",
    gap: 10,
  },
  addressBox: {
    display: "grid",
    gap: 6,
  },
  addressText: {
    margin: 0,
    color: "#111827",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 10,
    lineHeight: 1.5,
  },
  tableHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    fontSize: 13,
    color: "#64748b",
    fontWeight: 700,
    marginBottom: 10,
  },
  itemBlock: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "flex-start",
    padding: "10px 0",
    borderBottom: "1px solid #f1f5f9",
  },
  itemLeft: {
    minWidth: 0,
    flex: 1,
  },
  itemName: {
    margin: 0,
    color: "#111827",
    fontWeight: 600,
  },
  itemMeta: {
    margin: "4px 0 0 0",
    color: "#64748b",
    fontSize: 13,
  },
  itemTotal: {
    color: "#111827",
    whiteSpace: "nowrap",
  },
  totalsBlock: {
    display: "grid",
    gap: 10,
  },
  totalRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "center",
    color: "#111827",
  },
  paymentStatusRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "center",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "10px 12px",
    marginTop: 4,
  },
  paymentStatus: {
    color: "#0f172a",
  },
  noPaymentsBox: {
    background: "#f8fafc",
    border: "1px dashed #cbd5e1",
    borderRadius: 12,
    padding: 12,
    color: "#64748b",
    textAlign: "center",
  },
  paymentList: {
    display: "grid",
    gap: 10,
  },
  paymentRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "center",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "10px 12px",
  },
  paymentMethod: {
    textTransform: "capitalize",
    color: "#111827",
  },
  footerBlock: {
    textAlign: "center",
    display: "grid",
    gap: 4,
  },
  footerText: {
    margin: 0,
    color: "#111827",
    fontWeight: 600,
  },
  footerTextMuted: {
    margin: 0,
    color: "#64748b",
    fontSize: 13,
  },
  actions: {
    marginTop: 18,
    display: "flex",
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    padding: 12,
    background: "#2563eb",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  secondaryButton: {
    flex: 1,
    padding: 12,
    background: "#f8fafc",
    color: "#111827",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    fontWeight: 600,
    cursor: "pointer",
  },
};

export default ReceiptTicket;