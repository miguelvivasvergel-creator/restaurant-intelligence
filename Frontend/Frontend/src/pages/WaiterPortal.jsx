import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { staffService } from "../services/staffService";
import { toast } from "../store/useToastStore";
import GlobalOrderAlert from "../components/GlobalOrderAlert";
import { decodeToken } from "../utils/authUtils";

/**
 * WaiterPortal - Interfaz independiente para meseros.
 * Acceso mediante PIN. Sin barra lateral.
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0
  }).format(val || 0);
};

const getCategoryIcon = (cat) => {
  const c = (cat || "").toLowerCase();
  if (c.includes('bebida') || c.includes('jugo')) return '🥤';
  if (c.includes('pizza')) return '🍕';
  if (c.includes('hamburguesa') || c.includes('burger')) return '🍔';
  if (c.includes('postre') || c.includes('dulce')) return '🍰';
  if (c.includes('entrada')) return '🥗';
  if (c.includes('carne') || c.includes('asado')) return '🥩';
  if (c.includes('pasta')) return '🍝';
  if (c.includes('licor') || c.includes('trago')) return '🍸';
  return '🍽️';
};

const WaiterPortal = () => {
  const { restaurantId } = useParams();
  const navigate = useNavigate();
  
  const [restaurant, setRestaurant] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentStaff, setCurrentStaff] = useState(null);
  const [pin, setPin] = useState("");
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orderInfo, setOrderInfo] = useState({
    table_number: "",
    customer_name: "",
    payment_method: "pending",
    notes: ""
  });

  useEffect(() => {
    const loadRestaurant = async () => {
      try {
        const data = await restaurantService.getByIdPublic(restaurantId);
        setRestaurant(data);
        const prodData = await productsService.getAllPublic(restaurantId);
        setProducts(prodData);
      } catch (err) {
        toast.error("Restaurante no encontrado");
      } finally {
        setLoading(false);
      }
    };
    loadRestaurant();
  }, [restaurantId]);

  const handleLogin = async (p = pin) => {
    try {
      console.log(`Intentando validar PIN para restaurante ${restaurantId}...`);
      const staffMember = await staffService.validatePin(restaurantId, p);
      setCurrentStaff(staffMember);
      // Persistir para que GlobalOrderAlert pueda filtrar notificaciones
      localStorage.setItem("current_staff", JSON.stringify(staffMember));
      setIsAuthenticated(true);
      toast.success(`¡Bienvenido, ${staffMember.name}!`);
    } catch (err) {
      console.error("Error en validación de PIN:", err);
      toast.error("PIN Incorrecto o Error de Conexión");
      setPin("");
    }
  };

  useEffect(() => {
    if (pin.length === 4) {
      handleLogin(pin);
    }
  }, [pin]);

  const categories = useMemo(() => {
    return ["Todos", ...new Set(products.map(p => p.category).filter(Boolean))];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      const matchCat = selectedCategory === "Todos" || p.category === selectedCategory;
      return matchSearch && matchCat;
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const handleSendOrder = async () => {
    if (!orderInfo.table_number) {
      toast.error("Mesa obligatoria");
      return;
    }

    const localStaff = JSON.parse(localStorage.getItem("current_staff") || "null");
    const currentStaffId = localStaff?.id;

    if (!currentStaffId) {
      toast.error("Sesión de mesero no válida. Reingresa tu PIN.");
      setIsAuthenticated(false);
      return;
    }

    try {
      setSubmitting(true);
      const total = cart.reduce((a, b) => a + (b.price * b.quantity), 0);
      const saleData = {
        restaurant_id: parseInt(restaurantId),
        sale_type: "onsite",
        staff_id: currentStaffId,
        table_number: orderInfo.table_number,
        customer_name: orderInfo.customer_name || `Mesa ${orderInfo.table_number}`,
        notes: orderInfo.notes,
        items: cart.map(item => ({
          product_id: item.id,
          quantity: item.quantity,
          unit_price: item.price
        })),
        payments: orderInfo.payment_method !== "pending" ? [
          { payment_method: orderInfo.payment_method, amount: total }
        ] : []
      };
      await salesService.createPublic(saleData);
      toast.success("¡Comanda enviada a cocina! 🚀");
      setCart([]);
      setOrderInfo({ table_number: "", customer_name: "", payment_method: "pending", notes: "" });
      setIsCheckoutOpen(false);
      setIsCartOpen(false);
    } catch (err) {
      toast.error("Error al enviar comanda");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={styles.fullCenter}>Cargando portal...</div>;

  if (!isAuthenticated) {
    return (
      <div style={styles.loginContainer}>
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={styles.loginCard}>
          <div style={styles.logoCircle}>{restaurant?.name?.charAt(0) || "R"}</div>
          <h2 style={styles.loginTitle}>{restaurant?.name}</h2>
          <p style={styles.loginSub}>Portal del Mesero</p>
          <div style={styles.pinGrid}>
            <input 
              type="password" 
              readOnly 
              value={pin} 
              placeholder="••••" 
              style={styles.pinInput} 
            />
            <div style={styles.numpad}>
              {[1,2,3,4,5,6,7,8,9,0].map(n => (
                <button key={n} style={styles.numBtn} onClick={() => pin.length < 4 && setPin(pin + n)}>{n}</button>
              ))}
              <button style={{...styles.numBtn, color: "#ef4444"}} onClick={() => setPin("")}>C</button>
            </div>
            <button style={styles.loginBtn} onClick={handleLogin}>Ingresar</button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <div style={styles.header}>
        <div style={styles.headerTop}>
           <h1 style={styles.brandTitle}>{restaurant?.name}</h1>
           <div style={styles.headerMeta}>
             <span style={styles.staffName}>👤 {currentStaff?.name}</span>
             <button onClick={() => { 
               setIsAuthenticated(false); 
               setCurrentStaff(null); 
               setPin(""); 
               localStorage.removeItem("current_staff");
             }} style={styles.exitBtn}>Salir</button>
           </div>
        </div>
        <div style={styles.searchBox}>
          <input 
            style={styles.searchInput} 
            placeholder="Buscar productos..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div style={styles.catNav}>
        {categories.map(cat => (
          <button 
            key={cat} 
            onClick={() => setSelectedCategory(cat)}
            style={{...styles.catChip, ...(selectedCategory === cat ? styles.catChipActive : {})}}
          >
            {getCategoryIcon(cat)} {cat}
          </button>
        ))}
      </div>

      <div style={styles.grid}>
        {filteredProducts.map((p, idx) => (
          <motion.div 
            key={p.id} 
            initial={{ opacity: 0, y: 10 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: idx * 0.02 }}
            style={styles.card}
            onClick={() => addToCart(p)}
          >
            <div style={styles.cardImg}>
              {p.image_url ? <img src={p.image_url} style={styles.img} /> : <span>{getCategoryIcon(p.category)}</span>}
            </div>
            <div style={styles.cardBody}>
              <h3 style={styles.pName}>{p.name}</h3>
              <strong style={styles.pPrice}>{formatCurrency(p.price)}</strong>
            </div>
          </motion.div>
        ))}
      </div>

      {cart.length > 0 && (
        <button style={styles.fab} onClick={() => setIsCartOpen(true)}>
          <div style={styles.fabBadge}>{cart.reduce((a,b) => a+b.quantity, 0)}</div>
          <span>Ver Pedido</span>
          <strong>{formatCurrency(cart.reduce((a,b) => a + (b.price * b.quantity), 0))}</strong>
        </button>
      )}

      {/* Cart & Checkout reuse the logic from WaiterPOS but styled for standalone */}
      <AnimatePresence>
        {isCartOpen && (
          <div style={styles.overlay} onClick={() => setIsCartOpen(false)}>
            <motion.div 
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              style={styles.drawer} onClick={e => e.stopPropagation()}
            >
              <div style={styles.drawerHandle} />
              <div style={styles.drawerHeader}>
                <h2>Mesa Actual</h2>
                <button onClick={() => setIsCartOpen(false)} style={styles.closeBtn}>✕</button>
              </div>
              <div style={styles.drawerScroll}>
                {cart.map(item => (
                  <div key={item.id} style={styles.cartItem}>
                    <div>
                      <div>{item.name}</div>
                      <small>{formatCurrency(item.price)}</small>
                    </div>
                    <div style={styles.qtyBox}>
                      <button onClick={() => setCart(cart.map(i => i.id === item.id ? {...i, quantity: Math.max(1, i.quantity - 1)} : i))}>-</button>
                      <span>{item.quantity}</span>
                      <button onClick={() => setCart(cart.map(i => i.id === item.id ? {...i, quantity: i.quantity + 1} : i))}>+</button>
                    </div>
                  </div>
                ))}
              </div>
              <button style={styles.confirmBtn} onClick={() => {setIsCartOpen(false); setIsCheckoutOpen(true)}}>Confirmar</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCheckoutOpen && (
          <div style={styles.overlay} onClick={() => setIsCheckoutOpen(false)}>
            <motion.div 
              initial={{ scale: 0.9, y: 20, opacity: 0 }} 
              animate={{ scale: 1, y: 0, opacity: 1 }} 
              exit={{ scale: 0.9, y: 20, opacity: 0 }} 
              transition={{ type: "spring", damping: 25, stiffness: 300 }} 
              style={styles.modal} 
              onClick={e => e.stopPropagation()}
            >
               <h3 style={styles.modalTitle}>Enviar Comanda</h3>
               
               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Número de Mesa <span style={{color: "#ef4444"}}>*</span></label>
                 <div style={styles.tableGrid}>
                   {[1,2,3,4,5,6,7,8,9,10,11,12].map(n => (
                     <motion.button 
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        key={n} 
                        style={{...styles.tableBtn, ...(orderInfo.table_number === n.toString() ? styles.tableBtnActive : {})}}
                        onClick={() => setOrderInfo({...orderInfo, table_number: n.toString()})}
                      >
                       {n}
                     </motion.button>
                   ))}
                 </div>
               </div>

               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Nombre del Cliente (Opcional)</label>
                 <input 
                   style={styles.textInput} 
                   placeholder="Ej: Juan Pérez"
                   value={orderInfo.customer_name} 
                   onChange={e => setOrderInfo({...orderInfo, customer_name: e.target.value})} 
                 />
               </div>

               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Método de Pago</label>
                 <div style={styles.paymentGrid}>
                   {[
                     { id: "pending", label: "Pendiente 🕒", color: "#f59e0b" },
                     { id: "efectivo", label: "Efectivo 💵", color: "#22c55e" },
                     { id: "tarjeta", label: "Tarjeta 💳", color: "#3b82f6" },
                     { id: "transferencia", label: "Transf. 📱", color: "#8b5cf6" }
                   ].map(method => (
                     <motion.button 
                       whileHover={{ scale: 1.02 }}
                       whileTap={{ scale: 0.98 }}
                       key={method.id}
                       style={{
                         ...styles.paymentBtn,
                         ...(orderInfo.payment_method === method.id ? { ...styles.paymentBtnActive, borderColor: method.color, color: method.color } : {})
                       }}
                       onClick={() => setOrderInfo({...orderInfo, payment_method: method.id})}
                     >
                       {method.label}
                     </motion.button>
                   ))}
                 </div>
               </div>

               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Notas Especiales</label>
                 <textarea 
                   style={styles.textArea} 
                   placeholder="Ej: Sin cebolla, extra salsa..."
                   value={orderInfo.notes} 
                   onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})} 
                 />
               </div>
               
               <div style={styles.modalButtons}>
                 <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.cancelBtn} onClick={() => setIsCheckoutOpen(false)}>Cancelar</motion.button>
                 <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.sendBtn} onClick={handleSendOrder} disabled={submitting}>
                   {submitting ? "Enviando..." : "Confirmar Orden 🚀"}
                 </motion.button>
               </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <GlobalOrderAlert restaurantId={parseInt(restaurantId)} />
    </div>
  );
};

