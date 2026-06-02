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
    borderRadius: 12,
    padding: 24,
    boxShadow: "var(--shadow-sm)",
    border: "1px solid var(--border)",
    display: "grid",
    gap: 8,
    cursor: "default",
  },
  title: {
    margin: 0,
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  value: {
    margin: "6px 0",
    fontFamily: "var(--font-display)",
    fontSize: 32,
    color: "var(--primary)",
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: "-0.02em",
  },
  subtitle: {
    margin: 0,
    color: "var(--text-muted)",
    fontSize: 12,
    opacity: 0.8,
  },
};

export default Card;