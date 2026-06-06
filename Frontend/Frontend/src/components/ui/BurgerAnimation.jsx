import { motion } from "framer-motion";

const BurgerAnimation = () => {
  return (
    <div style={styles.container}>
      <motion.div
        initial="hidden"
        animate="visible"
        variants={containerVariants}
        style={styles.burgerWrapper}
      >
        {/* Top Bun */}
        <motion.div variants={itemVariants} style={{ ...styles.bunTop }} />
        
        {/* Lettuce */}
        <motion.div variants={itemVariants} style={styles.lettuce} />
        
        {/* Cheese */}
        <motion.div variants={itemVariants} style={styles.cheese} />
        
        {/* Patty (Carne) */}
        <motion.div variants={itemVariants} style={styles.patty} />
        
        {/* Bottom Bun */}
        <motion.div variants={itemVariants} style={{ ...styles.bunBottom }} />
      </motion.div>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1, duration: 0.5 }}
        style={styles.loadingText}
      >
        Armando tu menú...
      </motion.p>
    </div>
  );
};

// Variantes de framer-motion para secuencia
const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.2,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: -40, scale: 0.8 },
  visible: { 
    opacity: 1, 
    y: 0, 
    scale: 1,
    transition: { type: "spring", stiffness: 300, damping: 15 }
  },
};

const styles = {
  container: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px",
  },
  burgerWrapper: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    filter: "drop-shadow(0 10px 15px rgba(0,0,0,0.1))",
  },
  bunTop: {
    width: "80px",
    height: "35px",
    backgroundColor: "#F59E0B", // amber-500
    borderRadius: "40px 40px 10px 10px",
    borderBottom: "2px solid #D97706", // amber-600
  },
  lettuce: {
    width: "90px",
    height: "12px",
    backgroundColor: "#22C55E", // green-500
    borderRadius: "10px",
  },
  cheese: {
    width: "85px",
    height: "8px",
    backgroundColor: "#FBBF24", // amber-400
    borderRadius: "4px",
  },
  patty: {
    width: "80px",
    height: "20px",
    backgroundColor: "#78350F", // amber-900
    borderRadius: "10px",
  },
  bunBottom: {
    width: "80px",
    height: "25px",
    backgroundColor: "#F59E0B", // amber-500
    borderRadius: "10px 10px 30px 30px",
  },
  loadingText: {
    marginTop: "24px",
    fontWeight: "700",
    color: "var(--text)",
    fontSize: "16px",
  }
};

export default BurgerAnimation;
