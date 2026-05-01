import React from "react";

const InvoiceModal = ({ sale, onClose }) => {
  if (!sale) return null;

  const printTicket = () => {
    window.print();
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <div style={styles.ticket} id="ticket">
          <h2 style={styles.title}>Restaurant IA</h2>

          <p><strong>Factura:</strong> {sale.invoice_number}</p>
          <p><strong>Fecha:</strong> {new Date(sale.created_at).toLocaleString()}</p>

          <hr />

          <p><strong>Cliente:</strong> {sale.customer_name || "Consumidor final"}</p>

          <hr />

          {sale.details.map((d) => (
            <div key={d.id} style={styles.row}>
              <span>{d.product_name}</span>
              <span>{d.quantity} x ${d.unit_price}</span>
            </div>
          ))}

          <hr />

          <h3>Total: ${sale.total}</h3>

          <p>Pago: {sale.payment_method}</p>
        </div>

        <div style={styles.buttons}>
          <button onClick={printTicket} style={styles.primary}>Imprimir</button>
          <button onClick={onClose} style={styles.secondary}>Cerrar</button>
        </div>
      </div>
    </div>
  );
};

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.4)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 999,
  },
  modal: {
    background: "#fff",
    padding: 20,
    borderRadius: 16,
    width: 350,
  },
  ticket: {
    fontFamily: "monospace",
  },
  title: {
    textAlign: "center",
  },
  row: {
    display: "flex",
    justifyContent: "space-between",
  },
  buttons: {
    marginTop: 16,
    display: "flex",
    gap: 10,
  },
  primary: {
    flex: 1,
    padding: 10,
    background: "#2563eb",
    color: "#fff",
    border: "none",
    borderRadius: 10,
  },
  secondary: {
    flex: 1,
    padding: 10,
    background: "#e5e7eb",
    border: "none",
    borderRadius: 10,
  },
};

export default InvoiceModal;