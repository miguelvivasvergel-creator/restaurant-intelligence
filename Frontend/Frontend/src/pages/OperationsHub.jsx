import { useState, useEffect } from "react";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import Sales from "./Sales";
import Kitchen from "./Kitchen";
import WaiterPOS from "./WaiterPOS";
import { decodeToken } from "../utils/authUtils";

/**
 * OperationsHub - Centro de Operación en Vivo
 * Consolida POS, Cocina y Comandero.
 */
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
    { id: "pos", label: "Caja / POS", icon: "🖥️", roles: ["admin", "manager", "cashier", "administrador", "gerente"] },
    { id: "kitchen", label: "Cocina", icon: "🍳", roles: ["admin", "manager", "kitchen", "cocina", "cocinero", "administrador", "gerente"] },
    { id: "waiter", label: "Comandero", icon: "📱", roles: ["admin", "manager", "waiter", "mesero", "administrador", "gerente"] },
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
          {visibleTabs.map((tab) => (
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
      )}

      <div style={styles.content}>
        {activeTab === "pos" && <Sales isComponent={true} />}
        {activeTab === "kitchen" && <Kitchen isComponent={true} />}
        {activeTab === "waiter" && <WaiterPOS isComponent={true} />}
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

export default OperationsHub;
