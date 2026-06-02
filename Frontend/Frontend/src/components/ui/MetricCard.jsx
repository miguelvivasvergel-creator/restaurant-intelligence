import { motion } from "framer-motion";

const MetricCard = ({ label, value, tone = "default", helper = "" }) => {
  const toneStyles = {
    default: { valueColor: "var(--primary)", glow: "rgba(15,23,42,0.10)" },
    primary: { valueColor: "var(--info)", glow: "rgba(15,23,42,0.10)" },
    success: { valueColor: "var(--success)", glow: "rgba(15,23,42,0.10)" },
    warning: { valueColor: "var(--warning)", glow: "rgba(15,23,42,0.10)" },
    danger: { valueColor: "var(--danger)", glow: "rgba(15,23,42,0.10)" },
  };

  const currentTone = toneStyles[tone] || toneStyles.default;

  return (
    <motion.div
      whileHover={{ y: -2, boxShadow: `var(--shadow-lg)` }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      style={{
        ...styles.card,
        background: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <span style={styles.label}>{label}</span>
      <strong style={{ ...styles.value, color: currentTone.valueColor }}>{value}</strong>
      {helper ? <span style={styles.helper}>{helper}</span> : null}
    </motion.div>
  );
};

const styles = {
  card: {
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: 24,
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: 10,
    cursor: "default",
    transition: "box-shadow 0.18s ease-out, transform 0.18s ease-out",
  },
  label: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  value: {
    fontFamily: "var(--font-display)",
    fontSize: 32,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: "-0.02em",
  },
  helper: {
    color: "var(--text-muted)",
    fontSize: 12,
    lineHeight: 1.4,
    opacity: 0.85,
  },
};

export default MetricCard;

