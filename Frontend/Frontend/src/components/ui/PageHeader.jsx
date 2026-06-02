import { motion } from "framer-motion";

const PageHeader = ({ title, description, actions = null }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: -15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      style={styles.wrapper}
    >
      <div style={styles.textBlock}>
        <div style={styles.titleContainer}>
          <h2 style={styles.title}>{title}</h2>
          <div style={styles.gradientLine} />
        </div>
        {description ? <p style={styles.description}>{description}</p> : null}
      </div>
      {actions ? <div style={styles.actions}>{actions}</div> : null}
    </motion.div>
  );
};

const styles = {
  wrapper: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    marginBottom: 28,
    flexWrap: "wrap",
    width: "100%",
  },
  textBlock: { minWidth: 0, flex: 1 },
  titleContainer: {
    position: "relative",
    display: "inline-block",
    marginBottom: 4,
  },
  title: {
    margin: 0,
    fontFamily: "var(--font-display)",
    fontSize: 28,
    color: "var(--text)",
    fontWeight: 700,
    letterSpacing: "-0.02em",
  },
  gradientLine: {
    height: 3,
    background: "linear-gradient(90deg, var(--primary) 0%, rgba(13,148,136,0.1) 100%)",
    borderRadius: 99,
    marginTop: 6,
    width: "60%",
  },
  description: {
    marginTop: 8,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    fontSize: 13.5,
    maxWidth: 760,
  },
  actions: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
    alignItems: "center",
  },
};

export default PageHeader;

