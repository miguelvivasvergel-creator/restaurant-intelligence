import { useState } from "react";
import { motion } from "framer-motion";
import SectionCard from "./SectionCard";
import { toast } from "../../store/useToastStore";

/**
 * TableQRSection — Generador de códigos QR por mesa.
 *
 * Cada mesa recibe un QR único que abre el menú público con la mesa
 * pre-asignada (/menu/:id?mesa=N). El cliente pide desde su celular y el
 * pedido cae a cocina con el número de mesa, sin pasar por el mesero.
 *
 * Los QR se generan como imágenes (api.qrserver.com) solo para visualizar e
 * imprimir; el enlace codificado apunta siempre al dominio propio.
 */
const TableQRSection = ({ restaurantId, restaurantName }) => {
  const [tableCount, setTableCount] = useState(6);

  const menuUrl = (mesa) =>
    `${window.location.origin}/menu/${restaurantId}?mesa=${mesa}`;

  const qrImageUrl = (mesa, size = 220) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(menuUrl(mesa))}`;

  const tables = Array.from({ length: Math.max(1, Math.min(50, tableCount)) }, (_, i) => i + 1);

  const handlePrint = () => {
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("El navegador bloqueó la ventana de impresión");
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>QR por mesa — ${restaurantName || "Rivelis"}</title>
  <style>
    body { font-family: sans-serif; margin: 24px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; }
    .card { border: 2px dashed #999; border-radius: 16px; padding: 24px; text-align: center; page-break-inside: avoid; }
    .card h2 { margin: 0 0 4px 0; font-size: 28px; }
    .card p { margin: 0 0 12px 0; color: #555; font-size: 14px; }
    img { width: 220px; height: 220px; }
  </style>
</head>
<body>
  <div class="grid">
    ${tables
      .map(
        (n) => `
    <div class="card">
      <h2>Mesa ${n}</h2>
      <p>Escanea para ver el menú y pedir — ${restaurantName || ""}</p>
      <img src="${qrImageUrl(n, 300)}" alt="QR Mesa ${n}" />
    </div>`
      )
      .join("")}
  </div>
  <script>
    // Esperar a que carguen todas las imágenes de QR antes de imprimir
    Promise.all(Array.from(document.images).map(img =>
      img.complete ? Promise.resolve() : new Promise(res => { img.onload = res; img.onerror = res; })
    )).then(() => window.print());
  </script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <SectionCard
      title="QR por Mesa"
      description="Imprime un QR único por mesa: el cliente escanea, pide desde su celular y la orden llega a cocina con el número de mesa."
    >
      <div style={styles.controls}>
        <label style={styles.label}>
          Número de mesas
          <input
            type="number"
            min={1}
            max={50}
            value={tableCount}
            onChange={(e) => setTableCount(Number(e.target.value) || 1)}
            style={styles.input}
          />
        </label>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          style={styles.printBtn}
          onClick={handlePrint}
        >
          Imprimir todos
        </motion.button>
      </div>

      <div style={styles.grid}>
        {tables.map((n) => (
          <div key={n} style={styles.qrCard}>
            <img
              src={qrImageUrl(n, 140)}
              alt={`QR Mesa ${n}`}
              width={110}
              height={110}
              loading="lazy"
              style={styles.qrImg}
            />
            <strong style={styles.qrLabel}>Mesa {n}</strong>
            <button
              style={styles.copyLink}
              onClick={() => {
                navigator.clipboard.writeText(menuUrl(n));
                toast.success(`Enlace de la mesa ${n} copiado`);
              }}
            >
              Copiar enlace
            </button>
          </div>
        ))}
      </div>
    </SectionCard>
  );
};

const styles = {
  controls: {
    display: "flex",
    alignItems: "flex-end",
    gap: 12,
    marginBottom: 16,
    flexWrap: "wrap",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text-muted)",
  },
  input: {
    width: 110,
    padding: "8px 10px",
    borderRadius: "var(--radius-sm, 8px)",
    border: "1px solid var(--border)",
    background: "var(--surface)",
    color: "var(--text)",
    fontSize: 14,
  },
  printBtn: {
    padding: "10px 16px",
    borderRadius: "var(--radius-sm, 8px)",
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 13,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
    gap: 12,
  },
  qrCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 6,
    padding: 12,
    borderRadius: "var(--radius, 12px)",
    border: "1px solid var(--border)",
    background: "var(--surface)",
  },
  qrImg: {
    borderRadius: 8,
    background: "#fff",
  },
  qrLabel: {
    fontSize: 13,
    color: "var(--text)",
  },
  copyLink: {
    border: "none",
    background: "transparent",
    color: "var(--primary)",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    padding: 0,
  },
};

export default TableQRSection;
