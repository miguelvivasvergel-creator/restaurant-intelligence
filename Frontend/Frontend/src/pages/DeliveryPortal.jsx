import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import { IconBike, IconWarningOutline, IconCash, IconCheckOutline } from "../components/ui/Icons";

/**
 * DeliveryPortal - Interfaz independiente para domiciliarios.
 * Acceso mediante PIN. Sin barra lateral, solo para gestionar entregas.
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconCheck = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
);

const IconMapPin = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
  </svg>
);

const IconPhone = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
  </svg>
);

const DeliveryPortal = () => {
  const { restaurantId } = useParams();
  const navigate = useNavigate();

  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentStaff, setCurrentStaff] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const previousOrdersCount = useRef(0);

  useEffect(() => {
    if (orders.length > previousOrdersCount.current) {
      if (previousOrdersCount.current > 0) { // No alertar en la carga inicial
        toast.success("¡Te asignaron un nuevo pedido!");
        // Intentar reproducir un sonido de notificación usando Web Audio API
        try {
          const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const oscillator = audioCtx.createOscillator();
          const gainNode = audioCtx.createGain();
          oscillator.connect(gainNode);
          gainNode.connect(audioCtx.destination);
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // Tono alto
          gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
          oscillator.start();
          oscillator.stop(audioCtx.currentTime + 0.3); // Duración corta
          
          // Cerrar el contexto para liberar recursos del navegador
          setTimeout(() => {
            if (audioCtx.state !== 'closed') audioCtx.close();
          }, 1000);
        } catch (e) {
          console.error("Audio API no soportada", e);
        }
      }
    }
    previousOrdersCount.current = orders.length;
  }, [orders]);

  useEffect(() => {
    const loadRestaurant = async () => {
      try {
        const data = await restaurantService.getByIdPublic(restaurantId);
        setRestaurant(data);
      } catch (err) {
        toast.error("Restaurante no encontrado");
      } finally {
        setLoading(false);
      }
    };
    loadRestaurant();
    
    // Auto-login si ya hay sesión, sino redirigir
    const savedStaff = sessionStorage.getItem("current_staff");
    if (savedStaff) {
      const parsed = JSON.parse(savedStaff);
      if (parsed.role === "Domicilio" || parsed.role === "Domiciliario") {
        setCurrentStaff(parsed);
        setIsAuthenticated(true);
        fetchOrders(parsed.id);
        const intervalId = setInterval(() => fetchOrders(parsed.id), 15000);
        return () => clearInterval(intervalId); // Cleanup
      } else {
        navigate(`/portal/${restaurantId}`);
      }
    } else {
      navigate(`/portal/${restaurantId}`);
    }
  }, [restaurantId, navigate]);

  const fetchOrders = async (staffId) => {
    try {
      // Obtenemos solo las ventas despachadas o en camino de este domiciliario específico.
      const data = await salesService.getAll(restaurantId, { staff_id: staffId, status: "en_camino,despachada" });
      setOrders(data);
    } catch (err) {
      console.error(err);
      toast.error("Error al obtener los pedidos asignados");
    }
  };



  const handleMarkDelivered = async (orderId) => {
    try {
      setSubmitting(true);
      await salesService.updateStatus(orderId, "entregada");
      toast.success("¡Pedido entregado con éxito!");
      // Actualizamos la lista local
      setOrders(prev => prev.filter(o => o.id !== orderId));
    } catch (error) {
      toast.error("Error al actualizar el estado del pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const openMap = (address) => {
    if (!address) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    window.open(url, "_blank");
  };

  const callPhone = (phone) => {
    if (!phone) return;
    window.open(`tel:${phone}`, "_self");
  };

  if (loading) return <div style={styles.fullCenter}>Cargando portal...</div>;

  if (!isAuthenticated) {
    return null; // Redirección manejada en el useEffect
  }

  return (
    <div style={styles.app}>
      <div style={styles.header}>
        <div style={styles.headerTop}>
           <h1 style={styles.brandTitle}>{restaurant?.name}</h1>
           <div style={styles.headerMeta}>
             <span style={{ ...styles.staffName, display: "inline-flex", alignItems: "center", gap: 5 }}><IconBike size={14} /> {currentStaff?.name}</span>
             <button onClick={() => { 
               setIsAuthenticated(false); 
               setCurrentStaff(null); 
               sessionStorage.removeItem("current_staff");
               navigate(`/portal/${restaurantId}`);
             }} style={styles.exitBtn}>Salir</button>
           </div>
        </div>
        <div style={styles.pageTitle}>
          <h2>Mis Domicilios Activos</h2>
          <span style={styles.badgeCount}>{orders.length}</span>
        </div>
      </div>

      <div style={styles.ordersList}>
        <AnimatePresence>
          {orders.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} 
              style={styles.emptyState}
            >
              <div style={styles.emptyIcon}><IconBike size={36} /></div>
              <h3>No tienes pedidos asignados</h3>
              <p>Esperando a que la cocina despache nuevos pedidos a tu nombre...</p>
            </motion.div>
          ) : (
            orders.map((order, idx) => (
              <motion.div 
                key={order.id} 
                initial={{ opacity: 0, y: 20 }} 
                animate={{ opacity: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: idx * 0.05 }}
                style={styles.orderCard}
              >
                <div style={styles.orderHeader}>
                  <strong style={styles.invoiceNumber}>#{order.invoice_number || order.id}</strong>
                  <span style={styles.orderTime}>
                    {new Date(order.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </span>
                </div>
                
                <div style={styles.customerInfo}>
                  <h3 style={styles.customerName}>{order.customer_name || "Cliente Final"}</h3>
                  
                  {order.delivery_address && (
                    <button style={styles.actionRow} onClick={() => openMap(order.delivery_address)}>
                      <div style={styles.iconBox}><IconMapPin /></div>
                      <span style={styles.actionText}>{order.delivery_address}</span>
                    </button>
                  )}
                  
                  {order.customer_phone && (
                    <button style={styles.actionRow} onClick={() => callPhone(order.customer_phone)}>
                      <div style={styles.iconBox}><IconPhone /></div>
                      <span style={styles.actionText}>{order.customer_phone}</span>
                    </button>
                  )}
                </div>

                <div style={styles.paymentBox}>
                  {Number(order.delivery_fee) > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, color: "var(--text-muted)", fontSize: 13, fontWeight: 700 }}>
                      <span>Tu tarifa (incluida):</span>
                      <span>{formatCurrency(order.delivery_fee)}</span>
                    </div>
                  )}
                  <div style={styles.paymentInfo}>
                    <small>A cobrar (Total):</small>
                    <strong style={styles.totalAmount}>{formatCurrency(order.total)}</strong>
                  </div>
                  <div style={styles.paymentMethod}>
                    {order.payment_method === 'pending' ? (
                      <span style={{ color: "var(--warning)", display: "inline-flex", alignItems: "center", gap: 5 }}><IconWarningOutline size={13} /> PAGO PENDIENTE (COBRAR)</span>
                    ) : order.payment_method === 'cash' || order.payment_method === 'efectivo' ? (
                      <span style={{ color: "var(--warning)", display: "inline-flex", alignItems: "center", gap: 5 }}><IconCash size={13} /> EFECTIVO (COBRAR AL ENTREGAR)</span>
                    ) : (
                      <span style={{ color: "var(--success)", display: "inline-flex", alignItems: "center", gap: 5 }}><IconCheckOutline size={13} /> YA PAGADO ({order.payment_method})</span>
                    )}
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={styles.deliverBtn}
                  onClick={() => handleMarkDelivered(order.id)}
                  disabled={submitting}
                >
                  <IconCheck /> Entregar Pedido
                </motion.button>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  app: { minHeight: "100vh", background: "var(--bg)", color: "var(--text)", padding: "16px", paddingBottom: "100px", fontFamily: "var(--font-body)" },
  fullCenter: { display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" },
  loginContainer: { height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 20 },
  loginCard: { background: "var(--surface)", padding: 32, borderRadius: 30, width: "100%", maxWidth: 360, textAlign: "center", border: "1px solid var(--border)", boxShadow: "var(--shadow-lg)" },
  logoCircle: { width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg, var(--primary) 0%, #0B7D72 100%)", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: "900", color: "#fff" },
  loginTitle: { margin: 0, fontSize: 22, color: "var(--text)" },
  loginSub: { color: "var(--text-muted)", fontSize: 13, marginTop: 4, marginBottom: 24, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 },
  pinInput: { width: "100%", background: "var(--surface-muted)", border: "1px solid var(--border)", padding: 14, borderRadius: 16, color: "var(--text)", fontSize: 24, textAlign: "center", letterSpacing: 10, outline: "none", marginBottom: 20 },
  numpad: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 20 },
  numBtn: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", height: 54, borderRadius: 16, fontSize: 20, fontWeight: "600", cursor: "pointer" },
  
  header: { marginBottom: 24 },
  headerTop: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  brandTitle: { fontSize: 20, margin: 0, color: "var(--primary)", fontWeight: 800 },
  headerMeta: { display: "flex", alignItems: "center", gap: 12 },
  staffName: { fontSize: 13, color: "var(--text-muted)", fontWeight: "700" },
  exitBtn: { background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "6px 12px", borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: "pointer" },
  
  pageTitle: { display: "flex", alignItems: "center", gap: 10 },
  pageTitleText: { fontSize: 24, margin: 0, fontWeight: 800 },
  badgeCount: { background: "var(--primary)", color: "#fff", padding: "2px 10px", borderRadius: 12, fontSize: 14, fontWeight: 800 },
  
  ordersList: { display: "flex", flexDirection: "column", gap: 16 },
  orderCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 24, padding: 20, boxShadow: "var(--shadow-sm)" },
  orderHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid var(--border)", paddingBottom: 12 },
  invoiceNumber: { fontSize: 18, color: "var(--primary)", fontWeight: 900 },
  orderTime: { color: "var(--text-muted)", fontSize: 14, fontWeight: 600 },
  
  customerInfo: { marginBottom: 20 },
  customerName: { margin: "0 0 12px 0", fontSize: 20, fontWeight: 800, color: "var(--text)" },
  actionRow: { display: "flex", alignItems: "center", gap: 12, background: "transparent", border: "none", padding: 0, width: "100%", textAlign: "left", marginBottom: 12, cursor: "pointer" },
  iconBox: { width: 36, height: 36, borderRadius: 10, background: "var(--surface-muted)", color: "var(--text)", display: "flex", alignItems: "center", justifyContent: "center" },
  actionText: { fontSize: 15, color: "var(--text)", fontWeight: 600, flex: 1 },
  
  paymentBox: { background: "var(--surface-muted)", borderRadius: 16, padding: 16, marginBottom: 20, border: "1px solid var(--border)" },
  paymentInfo: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  totalAmount: { fontSize: 24, fontWeight: 900, color: "var(--text)" },
  paymentMethod: { fontSize: 13, fontWeight: 800 },
  
  deliverBtn: { width: "100%", padding: 16, borderRadius: 16, border: "none", background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)", color: "#fff", fontSize: 18, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: "0 8px 24px rgba(13,148,136,0.3)" },
  
  emptyState: { textAlign: "center", padding: "60px 20px", color: "var(--text-muted)" },
  emptyIcon: { fontSize: 64, marginBottom: 16, opacity: 0.5 },
};

export default DeliveryPortal;
