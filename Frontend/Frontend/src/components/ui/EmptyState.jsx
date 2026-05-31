import { motion } from "framer-motion";

const EmptyState = ({ title = "Sin datos", description = "No hay información disponible para mostrar en este momento.", compact = false }) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      style={{ ...styles.box, padding: compact ? "20px 16px" : "40px 24px" }}
    >
      <div style={styles.iconContainer}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={styles.svg}>
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      </div>
      <h4 style={styles.title}>{title}</h4>
      <p style={styles.description}>{description}</p>
    </motion.div>
  );
};

const styles = {
  box: {
    background: "rgba(30, 41, 59, 0.4)",
    border: "1px dashed var(--border-strong)",
    borderRadius: 20,
    color: "var(--text-muted)",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backdropFilter: "blur(8px)",
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: "50%",
    background: "rgba(255, 255, 255, 0.03)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    border: "1px solid var(--border)",
  },
  svg: {
    color: "var(--text-muted)",
    opacity: 0.6,
  },
  title: {
    marginTop: 0,
    marginBottom: 6,
    color: "var(--text)",
    fontSize: 16,
    fontWeight: 700,
  },
  description: {
    margin: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    fontSize: 13,
    maxWidth: 320,
  },
};

export default EmptyState;

