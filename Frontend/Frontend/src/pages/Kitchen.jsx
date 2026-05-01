import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import { useWebSocket } from "../hooks/useWebSocket";

const Kitchen = ({ isComponent = false }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Estado para manejar los ítems tachados (persistente mientras no se cierre la pestaña)
  const [checkedItems, setCheckedItems] = useState({});

  const loadData = async () => {
    try {
      const rest = await restaurantService.getFirst();
      setRestaurantId(rest.id);
      
      const allOrders = await salesService.getAll(rest.id);
      const pending = allOrders.filter(o => 
        ["creada", "confirmada", "preparando"].includes(o.status)
      );
      
      setOrders(pending.sort((a, b) => {
        const dateA = new Date(a.created_at.endsWith('Z') ? a.created_at : a.created_at + 'Z');
        const dateB = new Date(b.created_at.endsWith('Z') ? b.created_at : b.created_at + 'Z');
        return dateA - dateB;
      }));
    } catch (err) {
      console.error(err);
      toast.error("Error al cargar la cocina");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    
    // Actualizar el reloj interno cada segundo para que los contadores se muevan solos
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    
    return () => clearInterval(timer);
  }, []);

  useWebSocket(restaurantId, (message) => {
    if (message.type === "SALE_CREATED" || message.type === "SALE_UPDATED") {
      loadData();
    }
  });

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      await salesService.updateStatus(orderId, newStatus);
      toast.success(`Orden ${newStatus === 'lista' ? 'terminada' : 'en preparación'}`);
      
      // Limpiar checklist al terminar
      if (newStatus === "lista") {
        const newChecked = { ...checkedItems };
        delete newChecked[orderId];
        setCheckedItems(newChecked);
      }
      
      loadData();
    } catch (err) {
      const msg = err.response?.data?.detail || "Error al actualizar estado";
      toast.error(msg);
    }
  };

  const toggleItem = (orderId, itemId) => {
    const key = `${orderId}-${itemId}`;
    setCheckedItems(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const getTimerInfo = (createdAt) => {
    const start = new Date(createdAt.endsWith('Z') ? createdAt : createdAt + 'Z');
    const diffMs = currentTime - start;
    const diffMin = Math.floor(diffMs / 60000);
    const diffSec = Math.floor((diffMs % 60000) / 1000);
    
    return {
      minutes: diffMin,
      seconds: diffSec,
      formatted: `${diffMin}:${diffSec.toString().padStart(2, '0')}`
    };
  };

  const getUrgencyColor = (minutes) => {
    if (minutes >= 20) return "#ef4444"; // Rojo (Crítico)
    if (minutes >= 10) return "#f59e0b"; // Naranja (Atención)
    return "var(--primary)"; // Azul/Verde (Normal)
  };

  const content = (
    <div style={styles.container}>
      <PageHeader 
        title="Monitor de Cocina (KDS)" 
        description="Gestión de preparaciones en tiempo real con cronómetro dinámico."
      />

      {loading ? (
        <div style={styles.loadingContainer}>
          <motion.div 
            animate={{ rotate: 360 }} 
            transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
            style={styles.spinner}
          />
          <p>Sincronizando fogones...</p>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState 
          title="¡Cocina Despejada!" 
          description="Todos los pedidos han sido despachados. Buen trabajo."
          icon="👨‍🍳"
        />
      ) : (
        <div style={styles.grid}>
          <AnimatePresence mode="popLayout">
            {orders.map((order) => {
              const timer = getTimerInfo(order.created_at);
              const urgencyColor = getUrgencyColor(timer.minutes);
              const allChecked = order.details.every(item => checkedItems[`${order.id}-${item.id}`]);

              return (
                <motion.div 
                  key={order.id} 
                  layout
                  initial={{ opacity: 0, scale: 0.9, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8, x: -100 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  style={{
                    ...styles.card,
                    borderTop: `6px solid ${urgencyColor}`
                  }}
                >
                  <div style={styles.cardHeader}>
                    <div style={styles.headerTop}>
                      <span style={styles.invoiceNumber}>#{order.invoice_number.split('-').pop()}</span>
                      <div style={{ ...styles.timerBadge, backgroundColor: `${urgencyColor}15`, color: urgencyColor }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ marginRight: 6 }}>
                          <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                        </svg>
                        {timer.formatted}
                      </div>
                    </div>
                    <div style={styles.headerSub}>
                      <span style={{ ...styles.typeTag, color: order.sale_type === 'delivery' ? '#8b5cf6' : 'var(--text-muted)' }}>
                        {order.sale_type.toUpperCase()}
                      </span>
                      <span style={styles.waiterName}>
                        {order.attendant_name ? `🔔 ${order.attendant_name}` : ""}
                      </span>
                    </div>
                  </div>

                  <div style={styles.customerBanner}>
                    <h4 style={styles.customerName}>
                      {order.table_number ? `Mesa ${order.table_number}` : order.customer_name || "Cliente General"}
                    </h4>
                  </div>

                  <div style={styles.itemsList}>
                    {order.details.map((item) => {
                      const isChecked = checkedItems[`${order.id}-${item.id}`];
                      return (
                        <div 
                          key={item.id} 
                          style={{ ...styles.item, opacity: isChecked ? 0.4 : 1 }}
                          onClick={() => toggleItem(order.id, item.id)}
                        >
                          <div style={{ ...styles.checkbox, background: isChecked ? urgencyColor : 'transparent', borderColor: isChecked ? urgencyColor : 'var(--border-strong)' }}>
                            {isChecked && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </div>
                          <span style={styles.itemQty}>{item.quantity}x</span>
                          <span style={{ ...styles.itemName, textDecoration: isChecked ? 'line-through' : 'none' }}>
                            {item.product_name}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {order.notes && (
                    <div style={styles.notesBox}>
                      <small style={styles.notesLabel}>NOTAS:</small>
                      <p style={styles.notesText}>{order.notes}</p>
                    </div>
                  )}

                  <div style={styles.cardFooter}>
                    {order.status === "creada" || order.status === "confirmada" ? (
                      <button 
                        style={styles.actionBtnPrimary} 
                        onClick={() => handleStatusChange(order.id, "preparando")}
                      >
                        EMPEZAR PREPARACIÓN
                      </button>
                    ) : (
                      <button 
                        style={{ ...styles.actionBtnSuccess, opacity: allChecked ? 1 : 0.7 }} 
                        onClick={() => handleStatusChange(order.id, "lista")}
                      >
                        {allChecked ? "¡LISTO PARA ENTREGAR!" : "MARCAR COMO LISTO"}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );

  if (isComponent) return content;

  return (
    <Layout>
      {content}
    </Layout>
  );
};

const styles = {
  container: { paddingBottom: 40 },
  loadingContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 60,
    gap: 16,
    color: "var(--text-muted)",
  },
  spinner: {
    width: 40,
    height: 40,
    border: "4px solid var(--border)",
    borderTop: "4px solid var(--primary)",
    borderRadius: "50%",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
    gap: 24,
    marginTop: 24,
  },
  card: {
    background: "var(--surface)",
    borderRadius: "24px",
    display: "flex",
    flexDirection: "column",
    boxShadow: "var(--shadow-lg)",
    overflow: "hidden",
    position: "relative",
    transition: "transform 0.2s ease",
  },
  cardHeader: {
    padding: "20px 20px 10px 20px",
  },
  headerTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  invoiceNumber: {
    fontSize: 22,
    fontWeight: "900",
    color: "var(--text)",
  },
  timerBadge: {
    padding: "6px 12px",
    borderRadius: "99px",
    fontSize: 14,
    fontWeight: "800",
    display: "flex",
    alignItems: "center",
  },
  headerSub: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  typeTag: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: "0.5px",
  },
  waiterName: {
    fontSize: 12,
    color: "var(--text-muted)",
    fontWeight: "600",
  },
  customerBanner: {
    background: "rgba(255,255,255,0.03)",
    padding: "10px 20px",
    borderBottom: "1px solid var(--border)",
    borderTop: "1px solid var(--border)",
  },
  customerName: {
    margin: 0,
    fontSize: 16,
    color: "var(--primary)",
    fontWeight: "700",
  },
  itemsList: {
    padding: 20,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    flex: 1,
    minHeight: 120,
  },
  item: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    cursor: "pointer",
    userSelect: "none",
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: "6px",
    border: "2px solid",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "all 0.2s ease",
  },
  itemQty: {
    fontSize: 18,
    fontWeight: "900",
    color: "var(--text)",
    minWidth: "30px",
  },
  itemName: {
    fontSize: 17,
    fontWeight: "600",
    color: "var(--text)",
  },
  notesBox: {
    margin: "0 20px 20px 20px",
    padding: "12px",
    background: "#fff9c420",
    borderRadius: "12px",
    border: "1px dashed #fdd83540",
  },
  notesLabel: {
    fontSize: 10,
    fontWeight: "900",
    color: "#fdd835",
    display: "block",
    marginBottom: 4,
  },
  notesText: {
    margin: 0,
    fontSize: 13,
    color: "var(--text)",
    fontStyle: "italic",
  },
  cardFooter: {
    padding: 20,
    background: "rgba(0,0,0,0.1)",
  },
  actionBtnPrimary: {
    width: "100%",
    padding: "16px",
    borderRadius: "16px",
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
    cursor: "pointer",
    boxShadow: "0 4px 12px var(--primary-soft)",
  },
  actionBtnSuccess: {
    width: "100%",
    padding: "16px",
    borderRadius: "16px",
    border: "none",
    background: "#10b981",
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(16, 185, 129, 0.3)",
  }
};

export default Kitchen;
