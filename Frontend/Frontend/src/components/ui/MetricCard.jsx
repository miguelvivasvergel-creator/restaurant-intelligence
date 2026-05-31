import { motion } from "framer-motion";

const MetricCard = ({ label, value, tone = "default", helper = "" }) => {
  const toneStyles = {
    default: { valueColor: "var(--text)", borderColor: "var(--border)", bg: "var(--surface)", glow: "rgba(255,255,255,0.01)" },
    primary: { valueColor: "var(--info)", borderColor: "rgba(59,130,246,0.3)", bg: "rgba(59,130,246,0.06)", glow: "rgba(59,130,246,0.1)" },
    success: { valueColor: "var(--primary)", borderColor: "rgba(34,197,94,0.3)", bg: "rgba(34,197,94,0.06)", glow: "rgba(34,197,94,0.1)" },
    warning: { valueColor: "var(--warning)", borderColor: "rgba(245,158,11,0.3)", bg: "rgba(245,158,11,0.06)", glow: "rgba(245,158,11,0.1)" },
    danger: { valueColor: "var(--danger)", borderColor: "rgba(239,68,68,0.3)", bg: "rgba(239,68,68,0.06)", glow: "rgba(239,68,68,0.1)" },
  };

  const currentTone = toneStyles[tone] || toneStyles.default;

  return (
    <motion.div
      whileHover={{ y: -4, scale: 1.01, boxShadow: `0 12px 30px ${currentTone.glow}` }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      style={{
        ...styles.card,
        background: currentTone.bg,
        borderColor: currentTone.borderColor,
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
    borderRadius: 20,
    padding: "20px 22px",
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: 6,
    cursor: "default",
    transition: "border-color 0.2s ease, background 0.2s ease",
    backdropFilter: "blur(12px)",
  },
  label: {
    color: "var(--text-muted)",
    fontSize: 13,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  value: {
    fontSize: 26,
    fontWeight: 800,
    lineHeight: 1.2,
    letterSpacing: "-0.01em",
  },
  helper: {
    color: "var(--text-muted)",
    fontSize: 11.5,
    lineHeight: 1.4,
    opacity: 0.8,
  },
};

export default MetricCard;

