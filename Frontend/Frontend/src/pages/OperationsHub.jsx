import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import Sales from "./Sales";
import Kitchen from "./Kitchen";
import WaiterPOS from "./WaiterPOS";
import { decodeToken } from "../utils/authUtils";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconPOS = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
  </svg>
);
const IconChef = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.024a4 4 0 0 0-2.646-7.544 6 6 0 0 0-11.163 0A4 4 0 0 0 2.273 14.626c.41.18.727.567.727 1.024V20a1 1 0 0 0 1 1z"/>
    <path d="M6 17h12"/>
  </svg>
);
const IconSmartphone = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>
  </svg>
);

const OperationsHub = () => {
  const [activeTab, setActiveTab] = useState("pos");
  const [userRole, setUserRole] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      const user = decodeToken(token);
      const role = user?.role?.toLowerCase() || "";
      setUserRole(role);
      
      if (role === "cocina" || role === "kitchen" || role === "cocinero") {
        setActiveTab("kitchen");
      } else if (role === "mesero" || role === "waiter") {
        setActiveTab("waiter");
      }
    }
  }, []);

  const tabs = [
    { id: "pos", label: "Caja / POS", icon: <IconPOS />, roles: ["admin", "manager", "cashier", "administrador", "gerente"] },
    { id: "kitchen", label: "Cocina", icon: <IconChef />, roles: ["admin", "manager", "kitchen", "cocina", "cocinero", "administrador", "gerente"] },
    { id: "waiter", label: "Comandero", icon: <IconSmartphone />, roles: ["admin", "manager", "waiter", "mesero", "administrador", "gerente"] },
  ];

  const visibleTabs = tabs.filter(tab => tab.roles.includes(userRole));

  return (
    <Layout>
      {userRole !== "cocina" && userRole !== "kitchen" && userRole !== "cocinero" && (
        <PageHeader 
          title="Centro de Operaciones" 
          description="Gestión en tiempo real de ventas, preparación en cocina y atención a mesas."
        />
      )}

      {visibleTabs.length > 1 && (
        <div style={styles.tabsContainer}>
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  ...styles.tabBtn,
                  color: isActive ? "var(--primary)" : "var(--text-muted)",
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="active-operations-tab"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    style={styles.activeBackground}
                  />
                )}
                <span style={styles.tabIcon}>{tab.icon}</span>
                <span style={styles.tabLabel}>{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div style={styles.content}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            style={{ width: "100%" }}
          >
            {activeTab === "pos" && <Sales isComponent={true} />}
            {activeTab === "kitchen" && <Kitchen isComponent={true} />}
            {activeTab === "waiter" && <WaiterPOS isComponent={true} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </Layout>
  );
};

const styles = {
  tabsContainer: {
    display: "flex",
    gap: "6px",
    marginBottom: "28px",
    overflowX: "auto",
    padding: "6px",
    background: "rgba(255, 255, 255, 0.02)",
    borderRadius: "20px",
    border: "1px solid var(--border)",
    scrollbarWidth: "none",
    position: "relative",
  },
  tabBtn: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "12px 22px",
    borderRadius: "16px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "13.5px",
    whiteSpace: "nowrap",
    zIndex: 1,
    fontFamily: "inherit",
    transition: "color 0.2s ease",
  },
  activeBackground: {
    position: "absolute",
    inset: 0,
    background: "var(--surface)",
    border: "1px solid var(--border-strong)",
    boxShadow: "0 8px 20px rgba(0, 0, 0, 0.2)",
    borderRadius: "16px",
    zIndex: -1,
  },
  tabIcon: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    letterSpacing: "0.01em",
  },
  content: {
    width: "100%",
  },
};

export default OperationsHub;

