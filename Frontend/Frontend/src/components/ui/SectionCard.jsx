const SectionCard = ({ title, description, children, actions = null, padding = 22 }) => {
  return (
    <section style={{ ...styles.card, padding }}>
      {(title || description || actions) && (
        <div style={styles.header}>
          <div style={styles.headerText}>
            {title ? <h3 style={styles.title}>{title}</h3> : null}
            {description ? <p style={styles.description}>{description}</p> : null}
          </div>
          {actions ? <div style={styles.actions}>{actions}</div> : null}
        </div>
      )}
      <div>{children}</div>
    </section>
  );
};
const styles = {
  card: { background: "var(--surface)", borderRadius: 22, border: "1px solid var(--border)", boxShadow: "var(--shadow-sm)" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 18, flexWrap: "wrap" },
  headerText: { minWidth: 0 },
  title: { marginTop: 0, marginBottom: 8, color: "var(--text)", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" },
  description: { marginTop: 0, marginBottom: 0, color: "var(--text-muted)", lineHeight: 1.6 },
  actions: { display: "flex", gap: 10, flexWrap: "wrap" },
};
export default SectionCard;