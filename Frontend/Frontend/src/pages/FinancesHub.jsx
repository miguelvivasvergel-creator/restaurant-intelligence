import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import Analytics from "./Analytics";
import Expenses from "./Expenses";
import Orders from "./Orders";
import Staff from "./Staff";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconAnalytics = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
  </svg>
);
const IconExpenses = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
  </svg>
);
const IconHistory = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 8v4l3 3"/><circle cx="12" cy="12" r="9"/>
  </svg>
);
const IconPayroll = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
  </svg>
);

const FinancesHub = () => {
  const [activeTab, setActiveTab] = useState("analytics");

  const tabs = [
    { id: "analytics", label: "Analítica", icon: <IconAnalytics /> },
    { id: "expenses", label: "Gastos / Egresos", icon: <IconExpenses /> },
    { id: "payroll", label: "Nómina", icon: <IconPayroll /> },
    { id: "history", label: "Historial de Ventas", icon: <IconHistory /> },
  ];

  return (
    <Layout>
      <PageHeader 
        title="Centro de Control Financiero" 
        description="Gestión integral de ingresos, egresos, flujo de caja y métricas de rendimiento."
      />

      <div style={styles.tabsContainer}>
        {tabs.map((tab) => {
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
                  layoutId="active-finances-tab"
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
            {activeTab === "analytics" && <Analytics isComponent={true} />}
            {activeTab === "expenses" && <Expenses isComponent={true} />}
            {activeTab === "payroll" && <Staff isComponent={true} />}
            {activeTab === "history" && <Orders isComponent={true} />}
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

export default FinancesHub;

