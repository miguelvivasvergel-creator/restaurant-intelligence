import { motion } from "framer-motion";

const Card = ({ title, value, subtitle }) => {
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      style={styles.card}
    >
      <p style={styles.title}>{title}</p>
      <h3 style={styles.value}>{value}</h3>
      {subtitle && <p style={styles.subtitle}>{subtitle}</p>}
    </motion.div>
  );
};

const styles = {
  card: {
    background: "var(--surface)",
    borderRadius: 20,
    padding: 22,
    boxShadow: "var(--shadow-md)",
    border: "1px solid var(--border)",
    display: "grid",
    gap: 4,
    cursor: "default",
    backdropFilter: "blur(12px)",
  },
  title: {
    margin: 0,
    color: "var(--text-muted)",
    fontSize: 13,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  value: {
    margin: "6px 0",
    fontSize: 26,
    color: "var(--text)",
    fontWeight: 800,
    lineHeight: 1.2,
    letterSpacing: "-0.01em",
  },
  subtitle: {
    margin: 0,
    color: "var(--text-muted)",
    fontSize: 12,
    opacity: 0.8,
  },
};

export default Card;