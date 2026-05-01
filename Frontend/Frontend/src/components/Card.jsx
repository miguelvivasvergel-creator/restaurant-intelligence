const Card = ({ title, value, subtitle }) => {
  return (
    <div style={styles.card}>
      <p style={styles.title}>{title}</p>
      <h3 style={styles.value}>{value}</h3>
      {subtitle && <p style={styles.subtitle}>{subtitle}</p>}
    </div>
  );
};

const styles = {
  card: {
    background: "#fff",
    borderRadius: "18px",
    padding: "20px",
    boxShadow: "0 8px 24px rgba(0,0,0,0.06)",
    border: "1px solid #edf2f7",
  },
  title: {
    margin: 0,
    color: "#6b7280",
    fontSize: "14px",
  },
  value: {
    margin: "10px 0 6px 0",
    fontSize: "28px",
    color: "#111827",
  },
  subtitle: {
    margin: 0,
    color: "#9ca3af",
    fontSize: "13px",
  },
};

export default Card;