import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { restaurantService } from "../services/restaurantService";
import { staffService } from "../services/staffService";
import { authService } from "../services/authService";
import { toast } from "../store/useToastStore";

const StaffPortalLogin = () => {
  const { restaurantId } = useParams();
  const navigate = useNavigate();
  
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  useEffect(() => {
    const loadRestaurant = async () => {
      try {
        const data = await restaurantService.getByIdPublic(restaurantId);
        setRestaurant(data);
      } catch (err) {
        toast.error("Restaurante no encontrado");
      } finally {
        setLoading(false);
      }
    };
    loadRestaurant();
  }, [restaurantId]);

  const handleLogin = async (p = pin) => {
    if (p.length !== 4 || isAuthenticating) return;
    
    setIsAuthenticating(true);
    try {
      // 1. Validar PIN y obtener datos del staff
      const staffMember = await staffService.validatePin(restaurantId, p);
      
      // 2. Obtener el token real de autenticación para endpoints protegidos
      try {
        const response = await authService.staffLogin(restaurantId, p);
        sessionStorage.setItem("staff_token", response.access_token);
        // Marca la sesión como desbloqueada para que Layout no vuelva a pedir el PIN
        sessionStorage.setItem("staff_unlocked", "true");
      } catch (tokenErr) {
        console.warn("No se pudo obtener token JWT. Continuamos con sesión local de mesero.", tokenErr);
        // Algunos roles (como mesero antiguo) pueden no tener login JWT configurado
      }
      
      // 3. Guardar sesión
      sessionStorage.setItem("current_staff", JSON.stringify(staffMember));
      toast.success(`¡Bienvenido, ${staffMember.name}!`);
      
      // 4. Redirigir según el rol
      const role = (staffMember.role || "").toLowerCase();
      if (role.includes("domicilio") || role === "domiciliario") {
        navigate(`/delivery-portal/${restaurantId}`);
      } else if (role.includes("mesero") || role === "cajero") {
        navigate(`/waiter-portal/${restaurantId}`);
      } else if (role.includes("cocina") || role === "chef") {
        navigate(`/kitchen`); // Kitchen is a protected route but we just set the token!
      } else {
        // Fallback
        navigate(`/waiter-portal/${restaurantId}`);
      }

    } catch (err) {
      console.error("Error en validación de PIN:", err);
      toast.error("PIN Incorrecto o Error de Conexión");
      setPin("");
    } finally {
      setIsAuthenticating(false);
    }
  };

  useEffect(() => {
    if (pin.length === 4) {
      handleLogin(pin);
    }
  }, [pin]);

  if (loading) return <div style={styles.fullCenter}>Cargando portal...</div>;

  return (
    <div style={styles.loginContainer}>
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }} 
        animate={{ scale: 1, opacity: 1 }} 
        style={styles.loginCard}
      >
        <div style={styles.logoCircle}>{restaurant?.name?.charAt(0) || "R"}</div>
        <h2 style={styles.loginTitle}>{restaurant?.name || "Rivelis"}</h2>
        <p style={styles.loginSub}>Acceso Unificado de Personal</p>
        
        <div style={styles.pinGrid}>
          <input 
            type="password" 
            readOnly 
            value={pin} 
            placeholder="••••" 
            style={styles.pinInput} 
          />
          <div style={styles.numpad}>
            {[1,2,3,4,5,6,7,8,9,0].map(n => (
              <motion.button 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                key={n} 
                style={styles.numBtn} 
                onClick={() => pin.length < 4 && setPin(pin + n)}
                disabled={isAuthenticating}
              >
                {n}
              </motion.button>
            ))}
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              style={{...styles.numBtn, color: "var(--danger)"}} 
              onClick={() => setPin("")}
              disabled={isAuthenticating}
            >
              C
            </motion.button>
          </div>
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={styles.loginBtn} 
            onClick={() => handleLogin()}
            disabled={isAuthenticating || pin.length < 4}
          >
            {isAuthenticating ? "Verificando..." : "Ingresar PIN"}
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};

// Styles (same as other portals)
const styles = {
  fullCenter: { display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", background: "var(--bg)" },
  loginContainer: { height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 20 },
  loginCard: { background: "var(--surface)", padding: 32, borderRadius: 30, width: "100%", maxWidth: 360, textAlign: "center", border: "1px solid var(--border)", boxShadow: "var(--shadow-lg)" },
  logoCircle: { width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg, var(--primary) 0%, #0B7D72 100%)", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: "900", color: "#fff" },
  loginTitle: { margin: 0, fontSize: 22, color: "var(--text)" },
  loginSub: { color: "var(--text-muted)", fontSize: 13, marginTop: 4, marginBottom: 24, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 },
  pinInput: { width: "100%", background: "var(--surface-muted)", border: "1px solid var(--border)", padding: 14, borderRadius: 16, color: "var(--text)", fontSize: 24, textAlign: "center", letterSpacing: 10, outline: "none", marginBottom: 20 },
  numpad: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 20 },
  numBtn: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", height: 54, borderRadius: 16, fontSize: 20, fontWeight: "600", cursor: "pointer" },
  loginBtn: { width: "100%", background: "var(--primary)", color: "#fff", border: "none", padding: 14, borderRadius: 16, fontWeight: "700", fontSize: 15, cursor: "pointer", boxShadow: "0 4px 12px rgba(13,148,136,0.2)" },
};

export default StaffPortalLogin;
