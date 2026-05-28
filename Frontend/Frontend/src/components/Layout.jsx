import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import ToastContainer from "./ui/ToastContainer";
import GlobalOrderAlert from "./GlobalOrderAlert";
import { decodeToken } from "../utils/authUtils";
import StaffLockScreen from "./StaffLockScreen";
import api from "../api/api";

const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [user, setUser] = useState(null);
  const [isLocked, setIsLocked] = useState(true); // Default to locked until we know otherwise
  const [isCheckingStaff, setIsCheckingStaff] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      const decoded = decodeToken(token);
      if (decoded) {
        const rid = decoded?.restaurant_id || decoded?.restaurantId || decoded?.res_id;
        setUser(rid ? { ...decoded, restaurant_id: rid } : decoded);
        
        // REGLA 3: Verificar si hay empleados
        api.get(`/staff/list/${rid}`)
          .then(res => {
            const count = res.data.length;
            const sessionUnlocked = sessionStorage.getItem("staff_unlocked") === "true";

            const isAdmin = decoded?.role === "admin" || decoded?.role === "administrador";

            if (count === 0 || isAdmin) {
              // Si no hay empleados registrados, o si es Administrador, NO pedimos PIN.
              setIsLocked(false);
            } else {
              // REGLA 1: Si hay empleados, siempre pedimos PIN al entrar (a menos que ya esté desbloqueado en esta sesión)
              if (!sessionUnlocked) {
                setIsLocked(true);
              } else {
                setIsLocked(false);
              }
            }
          })
          .catch(() => {
            setIsLocked(false);
          })
          .finally(() => {
            setIsCheckingStaff(false);
          });
      } else {
        setIsCheckingStaff(false);
      }
    } else {
      setIsCheckingStaff(false);
    }
  }, [location.pathname]);



  const handleUnlock = (staffInfo) => {
    // Al desbloquear, el token ya se guardó en localStorage dentro del modal
    const token = localStorage.getItem("token");
    setUser(decodeToken(token));
    setIsLocked(false);
    sessionStorage.setItem("staff_unlocked", "true");
  };

  const switchUser = () => {
    setIsLocked(true);
    sessionStorage.removeItem("staff_unlocked");
  };

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 1024;
      setIsMobile(mobile);

      if (!mobile) {
        setSidebarOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  }, [location.pathname, isMobile]);

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (err) {
      console.error("Error en logout:", err);
    }
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    sessionStorage.removeItem("staff_unlocked");
    navigate("/login", { replace: true });
  };

  const menuItems = useMemo(() => {
    const allItems = [
      {
        label: "Resumen",
        path: "/dashboard",
        roles: ["admin", "manager", "cashier"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        ),
        description: "Vista general del rendimiento del negocio."
      },
      {
        label: "Operación",
        path: "/operations-hub",
        roles: ["admin", "manager", "cashier", "waiter", "kitchen", "delivery"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
        ),
        description: "Punto de venta, monitor de cocina y gestión en vivo."
      },
      {
        label: "Ordenes",
        path: "/orders",
        roles: ["admin", "manager", "cashier", "waiter", "kitchen", "delivery"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          </svg>
        ),
        description: "Registro detallado de todas las ventas y órdenes realizadas."
      },
      {
        label: "Inventario",
        path: "/products",
        roles: ["admin", "manager", "cashier"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
            <line x1="12" y1="22.08" x2="12" y2="12" />
          </svg>
        ),
        description: "Administra tu catálogo de productos y existencias."
      },
      {
        label: "Finanzas",
        path: "/finances-hub",
        roles: ["admin", "manager", "cashier"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        ),
        description: "Control de caja, gastos, historial y analítica avanzada."
      },
      {
        label: "Personal",
        path: "/staff",
        roles: ["admin"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
        description: "Gestión de equipo, roles, PINs y pagos de nómina."
      },
      {
        label: "Clientes",
        path: "/clientes",
        roles: ["admin", "manager", "cashier", "waiter"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
        description: "Base de datos y fidelización de clientes."
      },
      {
        label: "Ajustes",
        path: "/restaurant",
        roles: ["admin"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        ),
        description: "Configuración del restaurante, marca y personal."
      },
    ];

    if (!user) return [];
    
    // Normalización de roles para compatibilidad con la DB
    const rawRole = user.role?.toLowerCase() || "";
    let role = rawRole;
    if (rawRole === "cajero") role = "cashier";
    if (rawRole === "gerente") role = "manager";
    if (rawRole === "mesero") role = "waiter";
    if (rawRole === "administrador") role = "admin";
    if (rawRole === "cocina") role = "kitchen";
    if (rawRole === "domicilio") role = "delivery";

    return allItems.filter(item => item.roles.includes(role));
  }, [user]);

  // Redirección de seguridad si no tiene acceso al menú actual
  useEffect(() => {
    if (user && menuItems.length > 0) {
      const hasAccess = menuItems.some(item => location.pathname.startsWith(item.path));
      const isAdmin = user.role?.toLowerCase() === "admin" || user.role?.toLowerCase() === "administrador";
      
      if (!hasAccess && !isAdmin && location.pathname !== "/" && location.pathname !== "/login") {
        navigate(menuItems[0].path);
      }
    }
  }, [location.pathname, user, menuItems, navigate]);

  const currentPage =
    menuItems.find((item) => location.pathname.startsWith(item.path)) || null;

  const userRole = user?.role?.toLowerCase() || "";
  const isKitchen = userRole === "cocina" || userRole === "kitchen" || userRole === "cocinero";

  // REGLA 2: Aislamiento total de Cocina (KDS)
  if (isKitchen && !isLocked && !isCheckingStaff) {
    return (
      <div style={{ background: "var(--bg)", minHeight: "100vh", color: "var(--text)" }}>
        <header style={{
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center", 
          padding: "15px 30px",
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)"
        }}>
          <h2 style={{ margin: 0, color: "var(--primary)", fontSize: "20px" }}>🍳 MONITOR KDS</h2>
          <div style={{ display: "flex", gap: "15px" }}>
            <button onClick={switchUser} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid var(--primary)", background: "transparent", color: "var(--primary)", cursor: "pointer", fontWeight: "600" }}>Cambiar Usuario</button>
            <button onClick={logout} style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#ef4444", color: "white", cursor: "pointer", fontWeight: "600" }}>Salir</button>
          </div>
        </header>
        <main style={{ padding: "30px" }}>
          {children}
        </main>
        <ToastContainer />
      </div>
    );
  }

  // Prevenir parpadeo mientras comprobamos
  if (isCheckingStaff && isLocked) {
    return <div style={{ background: "var(--bg)", minHeight: "100vh" }}></div>;
  }

  return (
    <div style={styles.app}>
      {isMobile && sidebarOpen && (
        <div style={styles.mobileOverlay} onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        style={{
          ...styles.sidebar,
          ...(isMobile ? styles.sidebarMobile : {}),
          ...(isMobile && sidebarOpen ? styles.sidebarMobileOpen : {}),
        }}
      >
        <div>
          <div style={styles.brandCard}>
            <div style={styles.brandTop}>
              <div style={styles.logoIcon}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM11 19.93C7.05 19.43 4 16.05 4 12C4 7.95 7.05 4.57 11 4.07V19.93ZM13 4.07C16.95 4.57 20 7.95 20 12C20 16.05 16.95 19.43 13 19.93V4.07Z" fill="var(--primary)"/>
                  <path d="M13 12H16V14H13V12Z" fill="var(--info)"/>
                  <path d="M13 16H16V18H13V16Z" fill="var(--info)"/>
                </svg>
              </div>
              <h2 style={styles.logo}>RIVELYS</h2>
            </div>
            <p style={styles.subtitle}>Inteligencia que impulsa tu restaurante</p>
          </div>

          <nav style={styles.nav}>
            {menuItems.map((item) => {
              const active = location.pathname.startsWith(item.path);

              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  style={{
                    ...styles.navButton,
                    ...(active ? styles.navButtonActive : {}),
                  }}
                >
                  {/* Magic Indicator Background */}
                  {active && (
                    <motion.div
                      layoutId="magic-indicator"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      style={styles.magicIndicator}
                    >
                      <div style={styles.magicCurveTop} />
                      <div style={styles.magicCurveBottom} />
                    </motion.div>
                  )}

                  <div style={{...styles.navIcon, color: active ? "var(--primary)" : "var(--text-muted)" }}>
                    {item.icon}
                  </div>

                  <div style={styles.navTextBlock}>
                    <span
                      style={{
                        ...styles.navLabel,
                        ...(active ? styles.navLabelActive : {}),
                      }}
                    >
                      {item.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div style={styles.sidebarFooter}>
          <div style={styles.userCard}>
            <div style={styles.userAvatar}>
              {user?.username?.charAt(0).toUpperCase() || "👤"}
            </div>
            <div>
              <p style={styles.userTitle}>{user?.username || "Usuario"}</p>
              <p style={styles.userSubtitle}>
                {user?.role === 'admin' ? 'Administrador' : user?.role === 'manager' ? 'Gerente' : 'Empleado'}
              </p>
            </div>
          </div>

          <button onClick={switchUser} style={{...styles.logoutButton, borderColor: "var(--primary-soft)", background: "rgba(37,99,235,0.1)", color: "var(--primary)", marginBottom: 10 }}>
            Cambiar usuario (PIN)
          </button>
          
          <button onClick={logout} style={styles.logoutButton}>
            Cerrar sesión principal
          </button>
        </div>
      </aside>

      <AnimatePresence>
        {isLocked && user && (
          <div style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'var(--bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <StaffLockScreen 
              restaurantId={user.restaurant_id} 
              onUnlock={handleUnlock} 
            />
          </div>
        )}
      </AnimatePresence>

      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            {isMobile && (
              <button
                style={styles.menuToggle}
                onClick={() => setSidebarOpen(true)}
              >
                ☰
              </button>
            )}

            <div>
              <div style={styles.breadcrumb}>
                <span style={styles.breadcrumbText}>Rivelys</span>
                <span style={styles.breadcrumbDot}>•</span>
                <span style={styles.breadcrumbCurrent}>
                  {currentPage?.label || "Panel"}
                </span>
              </div>

              <h1 style={styles.headerTitle}>
                {currentPage?.label || "Panel principal"}
              </h1>

              <p style={styles.headerText}>
                {currentPage?.description ||
                  "Sistema organizado para ventas, órdenes, finanzas y analítica."}
              </p>
            </div>
          </div>

          <div style={styles.headerRight}>
            <div style={styles.headerBadge}>
              <span style={styles.headerBadgeDot} />
              Sistema activo
            </div>
          </div>
        </header>

        <section style={styles.contentWrapper}>
          <div style={styles.content}>{children}</div>
        </section>
      </main>

      {/* ─── Global Order Alerts ─── */}
      <GlobalOrderAlert />

      {/* ─── Global Toast Notifications ─── */}
      <ToastContainer />
    </div>
  );
};

const styles = {
  app: {
    display: "flex",
    minHeight: "100vh",
    background: "var(--bg)",
    position: "relative",
    color: "var(--text)",
  },

  mobileOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.42)",
    zIndex: 40,
  },

  sidebar: {
    width: 260,
    minWidth: 260,
    background: "var(--surface)", // Cambiamos a surface para que el indicator (que es --bg) resalte
    color: "var(--text)",
    padding: "24px 0 24px 16px", // Quitamos padding derecho para que el indicator pegue al borde
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    boxSizing: "border-box",
    borderRight: "none", // Quitamos el borde para el efecto seamless
    transition: "transform 220ms ease",
    zIndex: 50,
  },

  sidebarMobile: {
    position: "fixed",
    top: 0,
    left: 0,
    bottom: 0,
    transform: "translateX(-100%)",
    boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
  },

  sidebarMobileOpen: {
    transform: "translateX(0)",
  },

  brandCard: {
    marginBottom: 32,
    padding: "0 16px 0 8px", // Añadimos padding derecho para compensar el del sidebar
  },

  brandTop: {
    display: "flex",
    gap: 12,
    alignItems: "center",
  },

  logoIcon: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  logo: {
    margin: 0,
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 1.2,
    letterSpacing: "0.5px",
    color: "var(--text)",
  },

  subtitle: {
    marginTop: 8,
    marginBottom: 0,
    color: "var(--text-muted)",
    fontSize: 11,
    lineHeight: 1.4,
  },

  nav: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },

  navButton: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: 12,
    width: "100%",
    padding: "16px 20px",
    borderRadius: "30px 0 0 30px",
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    textAlign: "left",
    cursor: "pointer",
    transition: "color 0.3s ease",
    zIndex: 1,
  },

  navButtonActive: {
    color: "var(--primary)",
  },

  magicIndicator: {
    position: "absolute",
    inset: 0,
    background: "var(--bg)", 
    borderRadius: "30px 0 0 30px",
    zIndex: -1,
  },

  magicCurveTop: {
    position: "absolute",
    top: -20,
    right: 0,
    width: 20,
    height: 20,
    background: "transparent",
    borderBottomRightRadius: 20,
    boxShadow: "5px 5px 0 5px var(--bg)", // Ajustado para que sea más sutil
  },

  magicCurveBottom: {
    position: "absolute",
    bottom: -20,
    right: 0,
    width: 20,
    height: 20,
    background: "transparent",
    borderTopRightRadius: 20,
    boxShadow: "5px -5px 0 5px var(--bg)",
  },

  navIcon: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 20,
    flexShrink: 0,
    transition: "all 0.3s ease",
  },

  navTextBlock: {
    display: "flex",
    flexDirection: "column",
    gap: 3,
    minWidth: 0,
  },

  navLabel: {
    color: "inherit",
    fontSize: 14,
    fontWeight: "600",
  },

  navLabelActive: {
    color: "var(--text)",
  },

  activeMarker: {
    position: "absolute",
    left: -16,
    top: "50%",
    transform: "translateY(-50%)",
    width: 4,
    height: 24,
    borderRadius: "0 4px 4px 0",
    background: "var(--primary)",
    flexShrink: 0,
  },

  sidebarFooter: {
    marginTop: 24,
    display: "grid",
    gap: 14,
    paddingRight: 16, // Compensamos el padding del sidebar
  },

  userCard: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    background: "var(--surface)",
  },

  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    background: "rgba(255,255,255,0.08)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 16,
    flexShrink: 0,
  },

  userTitle: {
    margin: 0,
    color: "var(--text)",
    fontSize: 13,
    fontWeight: "600",
  },

  userSubtitle: {
    marginTop: 4,
    marginBottom: 0,
    color: "#94a3b8",
    fontSize: 12,
  },

  logoutButton: {
    width: "100%",
    padding: "13px 16px",
    borderRadius: 16,
    border: "1px solid rgba(248,113,113,0.24)",
    background: "rgba(127,29,29,0.14)",
    color: "#fecaca",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: 14,
  },

  main: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },

  header: {
    position: "sticky",
    top: 0,
    zIndex: 20,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 20,
    padding: "24px 32px",
    background: "var(--bg)",
    borderBottom: "1px solid var(--border)",
  },

  headerLeft: {
    display: "flex",
    gap: 14,
    alignItems: "flex-start",
    minWidth: 0,
  },

  menuToggle: {
    width: 46,
    height: 46,
    borderRadius: 14,
    border: "1px solid #dbeafe",
    background: "#ffffff",
    color: "#1d4ed8",
    fontSize: 22,
    fontWeight: "700",
    cursor: "pointer",
    flexShrink: 0,
    boxShadow: "0 8px 18px rgba(37,99,235,0.06)",
  },

  breadcrumb: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    flexWrap: "wrap",
  },

  breadcrumbText: {
    color: "var(--text-muted)",
    fontSize: 13,
    fontWeight: "600",
  },

  breadcrumbDot: {
    color: "var(--text-muted)",
    fontSize: 12,
  },

  breadcrumbCurrent: {
    color: "var(--primary)",
    fontSize: 13,
    fontWeight: "700",
  },

  headerTitle: {
    margin: 0,
    fontSize: 28,
    fontWeight: "700",
    color: "var(--text)",
    lineHeight: 1.2,
  },

  headerText: {
    marginTop: 6,
    marginBottom: 0,
    color: "var(--text-muted)",
    maxWidth: 700,
    lineHeight: 1.5,
  },

  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
  },

  headerBadge: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    borderRadius: 999,
    padding: "8px 14px",
    fontWeight: "600",
    fontSize: 13,
  },

  headerBadgeDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    background: "var(--primary)",
    boxShadow: "0 0 0 4px var(--primary-soft)",
  },

  contentWrapper: {
    flex: 1,
    padding: 28,
    boxSizing: "border-box",
    minWidth: 0,
  },

  content: {
    width: "100%",
    maxWidth: "100%",
  },
};

export default Layout;