const styles = {
  app: { minHeight: "100vh", background: "#0F172A", color: "#fff", padding: "16px", paddingBottom: "100px" },
  fullCenter: { display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", color: "#64748b" },
  loginContainer: { height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0F172A", padding: 20 },
  loginCard: { background: "#1E293B", padding: 32, borderRadius: 30, width: "100%", maxWidth: 360, textAlign: "center", border: "1px solid rgba(255,255,255,0.1)" },
  logoCircle: { width: 60, height: 60, borderRadius: 20, background: "#22C55E", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: "900", color: "#000" },
  loginTitle: { margin: 0, fontSize: 22 },
  loginSub: { color: "#64748b", fontSize: 14, marginTop: 4, marginBottom: 24 },
  pinInput: { width: "100%", background: "rgba(0,0,0,0.2)", border: "none", padding: 16, borderRadius: 16, color: "#fff", fontSize: 24, textAlign: "center", letterSpacing: 10, outline: "none", marginBottom: 20 },
  numpad: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 20 },
  numBtn: { background: "rgba(255,255,255,0.05)", border: "none", color: "#fff", height: 60, borderRadius: 16, fontSize: 20, fontWeight: "600", cursor: "pointer" },
  loginBtn: { width: "100%", background: "#22C55E", color: "#000", border: "none", padding: 16, borderRadius: 16, fontWeight: "700", fontSize: 16, cursor: "pointer" },
  
  header: { marginBottom: 20 },
  headerTop: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  brandTitle: { fontSize: 20, margin: 0, color: "#22C55E" },
  headerMeta: { display: "flex", alignItems: "center", gap: 12 },
  staffName: { fontSize: 13, color: "#94a3b8", fontWeight: "600" },
  exitBtn: { background: "rgba(255,255,255,0.05)", border: "none", color: "#94a3b8", padding: "6px 12px", borderRadius: 10 },
  searchBox: { background: "#1E293B", borderRadius: 16, border: "1px solid rgba(255,255,255,0.1)", padding: "2px" },
  searchInput: { background: "none", border: "none", padding: "14px", width: "100%", color: "#fff", outline: "none" },
  
  catNav: { display: "flex", gap: 10, overflowX: "auto", paddingBottom: 16, scrollbarWidth: "none" },
  catChip: { background: "#1E293B", border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", padding: "10px 16px", borderRadius: 12, whiteSpace: "nowrap", fontSize: 14 },
  catChipActive: { background: "#22C55E", color: "#000", border: "none", fontWeight: "700" },
  
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12 },
  card: { background: "#1E293B", borderRadius: 20, overflow: "hidden", border: "1px solid rgba(255,255,255,0.05)" },
  cardImg: { height: 100, background: "rgba(255,255,255,0.02)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32 },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  cardBody: { padding: 12 },
  pName: { fontSize: 14, margin: "0 0 4px 0", fontWeight: "600" },
  pPrice: { color: "#22C55E", fontSize: 14, fontWeight: "800" },
  
  fab: { position: "fixed", bottom: 20, left: 16, right: 16, background: "#22C55E", color: "#000", border: "none", padding: "18px 24px", borderRadius: 24, display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "800", boxShadow: "0 10px 40px rgba(0,0,0,0.4)" },
  fabBadge: { background: "#000", color: "#22C55E", width: 24, height: 24, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12 },
  
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(4px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" },
  drawer: { position: "fixed", bottom: 0, left: 0, right: 0, background: "#0F172A", borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, maxHeight: "80vh", display: "flex", flexDirection: "column" },
  drawerHandle: { width: 40, height: 4, background: "rgba(255,255,255,0.1)", borderRadius: 10, margin: "0 auto 16px" },
  drawerHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  drawerScroll: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 },
  cartItem: { display: "flex", justifyContent: "space-between", alignItems: "center", background: "#1E293B", padding: 16, borderRadius: 16 },
  qtyBox: { display: "flex", gap: 12, alignItems: "center" },
  confirmBtn: { background: "#22C55E", color: "#000", border: "none", padding: 18, borderRadius: 16, fontWeight: "800", fontSize: 16 },
  
  modal: { background: "#1E293B", width: "90%", maxWidth: 420, borderRadius: 28, padding: 28, boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)", border: "1px solid rgba(255,255,255,0.1)", maxHeight: "90vh", overflowY: "auto", scrollbarWidth: "none" },
  modalTitle: { fontSize: 24, fontWeight: "800", marginBottom: 24, textAlign: "center", color: "#fff", marginTop: 0 },
  inputGroup: { marginBottom: 20 },
  inputLabel: { fontSize: 13, fontWeight: "700", color: "#94a3b8", marginBottom: 10, display: "block", textTransform: "uppercase", letterSpacing: 0.5 },
  tableGrid: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 },
  tableBtn: { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", color: "#94a3b8", height: 48, borderRadius: 14, fontWeight: "700", fontSize: 16, cursor: "pointer", transition: "all 0.2s" },
  tableBtnActive: { background: "#22C55E", color: "#000", border: "none", boxShadow: "0 4px 12px rgba(34,197,94,0.3)", transform: "scale(1.05)" },
  textInput: { width: "100%", background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "14px 16px", color: "#fff", outline: "none", fontSize: 15, transition: "border-color 0.2s" },
  paymentGrid: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 },
  paymentBtn: { background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", padding: "12px", borderRadius: 14, fontWeight: "600", fontSize: 14, cursor: "pointer", transition: "all 0.2s" },
  paymentBtnActive: { background: "rgba(255,255,255,0.05)", fontWeight: "800", boxShadow: "0 4px 12px rgba(0,0,0,0.2)", transform: "scale(1.02)" },
  textArea: { width: "100%", background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "14px 16px", color: "#fff", minHeight: 80, resize: "none", outline: "none", fontSize: 15, transition: "border-color 0.2s" },
  modalButtons: { display: "flex", gap: 12, marginTop: 24 },
  cancelBtn: { flex: 1, padding: "16px", borderRadius: 16, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.03)", color: "#fff", fontWeight: "600", fontSize: 16, cursor: "pointer", transition: "all 0.2s" },
  sendBtn: { flex: 2, background: "#22C55E", color: "#000", border: "none", padding: "16px", borderRadius: 16, fontWeight: "800", fontSize: 16, cursor: "pointer", transition: "all 0.2s", boxShadow: "0 4px 12px rgba(34,197,94,0.3)" }
};

export default WaiterPortal;
