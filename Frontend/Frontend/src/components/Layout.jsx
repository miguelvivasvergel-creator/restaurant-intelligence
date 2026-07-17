import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import ToastContainer from "./ui/ToastContainer";
import GlobalOrderAlert from "./GlobalOrderAlert";
import SubscriptionBanner from "./SubscriptionBanner";
import { decodeToken } from "../utils/authUtils";
import StaffLockScreen from "./StaffLockScreen";
import api from "../api/api";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS — Consistent 1.8px stroke, Lucide-style
   ═══════════════════════════════════════════════════════════════════ */
const IconMenu = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>
  </svg>
);
const IconX = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);
const IconChefHat = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.024a4 4 0 0 0-2.646-7.544 6 6 0 0 0-11.163 0A4 4 0 0 0 2.273 14.626c.41.18.727.567.727 1.024V20a1 1 0 0 0 1 1z"/>
    <path d="M6 17h12"/>
  </svg>
);
const IconLogOut = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
  </svg>
);
const IconSwitchUser = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 3h5v5"/><path d="M8 21H3v-5"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>
  </svg>
);
const IconChevronRight = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);

/* ═══════════════════════════════════════════════════════════════════
   ROLE LABEL MAP
   ═══════════════════════════════════════════════════════════════════ */
const roleLabels = {
  admin: "Administrador",
  administrador: "Administrador",
  manager: "Gerente",
  gerente: "Gerente",
  cashier: "Cajero",
  cajero: "Cajero",
  waiter: "Mesero",
  mesero: "Mesero",
  kitchen: "Cocina",
  cocina: "Cocina",
  cocinero: "Cocina",
  delivery: "Domicilio",
  domicilio: "Domicilio",
};

/* ═══════════════════════════════════════════════════════════════════
   MAIN LAYOUT COMPONENT
   ═══════════════════════════════════════════════════════════════════ */
