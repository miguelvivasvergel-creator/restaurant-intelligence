import { motion } from "framer-motion";

/**
 * MetricCard — KPI con jerarquía tipográfica premium.
 *
 * La cifra es la protagonista: grande, oscura y con números tabulares.
 * El color semántico (tone) se usa con disciplina: un punto junto a la
 * etiqueta y el delta — nunca tiñendo la cifra completa.
 *
 * Props:
 * - label: etiqueta corta arriba.
 * - value: la cifra (ya formateada).
 * - tone: default | primary | success | warning | danger (acento sutil).
 * - helper: texto pequeño de contexto debajo.
 * - delta: número (% vs periodo anterior). Positivo verde, negativo rojo.
 */
const TONE_COLORS = {
  default: "var(--primary)",
  primary: "var(--info)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

const DeltaArrow = ({ up }) => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
    {up ? <path d="M12 5l8 12H4z" /> : <path d="M12 19L4 7h16z" />}
  </svg>
);

const MetricCard = ({ label, value, tone = "default", helper = "", delta = null }) => {
  const accent = TONE_COLORS[tone] || TONE_COLORS.default;
  const showDelta = typeof delta === "number" && isFinite(delta) && delta !== 0;
  const deltaUp = showDelta && delta > 0;

  return (
    <motion.div
      whileHover={{ y: -2, boxShadow: `var(--shadow-lg)` }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      style={styles.card}
    >
      <span style={styles.label}>
        <span style={{ ...styles.toneDot, background: accent }} />
        {label}
      </span>
      <div style={styles.valueRow}>
        <strong style={styles.value}>{value}</strong>
        {showDelta && (
          <span
            style={{
              ...styles.delta,
              color: deltaUp ? "var(--success)" : "var(--danger)",
              background: deltaUp ? "var(--success-soft)" : "var(--danger-soft)",
            }}
            title="Comparado con el periodo anterior"
          >
            <DeltaArrow up={deltaUp} />
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>
      {helper ? <span style={styles.helper}>{helper}</span> : null}
    </motion.div>
  );
};

const styles = {
  card: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: "20px 24px",
    // Highlight de 1px arriba: efecto de luz sutil sobre la card
    boxShadow: "var(--shadow-sm), inset 0 1px 0 rgba(255,255,255,0.8)",
    display: "grid",
    gap: 8,
    cursor: "default",
    transition: "box-shadow 0.18s ease-out, transform 0.18s ease-out",
  },
  label: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    display: "flex",
    alignItems: "center",
    gap: 7,
  },
  toneDot: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    flexShrink: 0,
  },
  valueRow: {
    display: "flex",
    alignItems: "baseline",
    gap: 10,
    flexWrap: "wrap",
  },
  value: {
    fontFamily: "var(--font-display)",
    fontSize: 32,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: "-0.02em",
    color: "var(--text)",
    fontVariantNumeric: "tabular-nums",
  },
  delta: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 12,
    fontWeight: 800,
    padding: "3px 8px",
    borderRadius: 999,
    fontVariantNumeric: "tabular-nums",
  },
  helper: {
    color: "var(--text-muted)",
    fontSize: 12,
    lineHeight: 1.4,
    opacity: 0.85,
  },
};

export default MetricCard;
