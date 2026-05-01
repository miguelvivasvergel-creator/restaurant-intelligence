import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { authService } from "../services/authService";
import { toast } from "../store/useToastStore";
import { motion, AnimatePresence } from "framer-motion";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from || "/dashboard";

  const [isLogin, setIsLogin] = useState(true);

  // Form states
  const [username, setUsername] = useState(""); // Used for Login (Email/Username) or Name for Register
  const [email, setEmail] = useState(""); // Used for Register
  const [password, setPassword] = useState("");
  const [restaurantName, setRestaurantName] = useState(""); // Nuevo campo
  const [phone, setPhone] = useState(""); // Nuevo campo
  const [address, setAddress] = useState(""); // Nuevo campo
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Welcome animation state
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeName, setWelcomeName] = useState("");

  const handleAuth = async () => {
    if (isLogin) {
      if (!username.trim() || !password.trim()) {
        toast.error("Debes ingresar usuario y contraseña");
        return;
      }
    } else {
      if (!username.trim() || !email.trim() || !password.trim() || !restaurantName.trim()) {
        toast.error("Todos los campos son obligatorios para el registro");
        return;
      }
    }

    try {
      setLoading(true);
      setError("");

      let authData;

      if (!isLogin) {
        // Register flow
        await authService.register(username, email, password, restaurantName, phone, address);
        // Automatically login after successful registration
        authData = await authService.login(email, password);
        setWelcomeName(username);
      } else {
        // Login flow
        authData = await authService.login(username, password);
        // Tratar de extraer el nombre del usuario (si el backend lo devuelve, o usar el username ingresado)
        setWelcomeName(username.split('@')[0]); 
      }

      localStorage.setItem("token", authData.access_token);
      if (authData.refresh_token) {
        localStorage.setItem("refresh_token", authData.refresh_token);
      }

      // Trigger Welcome Animation!
      setShowWelcome(true);

      // Wait 2.5 seconds for the animation to play, then navigate
      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 2500);

    } catch (error) {
      console.error(error);
      toast.error(isLogin ? "Usuario o contraseña incorrectos" : "Error al registrar la cuenta");
      setError(error.response?.data?.detail || "Ha ocurrido un error inesperado.");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      handleAuth();
    }
  };

  return (
    <div style={styles.page}>
      {/* Background Orbs */}
      <div style={styles.backgroundGlowOne} />
      <div style={styles.backgroundGlowTwo} />
      <div style={styles.backgroundGlowThree} />
      <div style={styles.backgroundGlowFour} />
      <div style={styles.backgroundGlowFive} />

      {/* Welcome Fullscreen Overlay */}
      <AnimatePresence>
        {showWelcome && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            style={styles.welcomeOverlay}
          >
            <motion.div 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
              style={styles.welcomeContent}
            >
              <div style={styles.welcomeIcon}>✨</div>
              <h1 style={styles.welcomeTitle}>¡Hola, {welcomeName}!</h1>
              <p style={styles.welcomeSubtitle}>Bienvenido a Rivelys, preparando tu entorno...</p>
              
              {/* Loader dots */}
              <div style={styles.loaderContainer}>
                <motion.div animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0 }} style={styles.loaderDot} />
                <motion.div animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} style={styles.loaderDot} />
                <motion.div animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} style={styles.loaderDot} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {!showWelcome && (
        <div style={styles.shell}>
          <div style={styles.leftPanel}>
            <div style={styles.brandContainer}>
              <img src="/logo.png" alt="Rivelys" style={styles.logoImage} />
            </div>
          </div>

          <div style={styles.rightPanel}>
            <div style={styles.formCard}>
              <div style={styles.formHeader}>
                <div style={styles.logoMini}>
                  {isLogin ? "🔐" : "🚀"}
                </div>
                <div>
                  <h2 style={styles.formTitle}>
                    {isLogin ? "Iniciar sesión" : "Crea tu cuenta"}
                  </h2>
                  <p style={styles.formSubtitle}>
                    {isLogin 
                      ? "Accede a tu panel administrativo y continúa operando."
                      : "Regístrate en segundos y comienza a gestionar tu restaurante."
                    }
                  </p>
                </div>
              </div>

              {/* Toggles */}
              <div style={styles.toggleContainer}>
                <button 
                  style={{...styles.toggleBtn, ...(isLogin ? styles.toggleActive : {})}} 
                  onClick={() => { setIsLogin(true); setError(""); }}
                >
                  Ingresar
                </button>
                <button 
                  style={{...styles.toggleBtn, ...(!isLogin ? styles.toggleActive : {})}} 
                  onClick={() => { setIsLogin(false); setError(""); }}
                >
                  Registrarse
                </button>
              </div>

              {error && <div style={styles.errorBox}>{error}</div>}

              <AnimatePresence mode="wait">
                <motion.div
                  key={isLogin ? "login" : "register"}
                  initial={{ opacity: 0, x: isLogin ? -20 : 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: isLogin ? 20 : -20 }}
                  transition={{ duration: 0.2 }}
                >
                  
                  {!isLogin && (
                    <>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>Tu nombre de usuario</label>
                        <input
                          type="text"
                          placeholder="Ej. juanito123"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          onKeyDown={handleKeyDown}
                          style={styles.input}
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>Nombre de tu restaurante</label>
                        <input
                          type="text"
                          placeholder="Ej. La Parrilla de Juan"
                          value={restaurantName}
                          onChange={(e) => setRestaurantName(e.target.value)}
                          onKeyDown={handleKeyDown}
                          style={styles.input}
                        />
                      </div>
                      <div style={styles.formGroupGrid}>
                        <div style={styles.formGroup}>
                          <label style={styles.label}>Teléfono</label>
                          <input
                            type="text"
                            placeholder="Ej. 300 123 4567"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            onKeyDown={handleKeyDown}
                            style={styles.input}
                          />
                        </div>
                        <div style={styles.formGroup}>
                          <label style={styles.label}>Dirección</label>
                          <input
                            type="text"
                            placeholder="Ej. Calle 10 # 5-20"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            onKeyDown={handleKeyDown}
                            style={styles.input}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div style={styles.formGroup}>
                    <label style={styles.label}>
                      {isLogin ? "Usuario o correo electrónico" : "Correo electrónico"}
                    </label>
                    <input
                      type="text"
                      placeholder={isLogin ? "Ej. admin@restaurante.com" : "tu@correo.com"}
                      value={isLogin ? username : email}
                      onChange={(e) => isLogin ? setUsername(e.target.value) : setEmail(e.target.value)}
                      onKeyDown={handleKeyDown}
                      style={styles.input}
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Contraseña</label>
                    <div style={styles.passwordWrapper}>
                      <input
                        type={showPassword ? "text" : "password"}
                        placeholder={isLogin ? "Ingresa tu contraseña" : "Crea una contraseña segura"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={handleKeyDown}
                        style={styles.passwordInput}
                      />
                      <button
                        type="button"
                        style={styles.showButton}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        {showPassword ? "Ocultar" : "Ver"}
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={handleAuth}
                    disabled={loading}
                    style={{
                      ...styles.loginButton,
                      ...(loading ? styles.loginButtonDisabled : {}),
                    }}
                  >
                    {loading ? "Procesando..." : (isLogin ? "Ingresar al sistema" : "Crear mi cuenta")}
                  </button>

                  <div style={styles.helperBox}>
                    <span style={styles.helperDot} />
                    Acceso encriptado y seguro a Rivelys
                  </div>

                  <div style={styles.footerLinkContainer}>
                    <p style={styles.footerText}>
                      {isLogin ? "¿No tienes una cuenta?" : "¿Ya tienes una cuenta?"}{" "}
                      <span 
                        style={styles.footerLink} 
                        onClick={() => { setIsLogin(!isLogin); setError(""); }}
                      >
                        {isLogin ? "Regístrate aquí" : "Inicia sesión"}
                      </span>
                    </p>
                  </div>

                </motion.div>
              </AnimatePresence>

            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "28px",
    boxSizing: "border-box",
    background: "var(--bg)",
    position: "relative",
    overflow: "hidden",
  },
  welcomeOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "var(--bg)",
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeContent: {
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "16px",
  },
  welcomeIcon: {
    fontSize: "64px",
    filter: "drop-shadow(0 0 20px var(--primary-soft))",
  },
  welcomeTitle: {
    fontSize: "42px",
    color: "var(--text)",
    margin: 0,
    fontWeight: "800",
    background: "linear-gradient(90deg, var(--primary) 0%, #34d399 100%)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  welcomeSubtitle: {
    fontSize: "18px",
    color: "var(--text-muted)",
    margin: 0,
  },
  loaderContainer: {
    display: "flex",
    gap: "8px",
    marginTop: "20px",
  },
  loaderDot: {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background: "var(--primary)",
  },

  backgroundGlowOne: {
    position: "absolute",
    width: 480,
    height: 480,
    borderRadius: "50%",
    background: "rgba(16, 185, 129, 0.25)",
    filter: "blur(80px)",
    top: "-10%",
    left: "-5%",
    pointerEvents: "none",
    animation: "float 12s ease-in-out infinite",
  },
  backgroundGlowTwo: {
    position: "absolute",
    width: 420,
    height: 420,
    borderRadius: "50%",
    background: "rgba(59, 130, 246, 0.25)",
    filter: "blur(80px)",
    bottom: "-5%",
    right: "-5%",
    pointerEvents: "none",
    animation: "float 15s ease-in-out infinite reverse",
  },
  backgroundGlowThree: {
    position: "absolute",
    width: 500,
    height: 500,
    borderRadius: "50%",
    background: "rgba(16, 185, 129, 0.18)",
    filter: "blur(90px)",
    bottom: "10%",
    left: "15%",
    pointerEvents: "none",
    animation: "float 18s ease-in-out infinite alternate",
  },
  backgroundGlowFour: {
    position: "absolute",
    width: 600,
    height: 600,
    borderRadius: "50%",
    background: "rgba(59, 130, 246, 0.15)",
    filter: "blur(100px)",
    top: "5%",
    right: "20%",
    pointerEvents: "none",
    animation: "float 20s ease-in-out infinite reverse",
  },
  backgroundGlowFive: {
    position: "absolute",
    width: 380,
    height: 380,
    borderRadius: "50%",
    background: "rgba(34, 197, 94, 0.15)",
    filter: "blur(80px)",
    top: "35%",
    left: "35%",
    pointerEvents: "none",
    animation: "float 16s ease-in-out infinite alternate-reverse",
  },
  shell: {
    position: "relative",
    zIndex: 1,
    width: "100%",
    maxWidth: "1180px",
    display: "grid",
    gridTemplateColumns: "1.1fr 0.9fr",
    background: "rgba(30, 41, 59, 0.78)",
    backdropFilter: "blur(14px)",
    border: "1px solid var(--border)",
    borderRadius: "30px",
    overflow: "hidden",
    boxShadow: "var(--shadow-lg)",
    animation: "fadeIn 0.6s ease-out",
  },
  leftPanel: {
    background: "linear-gradient(180deg, #0f172a 0%, #111c33 100%)",
    color: "#fff",
    padding: "42px 38px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    minHeight: 680,
    boxSizing: "border-box",
  },
  brandContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 0,
    textAlign: "center",
    width: "100%",
    height: "100%",
  },
  logoImage: {
    width: "100%", 
    maxWidth: 600,
    height: "auto",
    marginBottom: 0,
    objectFit: "contain",
    animation: "slideRight 0.8s ease-out both",
  },
  rightPanel: {
    padding: "42px 34px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--surface)",
  },
  formCard: {
    width: "100%",
    maxWidth: 440,
    background: "var(--surface)",
    borderRadius: 26,
    padding: "30px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
    animation: "slideUp 0.6s ease-out 0.2s both",
  },
  toggleContainer: {
    display: "flex",
    background: "var(--bg-soft)",
    padding: "6px",
    borderRadius: "16px",
    marginBottom: "24px",
    border: "1px solid var(--border-strong)",
  },
  toggleBtn: {
    flex: 1,
    background: "transparent",
    border: "none",
    padding: "10px",
    color: "var(--text-muted)",
    fontWeight: "700",
    borderRadius: "12px",
    cursor: "pointer",
    transition: "all 0.3s",
  },
  toggleActive: {
    background: "var(--surface)",
    color: "var(--text)",
    boxShadow: "var(--shadow-sm)",
  },
  formHeader: {
    display: "flex",
    gap: 14,
    alignItems: "flex-start",
    marginBottom: 20,
  },
  logoMini: {
    width: 52,
    height: 52,
    borderRadius: 18,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--bg-soft)",
    color: "var(--primary)",
    fontSize: 22,
    flexShrink: 0,
  },
  formTitle: {
    marginTop: 0,
    marginBottom: 8,
    color: "var(--text)",
    fontSize: 28,
    fontWeight: "800",
  },
  formSubtitle: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    fontSize: 14,
  },
  errorBox: {
    marginBottom: 16,
    color: "var(--danger)",
    background: "var(--danger-soft)",
    border: "1px solid var(--danger)",
    padding: "12px 14px",
    borderRadius: "14px",
    lineHeight: 1.5,
  },
  formGroup: {
    marginBottom: 16,
  },
  formGroupGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
  },
  label: {
    display: "block",
    marginBottom: 8,
    color: "var(--text)",
    fontSize: 14,
    fontWeight: "700",
  },
  input: {
    width: "100%",
    padding: "14px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    boxSizing: "border-box",
    outline: "none",
    fontSize: 14,
    transition: "border 0.2s",
  },
  passwordWrapper: {
    display: "grid",
    gridTemplateColumns: "1fr auto",
    gap: 10,
    alignItems: "center",
  },
  passwordInput: {
    width: "100%",
    padding: "14px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    boxSizing: "border-box",
    outline: "none",
    fontSize: 14,
  },
  showButton: {
    padding: "13px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  loginButton: {
    width: "100%",
    padding: "14px 16px",
    border: "none",
    borderRadius: "16px",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "800",
    fontSize: "15px",
    boxShadow: "0 16px 28px rgba(16,185,129,0.22)",
    marginTop: 6,
    transition: "all 0.3s",
  },
  loginButtonDisabled: {
    opacity: 0.72,
    cursor: "not-allowed",
  },
  helperBox: {
    marginTop: 18,
    display: "inline-flex",
    alignItems: "center",
    gap: 10,
    color: "var(--text-muted)",
    fontSize: 13,
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: "12px 14px",
    width: "100%",
    boxSizing: "border-box",
  },
  helperDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    background: "var(--success)",
    boxShadow: "0 0 0 5px rgba(34,197,94,0.12)",
    flexShrink: 0,
  },
  footerLinkContainer: {
    marginTop: "20px",
    textAlign: "center",
  },
  footerText: {
    fontSize: "14px",
    color: "var(--text-muted)",
    margin: 0,
  },
  footerLink: {
    color: "var(--primary)",
    fontWeight: "700",
    cursor: "pointer",
    textDecoration: "underline",
    marginLeft: "4px",
    transition: "color 0.2s",
    "&:hover": {
      color: "#34d399",
    }
  },
};

export default Login;