const EmptyState = ({ title = "Sin datos", description = "No hay información disponible para mostrar en este momento.", compact = false }) => {
  return (
    <div style={{ ...styles.box, padding: compact ? "18px 16px" : "28px 20px" }}>
      <h4 style={styles.title}>{title}</h4>
      <p style={styles.description}>{description}</p>
    </div>
  );
};
const styles = {
  box: { background: "var(--surface)", border: "1px dashed var(--border-strong)", borderRadius: 18, color: "var(--text-muted)", textAlign: "center" },
  title: { marginTop: 0, marginBottom: 8, color: "var(--text)", fontSize: 18, fontWeight: 700 },
  description: { margin: 0, color: "var(--text-muted)", lineHeight: 1.6 },
};
export default EmptyState;
