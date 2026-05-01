import { useState, useEffect } from "react";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import Analytics from "./Analytics";
import Finances from "./Finances";
import Expenses from "./Expenses";
import Orders from "./Orders";

/**
 * FinancesHub - Centro de Control Financiero
 * Consolida Analytics, Caja, Gastos e Historial de Ventas.
 */
const FinancesHub = () => {
  const [activeTab, setActiveTab] = useState("analytics");

  const tabs = [
    { id: "analytics", label: "Analítica", icon: "📊" },
    { id: "cash", label: "Caja / Sesiones", icon: "💰" },
    { id: "expenses", label: "Gastos / Egresos", icon: "💸" },
    { id: "history", label: "Historial de Ventas", icon: "📋" },
  ];

  // Para evitar que el Layout se anide doblemente (ya que las páginas hijas tienen su propio Layout)
  // Tendremos que modificar las páginas hijas para que acepten un prop "isComponent" 
  // o simplemente extraer su contenido. Por ahora, las renderizaremos directamente 
  // pero necesitaremos ajustar sus archivos para que no rendericen el <Layout> si están en modo componente.

  return (
    <Layout>
      <PageHeader 
        title="Centro de Control Financiero" 
        description="Gestión integral de ingresos, egresos, flujo de caja y métricas de rendimiento."
      />

      <div style={styles.tabsContainer}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              ...styles.tabBtn,
              ...(activeTab === tab.id ? styles.tabBtnActive : {}),
            }}
          >
            <span style={styles.tabIcon}>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      <div style={styles.content}>
        {activeTab === "analytics" && <Analytics isComponent={true} />}
        {activeTab === "cash" && <Finances isComponent={true} />}
        {activeTab === "expenses" && <Expenses isComponent={true} />}
        {activeTab === "history" && <Orders isComponent={true} />}
      </div>
    </Layout>
  );
};

const styles = {
  tabsContainer: {
    display: "flex",
    gap: "10px",
    marginBottom: "30px",
    overflowX: "auto",
    padding: "6px",
    background: "rgba(255, 255, 255, 0.03)",
    borderRadius: "18px",
    border: "1px solid var(--border)",
    scrollbarWidth: "none",
  },
  tabBtn: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 20px",
    borderRadius: "14px",
    border: "1px solid transparent",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: "14px",
    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
    whiteSpace: "nowrap",
  },
  tabBtnActive: {
    background: "var(--surface)",
    color: "var(--primary)",
    border: "1px solid var(--border-strong)",
    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.1)",
  },
  tabIcon: {
    fontSize: "18px",
  },
  content: {
    animation: "fadeIn 0.3s ease-in-out",
  },
};

export default FinancesHub;
