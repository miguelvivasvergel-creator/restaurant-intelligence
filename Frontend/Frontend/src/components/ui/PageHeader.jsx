const PageHeader = ({ title, description, actions = null }) => {
  return (
    <div style={styles.wrapper}>
      <div style={styles.textBlock}>
        <h2 style={styles.title}>{title}</h2>
        {description ? <p style={styles.description}>{description}</p> : null}
      </div>
      {actions ? <div style={styles.actions}>{actions}</div> : null}
    </div>
  );
};

const styles = {
  wrapper: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 24, flexWrap: "wrap" },
  textBlock: { minWidth: 0 },
  title: { margin: 0, fontSize: 30, color: "var(--text)", fontWeight: 800, letterSpacing: "-0.02em" },
  description: { marginTop: 8, marginBottom: 0, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 760 },
  actions: { display: "flex", gap: 10, flexWrap: "wrap" },
};

export default PageHeader;
