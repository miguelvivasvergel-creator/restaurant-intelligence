import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

const Welcome = () => {
  const navigate = useNavigate();
  const [showStaffInput, setShowStaffInput] = useState(false);
  const [restaurantId, setRestaurantId] = useState("1");

  const handleStaffEntry = () => {
    if (restaurantId.trim()) {
      navigate(`/portal/${restaurantId}`);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.backgroundBlobs}>
        <div style={styles.blob1} />
        <div style={styles.blob2} />
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        style={styles.card}
      >
        <div style={styles.logoCircle}>R</div>
        <h1 style={styles.title}>Bienvenido a Rivelis</h1>
        <p style={styles.subtitle}>Selecciona tu portal de acceso</p>

        <div style={styles.buttonGroup}>
          <motion.button
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            style={styles.primaryBtn}
            onClick={() => navigate("/login")}
          >
            <div style={styles.btnIcon}>👑</div>
            <div style={styles.btnText}>
              <span style={styles.btnTitle}>Acceso Administrativo</span>
              <span style={styles.btnDesc}>Para Dueños y Gerentes</span>
            </div>
          </motion.button>

          <AnimatePresence mode="wait">
            {!showStaffInput ? (
              <motion.button
                key="staff-btn"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                style={styles.secondaryBtn}
                onClick={() => setShowStaffInput(true)}
              >
                <div style={styles.btnIcon}>👨‍🍳</div>
                <div style={styles.btnText}>
                  <span style={styles.btnTitle}>Portal de Personal</span>
                  <span style={styles.btnDesc}>Meseros, Cocina y Domicilios</span>
                </div>
              </motion.button>
            ) : (
              <motion.div
                key="staff-input"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                style={styles.inputContainer}
              >
                <label style={styles.inputLabel}>ID del Restaurante</label>
                <div style={styles.inputWrapper}>
                  <input
                    type="number"
                    style={styles.input}
                    value={restaurantId}
                    onChange={(e) => setRestaurantId(e.target.value)}
                    placeholder="Ej: 1"
                    autoFocus
                    onKeyDown={(e) => e.key === "Enter" && handleStaffEntry()}
                  />
                  <button style={styles.goBtn} onClick={handleStaffEntry}>
                    Entrar
                  </button>
                </div>
                <button style={styles.cancelBtn} onClick={() => setShowStaffInput(false)}>
                  Volver
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#0f172a", // Dark modern background
    color: "#f8fafc",
    position: "relative",
    overflow: "hidden",
    fontFamily: "var(--font-body)",
    padding: "20px",
  },
  backgroundBlobs: {
    position: "absolute",
    inset: 0,
    overflow: "hidden",
    zIndex: 0,
  },
  blob1: {
    position: "absolute",
    top: "-10%",
    left: "-10%",
    width: "50vw",
    height: "50vw",
    background: "radial-gradient(circle, rgba(13,148,136,0.15) 0%, rgba(0,0,0,0) 70%)",
    borderRadius: "50%",
    filter: "blur(60px)",
  },
  blob2: {
    position: "absolute",
    bottom: "-10%",
    right: "-10%",
    width: "40vw",
    height: "40vw",
    background: "radial-gradient(circle, rgba(37,99,235,0.15) 0%, rgba(0,0,0,0) 70%)",
    borderRadius: "50%",
    filter: "blur(60px)",
  },
  card: {
    position: "relative",
    zIndex: 1,
    background: "rgba(30, 41, 59, 0.7)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255, 255, 255, 0.1)",
    borderRadius: "32px",
    padding: "48px 40px",
    width: "100%",
    maxWidth: "480px",
    textAlign: "center",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
  },
  logoCircle: {
    width: "80px",
    height: "80px",
    background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
    borderRadius: "24px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "36px",
    fontWeight: "900",
    color: "#fff",
    margin: "0 auto 24px",
    boxShadow: "0 10px 25px rgba(13, 148, 136, 0.4)",
  },
  title: {
    fontSize: "32px",
    fontWeight: "800",
    margin: "0 0 8px 0",
    letterSpacing: "-0.02em",
  },
  subtitle: {
    fontSize: "16px",
    color: "#94a3b8",
    margin: "0 0 40px 0",
  },
  buttonGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  primaryBtn: {
    background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
    border: "none",
    borderRadius: "20px",
    padding: "20px",
    display: "flex",
    alignItems: "center",
    gap: "20px",
    cursor: "pointer",
    color: "#fff",
    boxShadow: "0 10px 20px rgba(13, 148, 136, 0.2)",
    transition: "all 0.3s ease",
    textAlign: "left",
  },
  secondaryBtn: {
    background: "rgba(255, 255, 255, 0.05)",
    border: "1px solid rgba(255, 255, 255, 0.1)",
    borderRadius: "20px",
    padding: "20px",
    display: "flex",
    alignItems: "center",
    gap: "20px",
    cursor: "pointer",
    color: "#fff",
    transition: "all 0.3s ease",
    textAlign: "left",
  },
  btnIcon: {
    fontSize: "32px",
    background: "rgba(255, 255, 255, 0.1)",
    width: "64px",
    height: "64px",
    borderRadius: "16px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  btnTitle: {
    fontSize: "18px",
    fontWeight: "700",
  },
  btnDesc: {
    fontSize: "13px",
    color: "rgba(255, 255, 255, 0.7)",
  },
  inputContainer: {
    background: "rgba(255, 255, 255, 0.03)",
    border: "1px solid rgba(255, 255, 255, 0.1)",
    borderRadius: "20px",
    padding: "24px",
    textAlign: "left",
  },
  inputLabel: {
    display: "block",
    fontSize: "13px",
    fontWeight: "700",
    color: "#94a3b8",
    marginBottom: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  inputWrapper: {
    display: "flex",
    gap: "10px",
    marginBottom: "16px",
  },
  input: {
    flex: 1,
    background: "rgba(0, 0, 0, 0.2)",
    border: "1px solid rgba(255, 255, 255, 0.1)",
    borderRadius: "12px",
    padding: "14px 16px",
    color: "#fff",
    fontSize: "16px",
    outline: "none",
  },
  goBtn: {
    background: "#0d9488",
    color: "#fff",
    border: "none",
    borderRadius: "12px",
    padding: "0 24px",
    fontWeight: "700",
    cursor: "pointer",
  },
  cancelBtn: {
    background: "transparent",
    border: "none",
    color: "#94a3b8",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
    width: "100%",
    padding: "8px",
  },
};

export default Welcome;
