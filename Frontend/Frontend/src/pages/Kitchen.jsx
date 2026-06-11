import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import { useWebSocket } from "../hooks/useWebSocket";
import { IconPizza } from "../components/ui/Icons";
import { printComanda } from "../utils/printComanda";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconClock = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
  </svg>
);

const IconCheck = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const IconPrinter = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

const Kitchen = ({ isComponent = false }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState(null);
  const [restaurantName, setRestaurantName] = useState("");
  const [currentTime, setCurrentTime] = useState(new Date());

  // Estado para manejar los ítems tachados (persistente mientras no se cierre la pestaña)
  const [checkedItems, setCheckedItems] = useState({});

  const loadData = async () => {
    try {
      const rest = await restaurantService.getFirst();
      setRestaurantId(rest.id);
      setRestaurantName(rest.name || "");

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

  const getUrgencyStyles = (minutes) => {
    if (minutes >= 20) {
      return { color: "#DC2626", bg: "rgba(220,38,38,0.12)", border: "1px solid rgba(220,38,38,0.25)" };
    }
    if (minutes >= 10) {
      return { color: "#B45309", bg: "rgba(217,119,6,0.12)", border: "1px solid rgba(217,119,6,0.25)" };
    }
    return { color: "#0284C7", bg: "rgba(2,132,199,0.10)", border: "1px solid rgba(2,132,199,0.22)" };
  };

  const content = (
    <div style={styles.container}>
      <PageHeader
        title="Monitor de Cocina (KDS)"
        description="Pantalla de visualización para despachar pedidos. Controla tiempos de preparación por orden y tacha ingredientes cocinados."
      />

      {loading ? (
        <div style={styles.loadingContainer}>
          <span style={styles.spinner} />
          <p>Cargando los pedidos de cocina...</p>
        </div>
      ) : orders.length === 0 ? (
        <div style={{ padding: "40px 0" }}>
          <EmptyState
            title="¡Cocina Despejada!"
            description="No hay pedidos pendientes de cocción en este momento. ¡Excelente trabajo del equipo!"
          />
        </div>
      ) : (
        <div style={styles.grid}>
          <AnimatePresence>
            {orders.map(renderOrderCard)}
          </AnimatePresence>
        </div>
      )}
    </div>
  );

  function renderOrderCard(order) {
    const timer = getTimerInfo(order.created_at);
    const urgency = getUrgencyStyles(timer.minutes);
    const allChecked = order.details.every(item => checkedItems[`${order.id}-${item.id}`]);

    return (
      <motion.div
        key={order.id}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.2 }}
        style={{
          ...styles.card,
          borderTop: `4px solid ${urgency.color}`
        }}
      >
                  <div style={styles.cardHeader}>
                    <div style={styles.headerTop}>
                      <span style={styles.invoiceNumber}>#{order.invoice_number.split('-').pop()}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button
                          title="Imprimir comanda"
                          aria-label="Imprimir comanda"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!printComanda(order, restaurantName)) {
                              toast.error("El navegador bloqueó la ventana de impresión");
                            }
                          }}
                          style={{
                            display: "flex", alignItems: "center", justifyContent: "center",
                            width: 30, height: 30, borderRadius: 8, cursor: "pointer",
                            border: "1px solid var(--border)", background: "var(--surface)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <IconPrinter />
                        </button>
                        <div style={{ ...styles.timerBadge, backgroundColor: urgency.bg, color: urgency.color, border: urgency.border }}>
                          <IconClock /> {timer.formatted}
                        </div>
                      </div>
                    </div>

                    {/* Indicador de proceso lineal discreto */}
                    <div style={{ display: "flex", gap: "6px", margin: "10px 0 2px 0", height: "4px" }}>
                      <div style={{ flex: 1, borderRadius: "2px", background: "#38bdf8", opacity: 1 }} title="Recibido" />
                      <div style={{ flex: 1, borderRadius: "2px", background: "#c084fc", opacity: ["preparando", "lista"].includes(order.status) ? 1 : 0.15, transition: "opacity 0.3s" }} title="En Cocina" />
                      <div style={{ flex: 1, borderRadius: "2px", background: "#2dd4bf", opacity: ["lista"].includes(order.status) ? 1 : 0.15, transition: "opacity 0.3s" }} title="Listo" />
                    </div>

                    <div style={styles.headerSub}>
                      <span
                        style={{
                          ...styles.typeTag,
                          color: order.sale_type === 'delivery' ? '#7C3AED' : '#2563EB',
                          background: order.sale_type === 'delivery' ? 'rgba(167,139,250,0.1)' : 'rgba(96,165,250,0.1)',
                          border: order.sale_type === 'delivery' ? '1px solid rgba(167,139,250,0.2)' : '1px solid rgba(96,165,250,0.2)',
                        }}
                      >
                        {order.sale_type === "onsite" ? "SALÓN" : order.sale_type === "delivery" ? "DOMICILIO" : "PICKUP"}
                      </span>
                      <span style={styles.waiterName}>
                        {order.attendant_name ? `Atiende: ${order.attendant_name}` : ""}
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
                      let pizzaFlavors = item.options_summary || null;
                      if (!pizzaFlavors && item.selected_options) {
                        try {
                          const opts = JSON.parse(item.selected_options);
                          if (opts.flavors && opts.flavors.length > 0) {
                            if (opts.flavors.length === 1) pizzaFlavors = `Sabor: ${opts.flavors[0]}`;
                            else if (opts.flavors.length === 2) pizzaFlavors = `Mitad y Mitad (${opts.flavors.join(", ")})`;
                            else pizzaFlavors = `Combinada (${opts.flavors.join(", ")})`;
                            
                            if (opts.extras && opts.extras.length > 0) {
                              pizzaFlavors += ` | Extras: ${opts.extras.join(", ")}`;
                            }
                          }
                        } catch {}
                      }
                      return (
                        <div
                          key={item.id}
                          style={{ ...styles.item, flexDirection: "column", alignItems: "flex-start", opacity: isChecked ? 0.35 : 1 }}
                          onClick={() => toggleItem(order.id, item.id)}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 12, width: "100%" }}>
                            <div
                              style={{
                                ...styles.checkbox,
                                background: isChecked ? urgency.color : 'transparent',
                                borderColor: isChecked ? urgency.color : 'var(--border)',
                                flexShrink: 0,
                              }}
                            >
                              {isChecked && <IconCheck />}
                            </div>
                            <span style={styles.itemQty}>{item.quantity}x</span>
                            <span style={{ ...styles.itemName, textDecoration: isChecked ? 'line-through' : 'none' }}>
                              {item.product_name}
                            </span>
                          </div>
                          {pizzaFlavors && (
                            <div style={{
                              marginTop: 6,
                              fontSize: 12,
                              fontWeight: 700,
                              color: "#0D9488",
                              background: "rgba(13,148,136,0.08)",
                              border: "1px solid rgba(13,148,136,0.2)",
                              borderRadius: 8,
                              padding: "3px 8px",
                              lineHeight: 1.4,
                              display: "flex",
                              alignItems: "center"
                            }}>
                              <IconPizza size={14} color="#f59e0b" style={{ marginRight: 6 }} />
                              {pizzaFlavors}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {order.notes && (
                    <div style={styles.notesBox}>
                      <small style={styles.notesLabel}>Indicaciones Especiales:</small>
                      <p style={styles.notesText}>{order.notes}</p>
                    </div>
                  )}

                  <div style={styles.cardFooter}>
                    {order.status === "creada" ? (
                      <button
                        style={{ ...styles.actionBtnPrimary, background: "#6b7280", cursor: "not-allowed", opacity: 0.7 }}
                        disabled
                      >
                        <IconClock /> Esperando confirmación de caja
                      </button>
                    ) : order.status === "confirmada" ? (
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.99 }}
                        style={styles.actionBtnPrimary}
                        onClick={() => handleStatusChange(order.id, "preparando")}
                      >
                        Iniciar Preparación
                      </motion.button>
                    ) : (
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.99 }}
                        style={{ ...styles.actionBtnSuccess, opacity: allChecked ? 1 : 0.8 }}
                        onClick={() => handleStatusChange(order.id, "lista")}
                      >
                        {allChecked ? "¡Todo Listo! Despachar" : "Marcar como Listo"}
                      </motion.button>
                    )}
                  </div>
      </motion.div>
    );
  }

  if (isComponent) return content;

  return (
    <Layout>
      {content}
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  container: { paddingBottom: 40 },
  loadingContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 80,
    gap: 16,
    color: "var(--text-muted)",
    fontSize: 15,
  },
  spinner: {
    width: 24,
    height: 24,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
    gap: 24,
    marginTop: 10,
  },
  card: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 24,
    display: "flex",
    flexDirection: "column",
    boxShadow: "var(--shadow-md)",
    overflow: "hidden",
    position: "relative",
  },
  cardHeader: {
    padding: "20px 20px 14px 20px",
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
    padding: "4px 10px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "800",
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  headerSub: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  typeTag: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: "0.05em",
    padding: "3px 8px",
    borderRadius: 6,
  },
  waiterName: {
    fontSize: 12,
    color: "var(--text-muted)",
    fontWeight: "600",
  },
  customerBanner: {
    background: "rgba(255,255,255,0.01)",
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
    width: 20,
    height: 20,
    borderRadius: 6,
    border: "2px solid",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "all 0.2s ease",
  },
  itemQty: {
    fontSize: 16,
    fontWeight: "900",
    color: "var(--text)",
    minWidth: 26,
  },
  itemName: {
    fontSize: 15,
    fontWeight: "600",
    color: "var(--text)",
  },
  notesBox: {
    margin: "0 20px 20px 20px",
    padding: 12,
    background: "rgba(217,119,6,0.05)",
    borderRadius: 12,
    border: "1px dashed rgba(217,119,6,0.2)",
  },
  notesLabel: {
    fontSize: 9,
    fontWeight: "900",
    color: "#B45309",
    display: "block",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  notesText: {
    margin: 0,
    fontSize: 13,
    color: "var(--text)",
    fontStyle: "italic",
    lineHeight: 1.4,
  },
  cardFooter: {
    padding: 20,
    background: "rgba(0,0,0,0.15)",
  },
  actionBtnPrimary: {
    width: "100%",
    padding: "14px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: "800",
    fontSize: 13,
    cursor: "pointer",
  },
  actionBtnSuccess: {
    width: "100%",
    padding: "14px",
    borderRadius: 12,
    border: "none",
    background: "#0D9488",
    color: "#fff",
    fontWeight: "800",
    fontSize: 13,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(13, 148, 136, 0.15)",
  }
};

export default Kitchen;
