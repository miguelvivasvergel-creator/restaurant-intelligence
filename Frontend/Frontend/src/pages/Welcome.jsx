import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { IconCrown, IconChefHat } from "../components/ui/Icons";

const Welcome = () => {
  const navigate = useNavigate();
  const handleStaffEntry = () => {
    navigate(`/portal/1`);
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
            onClick={() => {
              localStorage.removeItem("token");
              localStorage.removeItem("refresh_token");
              sessionStorage.removeItem("staff_token");
              sessionStorage.removeItem("current_staff");
              sessionStorage.removeItem("staff_unlocked");
              navigate("/login");
            }}
          >
            <div style={styles.btnIcon}><IconCrown size={22} /></div>
            <div style={styles.btnText}>
              <span style={styles.btnTitle}>Acceso Administrativo</span>
              <span style={styles.btnDesc}>Para Dueños y Gerentes</span>
            </div>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            style={styles.secondaryBtn}
            onClick={handleStaffEntry}
          >
            <div style={styles.btnIcon}><IconChefHat size={22} /></div>
            <div style={styles.btnText}>
              <span style={styles.btnTitle}>Portal de Personal</span>
              <span style={styles.btnDesc}>Meseros, Cocina y Domicilios</span>
            </div>
          </motion.button>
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
};

export default Welcome;
