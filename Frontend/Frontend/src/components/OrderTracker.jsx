import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { salesService } from "../services/salesService";
import {
  IconInbox,
  IconChefHat,
  IconBike,
  IconShoppingBag,
  IconCheckOutline,
  IconBan,
} from "./ui/Icons";

const OrderTracker = ({ invoiceNumber, onClose, inline = false }) => {
  const [status, setStatus] = useState("creada");
  const [, setLoading] = useState(true);

  const [saleType, setSaleType] = useState("delivery");

  const fetchStatus = async () => {
    try {
      const res = await salesService.getPublicStatus(invoiceNumber);
      setStatus(res.status);
      setSaleType(res.sale_type);
      if (res.status === "entregada" || res.status === "cancelada") {
        setTimeout(onClose, 5000); // Cerrar después de 5 seg si ya terminó
      }
    } catch (error) {
      console.error("Error fetching order status:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 3000); // Update every 3 seconds for better real-time feel
    return () => clearInterval(interval);
  }, [invoiceNumber]);

  // Lógica de 4 pasos
  const getStepIndex = (s) => {
    if (["creada", "confirmada"].includes(s)) return 0;
    if (s === "preparando") return 1;
    if (["lista", "despachada", "en_camino"].includes(s)) return 2;
    if (s === "entregada") return 3;
    return -1;
  };

  const currentStepIndex = getStepIndex(status);

  // Variantes
  const isDelivery = saleType === "delivery";
  const steps = [
    { key: "step0", label: "Recibido", icon: <IconInbox size={15} /> },
    { key: "step1", label: "En preparación", icon: <IconChefHat size={15} /> },
    {
      key: "step2",
      label: isDelivery ? "En camino" : "Listo para recoger",
      icon: isDelivery ? <IconBike size={15} /> : <IconShoppingBag size={15} />
    },
    {
      key: "step3",
      label: "Entregado",
      icon: <IconCheckOutline size={15} />
    }
  ];

  return (
    <motion.div 
      initial={inline ? { opacity: 0, scale: 0.95 } : { opacity: 0, y: 50 }}
      animate={inline ? { opacity: 1, scale: 1 } : { opacity: 1, y: 0 }}
      exit={inline ? { opacity: 0, scale: 0.95 } : { opacity: 0, y: 50 }}
      style={inline ? styles.inlineContainer : styles.container}
    >
      <div style={styles.header}>
        <h3 style={styles.title}>Rastreando Pedido {invoiceNumber}</h3>
        <button onClick={onClose} style={styles.closeBtn}>✕</button>
      </div>

      {status === "cancelada" ? (
        <div style={{ ...styles.canceladoBox, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <IconBan size={16} /> Tu pedido fue cancelado.
        </div>
      ) : (
        <div style={styles.stepper}>
          {steps.map((step, idx) => {
            const isCompleted = idx <= currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            return (
              <div key={step.key} style={styles.stepWrapper}>
                {/* El paso activo "late" mientras el pedido avanza */}
                <motion.div
                  animate={isCurrent ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={isCurrent ? { repeat: Infinity, duration: 1.6, ease: "easeInOut" } : {}}
                  style={{
                    ...styles.circle,
                    background: isCompleted ? "var(--primary)" : "#e5e7eb",
                    color: isCompleted ? "#fff" : "#9ca3af",
                    boxShadow: isCurrent ? "0 0 0 4px rgba(var(--primary-rgb), 0.2)" : "none"
                  }}
                >
                  {step.icon}
                </motion.div>
                <span style={{
                  ...styles.label,
                  color: isCurrent ? "var(--primary)" : (isCompleted ? "var(--text)" : "#9ca3af"),
                  fontWeight: isCurrent ? "700" : "500"
                }}>
                  {step.label}
                </span>
                {idx < steps.length - 1 && (
                  <div style={{
                    ...styles.line,
                    background: isCompleted ? "var(--primary)" : "#e5e7eb"
                  }} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

const styles = {
  container: {
    position: "fixed",
    bottom: 20,
    left: "50%",
    transform: "translateX(-50%)",
    width: "90%",
    maxWidth: 500,
    background: "var(--surface)",
    borderRadius: 24,
    padding: 20,
    boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
    border: "1px solid var(--border)",
    zIndex: 9999
  },
  inlineContainer: {
    width: "100%",
    maxWidth: 500,
    background: "var(--surface)",
    borderRadius: 24,
    padding: 24,
    boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
    border: "1px solid var(--border)",
    margin: "0 auto"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20
  },
  title: {
    margin: 0,
    fontSize: 16,
    fontWeight: "700",
    color: "var(--text)"
  },
  closeBtn: {
    background: "transparent",
    border: "none",
    fontSize: 20,
    color: "var(--text-muted)",
    cursor: "pointer"
  },
  stepper: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    position: "relative"
  },
  stepWrapper: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    flex: 1,
    position: "relative",
    zIndex: 2
  },
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    marginBottom: 8,
    transition: "all 0.3s ease",
    position: "relative",
    zIndex: 2
  },
  line: {
    position: "absolute",
    top: 20,
    left: "50%",
    width: "100%",
    height: 3,
    zIndex: 1,
    transition: "all 0.3s ease"
  },
  label: {
    fontSize: 11,
    textAlign: "center"
  },
  canceladoBox: {
    padding: 20,
    background: "#fee2e2",
    color: "#dc2626",
    borderRadius: 12,
    textAlign: "center",
    fontWeight: "600"
  }
};

export default OrderTracker;
