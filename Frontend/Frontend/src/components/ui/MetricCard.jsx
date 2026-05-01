const MetricCard = ({ label, value, tone = "default", helper = "" }) => {
  const toneStyles = {
    default: { valueColor: "var(--text)", borderColor: "var(--border)", bg: "var(--surface)" },
    primary: { valueColor: "var(--info)", borderColor: "var(--border-strong)", bg: "var(--surface-soft)" },
    success: { valueColor: "var(--success)", borderColor: "var(--success-soft)", bg: "var(--surface-soft)" },
    warning: { valueColor: "var(--warning)", borderColor: "var(--warning-soft)", bg: "var(--surface-soft)" },
    danger: { valueColor: "var(--danger)", borderColor: "var(--danger-soft)", bg: "var(--surface-soft)" },
  };
  const currentTone = toneStyles[tone] || toneStyles.default;
  return (
    <div style={{ ...styles.card, background: currentTone.bg, borderColor: currentTone.borderColor }}>
      <span style={styles.label}>{label}</span>
      <strong style={{ ...styles.value, color: currentTone.valueColor }}>{value}</strong>
      {helper ? <span style={styles.helper}>{helper}</span> : null}
    </div>
  );
};
const styles = {
  card: { border: "1px solid var(--border)", borderRadius: 18, padding: 18, boxShadow: "var(--shadow-sm)", display: "grid", gap: 8 },
  label: { color: "var(--text-muted)", fontSize: 14 },
  value: { fontSize: 24, fontWeight: 800, lineHeight: 1.15 },
  helper: { color: "var(--text-muted)", fontSize: 12, lineHeight: 1.5 },
};
export default MetricCard;