const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [user, setUser] = useState(null);
  const [isLocked, setIsLocked] = useState(() => {
    const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
    if (token) {
      const decoded = decodeToken(token);
      const r = decoded?.role?.toLowerCase() || "";
      // Un User autenticado por contraseña (tiene user_id en el JWT) NO usa PIN:
      // ya probó su identidad con credenciales. La pantalla de PIN es solo para
      // sesiones de staff (staff_id), que se desbloquean desde su portal.
      if (decoded?.user_id) return false;
      if (["admin", "administrador", "owner", "propietario"].includes(r)) return false;
      if (sessionStorage.getItem("staff_unlocked") === "true") return false;
    }
    return true;
  });

  const [isCheckingStaff, setIsCheckingStaff] = useState(() => {
    const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
    if (token) {
      const decoded = decodeToken(token);
      const r = decoded?.role?.toLowerCase() || "";
      if (decoded?.user_id) return false;
      if (["admin", "administrador", "owner", "propietario"].includes(r)) return false;
      // Ya identificado por PIN en el portal: no re-consultamos ni parpadeamos.
      if (sessionStorage.getItem("staff_unlocked") === "true") return false;
    }
    return true;
  });

  useEffect(() => {
    const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
    if (token) {
      const decoded = decodeToken(token);
      if (decoded) {
        const rid = decoded?.restaurant_id || decoded?.restaurantId || decoded?.res_id;
        setUser(rid ? { ...decoded, restaurant_id: rid } : decoded);
        
        // REGLA 3: Verificar si hay empleados
        if (isCheckingStaff) {
          api.get(`/staff/list/${rid}`)
          .then(res => {
            const count = res.data.length;
            const sessionUnlocked = sessionStorage.getItem("staff_unlocked") === "true";

            const userRole = decoded?.role?.toLowerCase();
            const isAdmin = userRole === "admin" || userRole === "administrador";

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
        }
      } else {
        setIsCheckingStaff(false);
      }
    } else {
      setIsCheckingStaff(false);
    }
  }, []);



  const handleUnlock = () => {
    // Al desbloquear, el token ya se guardó en sessionStorage dentro del modal
    const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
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
    sessionStorage.removeItem("staff_token");
    sessionStorage.removeItem("current_staff");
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
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
          </svg>
        ),
        description: "Vista general del rendimiento del negocio."
      },
      {
        label: "Monitor KDS",
        path: "/kitchen",
        roles: ["kitchen", "cocina", "cocinero"],
        icon: (
          <IconChefHat />
        ),
        description: "Visualización para la cocina y control de tiempos."
      },
      {
        label: "Operación",
        path: "/operations-hub",
        roles: ["admin", "manager", "cashier", "waiter", "delivery"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>
          </svg>
        ),
        description: "Punto de venta, monitor de cocina y gestión en vivo."
      },
      {
        label: "Ordenes",
        path: "/orders",
        roles: ["admin", "manager", "cashier", "waiter", "delivery"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
            <path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>
          </svg>
        ),
        description: "Administra tu catálogo de productos y recetas."
      },
      {
        label: "Ingredientes",
        path: "/ingredients",
        roles: ["admin", "manager", "cashier"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
          </svg>
        ),
        description: "Materia prima, compras y alertas de stock."
      },
      {
        label: "Finanzas",
        path: "/finances-hub",
        roles: ["admin", "manager", "cashier"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/>
            <path d="M12 18V6"/>
          </svg>
        ),
        description: "Control de caja, gastos, historial y analítica avanzada."
      },
      {
        label: "Personal",
        path: "/staff",
        roles: ["admin"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
        description: "Gestión de equipo, roles, PINs y pagos de nómina."
      },
      {
        label: "Clientes",
        path: "/clientes",
        roles: ["admin", "manager", "cashier", "waiter"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 20a6 6 0 0 0-12 0"/><circle cx="12" cy="10" r="4"/>
            <circle cx="12" cy="12" r="10"/>
          </svg>
        ),
        description: "Base de datos y fidelización de clientes."
      },
      {
        label: "Mensajerías",
        path: "/mensajerias",
        roles: ["admin", "manager"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
            <path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
            <circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>
          </svg>
        ),
        description: "Empresas de domicilio que el bot puede despachar por WhatsApp."
      },
      {
        label: "Auditoría",
        path: "/audit",
        roles: ["admin", "manager"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <path d="M9 12l2 2 4-4"/>
          </svg>
        ),
        description: "Quién canceló ventas, manejó la caja o cambió precios."
      },
      {
        label: "Suscripción",
        path: "/subscription",
        roles: ["admin"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <line x1="2" y1="10" x2="22" y2="10"/>
          </svg>
        ),
        description: "Plan de Rivelis de tu restaurante y opciones de mejora."
      },
      {
        label: "Ajustes",
        path: "/restaurant",
        roles: ["admin"],
        icon: (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
            <circle cx="12" cy="12" r="3"/>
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
  // El KDS se aísla por RUTA, no por rol: quien entre a /kitchen (cocina o el
  // dueño monitoreando) ve el monitor limpio, nunca el panel de administración.
  const isKitchen = location.pathname === "/kitchen";

  // REGLA 2: Aislamiento total de Cocina (KDS) en su ruta
  if (isKitchen && !isLocked && !isCheckingStaff) {
    return (
      <div style={{ background: "var(--bg)", minHeight: "100vh", color: "var(--text)" }}>
        <header style={{
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center", 
          padding: "16px 28px",
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
          backdropFilter: "blur(12px)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: "rgba(13,148,136,0.12)", border: "1px solid rgba(13,148,136,0.22)",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--primary)",
            }}>
              <IconChefHat />
            </div>
            <h2 style={{ margin: 0, color: "var(--text)", fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
              Monitor KDS
            </h2>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={switchUser} style={styles.kdsBtn}>
              <IconSwitchUser /> Cambiar
            </button>
            <button onClick={logout} style={{ ...styles.kdsBtn, borderColor: "rgba(220,38,38,0.3)", background: "rgba(220,38,38,0.08)", color: "#fca5a5" }}>
              <IconLogOut /> Salir
            </button>
          </div>
        </header>
        <main style={{ padding: 24 }}>
          {children}
        </main>
        <ToastContainer />
      </div>
    );
  }

  // Prevenir parpadeo mientras comprobamos
  if (isCheckingStaff && isLocked) {
    return (
      <div style={{ background: "var(--bg)", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <motion.div
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          style={{ color: "var(--text-muted)", fontSize: 14 }}
        >
          Cargando…
        </motion.div>
      </div>
    );
  }

  const displayRole = roleLabels[userRole] || "Usuario";

  return (
    <div style={styles.app}>
      {/* Mobile overlay */}
      <AnimatePresence>
        {isMobile && sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={styles.mobileOverlay}
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ═══════ SIDEBAR ═══════ */}
      <aside
        style={{
          ...styles.sidebar,
          ...(isMobile ? styles.sidebarMobile : {}),
          ...(isMobile && sidebarOpen ? styles.sidebarMobileOpen : {}),
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          {/* Brand */}
          <div style={styles.brandCard}>
            <div style={styles.brandTop}>
              <div style={styles.logoIcon}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM11 19.93C7.05 19.43 4 16.05 4 12C4 7.95 7.05 4.57 11 4.07V19.93ZM13 4.07C16.95 4.57 20 7.95 20 12C20 16.05 16.95 19.43 13 19.93V4.07Z" fill="var(--primary)"/>
                </svg>
              </div>
              <div>
                <h2 style={styles.logo}>RIVELYS</h2>
                <p style={styles.subtitle}>Restaurant Intelligence</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav style={styles.nav}>
            {menuItems.map((item) => {
              const active = location.pathname.startsWith(item.path);

              return (
                <button
                  key={item.path}
                  className="nav-button"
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

                  <div style={{
                    ...styles.navIcon,
                    color: active ? "var(--primary)" : "var(--sidebar-text)",
                  }}>
                    {item.icon}
                  </div>

                  <span style={{
                    ...styles.navLabel,
                    ...(active ? styles.navLabelActive : {}),
                  }}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer */}
        <div style={styles.sidebarFooter}>
          {/* User card */}
          <div style={styles.userCard}>
            <div style={styles.userAvatar}>
              {user?.username?.charAt(0).toUpperCase() || "U"}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={styles.userTitle}>{user?.username || "Usuario"}</p>
              <p style={styles.userSubtitle}>{displayRole}</p>
            </div>
          </div>

          <button onClick={switchUser} style={styles.switchBtn}>
            <IconSwitchUser />
            <span>Cambiar usuario</span>
          </button>
          
          <button onClick={logout} style={styles.logoutButton}>
            <IconLogOut />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Staff lock overlay */}
      <AnimatePresence>
        {isLocked && user && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10000,
              background: 'var(--bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <StaffLockScreen 
              restaurantId={user.restaurant_id} 
              onUnlock={handleUnlock} 
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══════ MAIN CONTENT ═══════ */}
      <main style={styles.main}>
        {/* Top header bar */}
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            {isMobile && (
              <button
                style={styles.menuToggle}
                onClick={() => setSidebarOpen(true)}
                aria-label="Abrir menú"
              >
                <IconMenu />
              </button>
            )}

            <div style={{ minWidth: 0 }}>
              <div style={styles.breadcrumb}>
                <span style={styles.breadcrumbText}>Rivelys</span>
                <span style={styles.breadcrumbSep}><IconChevronRight /></span>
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
              <motion.span
                animate={{ scale: [1, 1.3, 1], opacity: [1, 0.6, 1] }}
                transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                style={styles.headerBadgeDot}
              />
              En línea
            </div>
          </div>
        </header>

        {/* Page content with transition */}
        <section style={styles.contentWrapper}>
          <SubscriptionBanner />
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            style={styles.content}
          >
            {children}
          </motion.div>
        </section>
      </main>

      {/* ─── Global Order Alerts ─── */}
      <GlobalOrderAlert />

      {/* ─── Global Toast Notifications ─── */}
      <ToastContainer />
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   STYLES
   ═══════════════════════════════════════════════════════════════════ */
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
    background: "rgba(0, 0, 0, 0.5)",
    backdropFilter: "blur(4px)",
    WebkitBackdropFilter: "blur(4px)",
    zIndex: 40,
  },

  /* ─── Sidebar ─── */
  sidebar: {
    width: 240,
    minWidth: 240,
    background: "var(--bg-sidebar)",
    color: "var(--sidebar-text)",
    padding: "24px 0 24px 16px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    boxSizing: "border-box",
    borderRight: "none",
    transition: "transform 250ms cubic-bezier(0.4, 0, 0.2, 1)",
    zIndex: 50,
    position: "sticky",
    top: 0,
    height: "100vh",
  },

  sidebarMobile: {
    position: "fixed",
    top: 0,
    left: 0,
    bottom: 0,
    height: "100%",
    transform: "translateX(-100%)",
    boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
  },

  sidebarMobileOpen: {
    transform: "translateX(0)",
  },

  brandCard: {
    marginBottom: 8,
    padding: "0 16px 0 8px",
  },

  brandTop: {
    display: "flex",
    gap: 12,
    alignItems: "center",
  },

  logoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    background: "rgba(13,148,136,0.12)",
    border: "1px solid rgba(13,148,136,0.22)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  logo: {
    margin: 0,
    fontFamily: "var(--font-display)",
    fontSize: 20,
    fontWeight: 700,
    lineHeight: 1.2,
    letterSpacing: "0.06em",
    color: "var(--sidebar-active)",
  },

  subtitle: {
    marginTop: 2,
    marginBottom: 0,
    color: "#5B6B7D",
    fontSize: 10.5,
    lineHeight: 1.4,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },

  /* Navigation */
  nav: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
    flex: 1,
    overflowY: "auto",
    overflowX: "hidden",
    paddingTop: 20,
    paddingBottom: 20,
  },

  navButton: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: 12,
    width: "100%",
    padding: "11px 16px",
    borderRadius: "30px 0 0 30px",
    border: "none",
    background: "transparent",
    color: "var(--sidebar-text)",
    textAlign: "left",
    cursor: "pointer",
    transition: "color 0.2s ease",
    zIndex: 1,
    fontFamily: "inherit",
    fontSize: 14,
  },

  navButtonActive: {
    color: "var(--primary)",
  },

  magicIndicator: {
    position: "absolute",
    inset: 0,
    right: -1, // 1px overlap to hide subpixel gaps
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
    boxShadow: "5px 5px 0 5px var(--bg)",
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
    flexShrink: 0,
    transition: "color 0.2s ease",
  },

  navLabel: {
    color: "inherit",
    fontSize: 13.5,
    fontWeight: 600,
    letterSpacing: "0.01em",
  },

  navLabelActive: {
    color: "var(--text)",
    fontWeight: 700,
  },

  /* Footer */
  sidebarFooter: {
    marginTop: 20,
    display: "grid",
    gap: 8,
    paddingRight: 16,
  },

  userCard: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    padding: "12px 14px",
    borderRadius: 14,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    marginBottom: 4,
  },

  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    background: "linear-gradient(135deg, rgba(13,148,136,0.35), rgba(37,99,235,0.30))",
    border: "1px solid rgba(13,148,136,0.30)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 15,
    fontWeight: 700,
    color: "#fff",
    flexShrink: 0,
  },

  userTitle: {
    margin: 0,
    color: "var(--sidebar-active)",
    fontSize: 13,
    fontWeight: 600,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },

  userSubtitle: {
    marginTop: 2,
    marginBottom: 0,
    color: "#5B6B7D",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },

  switchBtn: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 12,
    border: "1px solid rgba(13,148,136,0.30)",
    background: "rgba(13,148,136,0.12)",
    color: "#5EEAD4",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontFamily: "inherit",
    transition: "all 0.2s ease",
  },

  logoutButton: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 12,
    border: "1px solid rgba(220,38,38,0.25)",
    background: "rgba(220,38,38,0.10)",
    color: "#fca5a5",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontFamily: "inherit",
    transition: "all 0.2s ease",
  },

  /* ─── Main content ─── */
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
    padding: "20px 32px",
    background: "rgba(248, 250, 252, 0.85)", // Matches var(--bg) exactly for seamless blending
    backdropFilter: "blur(16px) saturate(180%)",
    WebkitBackdropFilter: "blur(16px) saturate(180%)",
    borderBottom: "1px solid var(--border)",
  },

  headerLeft: {
    display: "flex",
    gap: 14,
    alignItems: "flex-start",
    minWidth: 0,
  },

  menuToggle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    cursor: "pointer",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
    fontFamily: "inherit",
    transition: "all 0.2s ease",
  },

  breadcrumb: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },

  breadcrumbText: {
    color: "var(--text-muted)",
    fontSize: 12,
    fontWeight: 500,
  },

  breadcrumbSep: {
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
    opacity: 0.5,
  },

  breadcrumbCurrent: {
    color: "var(--primary)",
    fontSize: 12,
    fontWeight: 600,
  },

  headerTitle: {
    margin: 0,
    fontFamily: "var(--font-display)",
    fontSize: 28,
    fontWeight: 700,
    color: "var(--text)",
    lineHeight: 1.15,
    letterSpacing: "-0.02em",
  },

  headerText: {
    marginTop: 4,
    marginBottom: 0,
    color: "var(--text-muted)",
    maxWidth: 600,
    lineHeight: 1.5,
    fontSize: 13,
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
    background: "var(--primary-soft)",
    border: "1px solid rgba(13,148,136,0.20)",
    color: "var(--primary-strong)",
    borderRadius: 999,
    padding: "7px 14px",
    fontWeight: 600,
    fontSize: 12,
  },

  headerBadgeDot: {
    display: "block",
    width: 7,
    height: 7,
    borderRadius: 999,
    background: "var(--primary)",
    boxShadow: "0 0 0 3px rgba(13,148,136,0.2)",
  },

  contentWrapper: {
    flex: 1,
    padding: 32,
    boxSizing: "border-box",
    minWidth: 0,
  },

  content: {
    width: "100%",
    maxWidth: "100%",
  },

  /* KDS buttons */
  kdsBtn: {
    padding: "8px 16px",
    borderRadius: 10,
    border: "1px solid rgba(13,148,136,0.30)",
    background: "rgba(13,148,136,0.10)",
    color: "var(--primary-strong)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontFamily: "inherit",
    transition: "all 0.2s ease",
  },
};

export default Layout;