import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { authService } from "../services/authService";
import { decodeToken } from "../utils/authUtils";
import { toast } from "../store/useToastStore";

const StaffLockScreen = ({ onUnlock, restaurantId }) => {
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (p = pin) => {
    if (!p || p.length < 4) return;

    if (!restaurantId) {
      console.error("No restaurantId provided to StaffLockScreen. Current prop value:", restaurantId);
      toast.error(`Error de sesión: ID de restaurante no encontrado (${restaurantId}). Cierra sesión y entra de nuevo.`);
      return;
    }
    
    try {
      setLoading(true);
      console.log(`Solicitando Staff Login para Restaurante: ${restaurantId}, PIN: ${p}`);
      const data = await authService.staffLogin(restaurantId, p);
      console.log("Login de Staff exitoso:", data.staff.name);
      
      sessionStorage.setItem("staff_token", data.access_token);
      onUnlock(data.staff);
    } catch (err) {
      console.error("Error en staffLogin:", err.response?.data || err.message);
      toast.error(err.response?.data?.detail || "PIN Incorrecto o Error de Conexión");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pin.length === 4) {
      handleLogin(pin);
    }
  }, [pin]);

  const addDigit = (d) => {
    if (loading) return;
    // Feedback táctico para móviles
    if (window.navigator.vibrate) {
      window.navigator.vibrate(15);
    }
    if (pin.length < 4) setPin(prev => prev + d);
  };

  const clearPin = () => {
    if (window.navigator.vibrate) window.navigator.vibrate(30);
    setPin("");
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }}
      style={styles.overlay}
    >
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        style={styles.card}
      >
        <div style={styles.logoCircle}>🔐</div>
        <h2 style={styles.title}>Estación Protegida</h2>
        <p style={styles.subtitle}>Ingresa tu PIN para desbloquear la consola</p>
        
        <div style={styles.pinDisplay}>
          {[0, 1, 2, 3].map((i) => (
            <motion.div 
              key={i} 
              animate={{ 
                scale: pin.length > i ? 1.2 : 1,
                backgroundColor: pin.length > i ? "var(--primary)" : "rgba(255,255,255,0.1)" 
              }}
              style={styles.pinDot} 
            />
          ))}
        </div>

        <div style={styles.numpad}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
            <motion.button 
              key={n} 
              whileTap={{ scale: 0.9, backgroundColor: "var(--primary-soft)" }}
              style={styles.numBtn} 
              onClick={() => addDigit(n)}
            >
              {n}
            </motion.button>
          ))}
          <motion.button 
            whileTap={{ scale: 0.9, backgroundColor: "rgba(220, 38, 38, 0.2)" }}
            style={{...styles.numBtn, color: "#DC2626"}} 
            onClick={clearPin}
          >
            C
          </motion.button>
          <motion.button 
            whileTap={{ scale: 0.9, backgroundColor: "var(--primary-soft)" }}
            style={styles.numBtn} 
            onClick={() => addDigit(0)}
          >
            0
          </motion.button>
          <motion.button 
            whileTap={{ scale: 0.9, backgroundColor: "rgba(13, 148, 136, 0.2)" }}
            style={{...styles.numBtn, color: "#0D9488"}} 
            onClick={() => handleLogin()}
          >
            OK
          </motion.button>
        </div>
        
        {loading && (
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={styles.loadingText}
          >
            Validando identidad...
          </motion.p>
        )}

        <button 
          style={styles.backButton} 
          onClick={() => {
            localStorage.removeItem("token");
            sessionStorage.removeItem("staff_unlocked");
            window.location.href = "/login";
          }}
        >
          ← Volver al Login Principal
        </button>
      </motion.div>
    </motion.div>
  );
};

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.95)",
    backdropFilter: "blur(12px)",
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    background: "var(--surface)",
    padding: "40px",
    borderRadius: "32px",
    width: "100%",
    maxWidth: "380px",
    textAlign: "center",
    border: "1px solid var(--border)",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
  },
  logoCircle: {
    width: "64px",
    height: "64px",
    borderRadius: "20px",
    background: "var(--primary-soft)",
    color: "var(--primary)",
    fontSize: "32px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "0 auto 24px",
  },
  title: {
    fontSize: "24px",
    fontWeight: "800",
    color: "var(--text)",
    margin: "0 0 8px 0",
  },
  subtitle: {
    fontSize: "14px",
    color: "var(--text-muted)",
    margin: "0 0 32px 0",
  },
  pinDisplay: {
    display: "flex",
    gap: "16px",
    justifyContent: "center",
    marginBottom: "40px",
  },
  pinDot: {
    width: "16px",
    height: "16px",
    borderRadius: "50%",
    transition: "all 0.2s ease",
  },
  numpad: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "12px",
  },
  numBtn: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    height: "64px",
    borderRadius: "16px",
    fontSize: "20px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
  loadingText: {
    marginTop: "20px",
    color: "var(--primary)",
    fontSize: "13px",
    fontWeight: "600",
  },
  backButton: {
    marginTop: "24px",
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: "13px",
    cursor: "pointer",
    textDecoration: "underline",
  }
};

export default StaffLockScreen;
