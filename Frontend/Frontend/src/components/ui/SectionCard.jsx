import { motion } from "framer-motion";

const SectionCard = ({ title, description, children, actions = null, padding = 24 }) => {
  return (
    <motion.section
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      style={{ ...styles.card, padding }}
    >
      {(title || description || actions) && (
        <div style={styles.header}>
          <div style={styles.headerText}>
            {title ? <h3 style={styles.title}>{title}</h3> : null}
            {description ? <p style={styles.description}>{description}</p> : null}
          </div>
          {actions ? <div style={styles.actions}>{actions}</div> : null}
        </div>
      )}
      <div style={styles.content}>{children}</div>
    </motion.section>
  );
};

const styles = {
  card: {
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-md)",
    backdropFilter: "blur(16px) saturate(120%)",
    width: "100%",
    boxSizing: "border-box",
    transition: "border-color 0.2s ease, box-shadow 0.2s ease",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    marginBottom: 20,
    flexWrap: "wrap",
  },
  headerText: { minWidth: 0, flex: 1 },
  title: {
    marginTop: 0,
    marginBottom: 6,
    color: "var(--text)",
    fontSize: 20,
    fontWeight: 800,
    letterSpacing: "-0.01em",
  },
  description: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    fontSize: 13,
  },
  actions: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
    alignItems: "center",
  },
  content: {
    width: "100%",
  },
};

export default SectionCard;