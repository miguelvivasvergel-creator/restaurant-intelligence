import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";

/**
 * WaiterPOS - Comandero Premium para Meseros
 * Optimizado para Tablets y Smartphones.
 * Diseño: Rivelys Modern Dark
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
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

const WaiterPOS = ({ isComponent = false }) => {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  
  const [orderInfo, setOrderInfo] = useState({
    table_number: "",
    customer_name: "",
    payment_method: "pending",
    notes: ""
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [rest, prodList] = await Promise.all([
        restaurantService.getFirst(),
        productsService.getAll()
      ]);
      setRestaurant(rest);
      setProducts(prodList);
    } catch (err) {
      toast.error("Error al cargar el menú");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = useMemo(() => {
    const cats = ["Todos", ...new Set(products.map(p => p.category).filter(Boolean))];
    return cats;
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      const matchCat = selectedCategory === "Todos" || p.category === selectedCategory;
      return matchSearch && matchCat && p.active !== false;
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId) => {
    setCart(prev => prev.filter(item => item.id !== productId));
  };

  const updateQuantity = (productId, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id === productId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const total = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  const handleSendOrder = async () => {
    if (!orderInfo.table_number && !orderInfo.customer_name) {
      toast.error("Mesa o cliente obligatorios");
      return;
    }

    try {
      setSubmitting(true);
      const saleData = {
        restaurant_id: restaurant.id,
        sale_type: orderInfo.table_number ? "onsite" : "pickup",
        table_number: orderInfo.table_number,
        customer_name: orderInfo.customer_name,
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

      await salesService.create(saleData);
      toast.success("¡Comanda enviada!");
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

  const content = (
    <div style={styles.container}>
      {/* Search & Header */}
      <div style={styles.topBar}>
        <div style={styles.searchWrapper}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={{marginLeft: 12}}>
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input 
            style={styles.searchInput} 
            placeholder="Buscar plato o bebida..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Category Nav */}
      <div style={styles.catNav}>
        {categories.map(cat => (
          <button 
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            style={{
              ...styles.catChip,
              ...(selectedCategory === cat ? styles.catChipActive : {})
            }}
          >
            <span style={styles.catIcon}>{getCategoryIcon(cat)}</span>
            {cat}
          </button>
        ))}
      </div>

      {/* Product List */}
      <div style={styles.mainGrid}>
        <AnimatePresence mode="popLayout">
          {filteredProducts.map((product, idx) => (
            <motion.div 
              key={product.id}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ delay: idx * 0.03 }}
              style={styles.card}
              onClick={() => addToCart(product)}
              whileTap={{ scale: 0.96 }}
            >
              <div style={styles.imageBox}>
                {product.image_url ? (
                  <img src={product.image_url} alt={product.name} style={styles.img} />
                ) : (
                  <div style={styles.imgPlaceholder}>{getCategoryIcon(product.category || "")}</div>
                )}
                <div style={styles.addBadge}>+</div>
              </div>
              <div style={styles.cardInfo}>
                <h3 style={styles.prodName}>{product.name}</h3>
                <div style={styles.cardFooter}>
                  <span style={styles.prodPrice}>{formatCurrency(product.price)}</span>
                  <div style={styles.smallPlus}>Añadir</div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Floating Action Button (Cart) */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.button 
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            style={styles.fab}
            onClick={() => setIsCartOpen(true)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div style={styles.fabLeft}>
              <div style={styles.fabBadge}>{cart.reduce((a,b) => a + b.quantity, 0)}</div>
              <span>Ver Pedido</span>
            </div>
            <strong style={styles.fabPrice}>{formatCurrency(total)}</strong>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Cart Drawer */}
      <AnimatePresence>
        {isCartOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={styles.overlay} 
              onClick={() => setIsCartOpen(false)} 
            />
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={styles.drawer}
            >
              <div style={styles.drawerHandle} />
              <div style={styles.drawerHeader}>
                <h2 style={styles.drawerTitle}>Pedido Actual</h2>
                <button style={styles.closeBtn} onClick={() => setIsCartOpen(false)}>✕</button>
              </div>

              <div style={styles.drawerScroll}>
                {cart.map(item => (
                  <motion.div 
                    layout
                    key={item.id} 
                    style={styles.cartItem}
                  >
                    <div style={styles.itemMeta}>
                      <div style={styles.itemImgMini}>
                        {item.image_url ? <img src={item.image_url} style={styles.miniImg} /> : <span>🍴</span>}
                      </div>
                      <div style={styles.itemText}>
                        <div style={styles.itemNameText}>{item.name}</div>
                        <div style={styles.itemPriceText}>{formatCurrency(item.price)}</div>
                      </div>
                    </div>
                    <div style={styles.itemActions}>
                      <div style={styles.qtyBox}>
                        <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, -1)}>−</button>
                        <span style={styles.qtyVal}>{item.quantity}</span>
                        <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, 1)}>+</button>
                      </div>
                      <button style={styles.trashBtn} onClick={() => removeFromCart(item.id)}>🗑️</button>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div style={styles.drawerFooter}>
                <div style={styles.summaryRow}>
                  <span>Total estimado</span>
                  <strong>{formatCurrency(total)}</strong>
                </div>
                <button style={styles.mainActionBtn} onClick={() => { setIsCartOpen(false); setIsCheckoutOpen(true); }}>
                  Continuar a Mesa
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Checkout Modal */}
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
              <h2 style={styles.modalTitle}>Enviar a Cocina</h2>
              
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>Seleccionar Mesa <span style={{color: "#ef4444"}}>*</span></label>
                <div style={styles.tablePicker}>
                  {[1,2,3,4,5,6,7,8,9,10,11,12].map(n => (
                    <motion.button 
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      key={n}
                      style={{
                        ...styles.tableCircle,
                        ...(orderInfo.table_number === n.toString() ? styles.tableCircleActive : {})
                      }}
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
                  placeholder="Ej: Familia Rodriguez"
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
                  style={styles.areaInput}
                  placeholder="Ej: Sin sal, término medio..."
                  value={orderInfo.notes}
                  onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})}
                />
              </div>

              <div style={styles.modalButtons}>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.cancelBtn} onClick={() => setIsCheckoutOpen(false)}>Atrás</motion.button>
                <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }}
                  style={{...styles.sendBtn, opacity: submitting ? 0.7 : 1}} 
                  onClick={handleSendOrder}
                  disabled={submitting}
                >
                  {submitting ? "Enviando..." : "Enviar Comanda 🚀"}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
  container: {
    maxWidth: 900,
    margin: "0 auto",
    paddingBottom: 100,
  },
  topBar: {
    marginBottom: 20,
    position: "sticky",
    top: 0,
    zIndex: 10,
    background: "var(--bg)",
    padding: "10px 0",
  },
  searchWrapper: {
    display: "flex",
    alignItems: "center",
    background: "var(--surface)",
    borderRadius: 18,
    border: "1px solid var(--border)",
    padding: "2px",
  },
  searchInput: {
    flex: 1,
    background: "none",
    border: "none",
    padding: "14px 12px",
    color: "#fff",
    fontSize: 16,
    outline: "none",
  },
  catNav: {
    display: "flex",
    gap: 10,
    overflowX: "auto",
    paddingBottom: 15,
    scrollbarWidth: "none",
    msOverflowStyle: "none",
  },
  catChip: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 14,
    border: "1px solid var(--border)",
    background: "var(--surface)",
    color: "var(--text-muted)",
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: "600",
    transition: "all 0.2s",
  },
  catChipActive: {
    background: "var(--primary)",
    color: "#fff",
    borderColor: "var(--primary)",
    boxShadow: "0 8px 20px rgba(34, 197, 94, 0.2)",
  },
  catIcon: { fontSize: 18 },
  mainGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: 16,
  },
  card: {
    background: "var(--surface)",
    borderRadius: 22,
    border: "1px solid var(--border)",
    overflow: "hidden",
    cursor: "pointer",
    boxShadow: "var(--shadow-sm)",
  },
  imageBox: {
    height: 120,
    background: "rgba(255,255,255,0.02)",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  imgPlaceholder: { fontSize: 40 },
  addBadge: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 28,
    height: 28,
    background: "var(--primary)",
    color: "#fff",
    borderRadius: 8,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "800",
    fontSize: 18,
    boxShadow: "0 4px 10px rgba(0,0,0,0.3)",
  },
  cardInfo: { padding: 14 },
  prodName: { fontSize: 15, fontWeight: "700", margin: "0 0 10px 0", height: 38, overflow: "hidden" },
  cardFooter: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  prodPrice: { fontWeight: "800", color: "var(--primary)", fontSize: 14 },
  smallPlus: { fontSize: 11, color: "var(--text-muted)", fontWeight: "600", background: "rgba(255,255,255,0.05)", padding: "4px 8px", borderRadius: 6 },

  fab: {
    position: "fixed",
    bottom: 30,
    left: "50%",
    transform: "translateX(-50%)",
    width: "calc(100% - 40px)",
    maxWidth: 500,
    background: "var(--primary)",
    borderRadius: 24,
    padding: "18px 24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    border: "none",
    color: "#fff",
    boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
    cursor: "pointer",
    zIndex: 100,
  },
  fabLeft: { display: "flex", alignItems: "center", gap: 14, fontWeight: "700", fontSize: 17 },
  fabBadge: { background: "#fff", color: "var(--primary)", width: 26, height: 26, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "900" },
  fabPrice: { fontSize: 18, fontWeight: "900" },

  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", zIndex: 1000 },
  drawer: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    background: "var(--bg)",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    maxHeight: "85vh",
    zIndex: 1001,
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 -20px 60px rgba(0,0,0,0.3)",
  },
  drawerHandle: { width: 40, height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 10, margin: "0 auto 20px" },
  drawerHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  drawerTitle: { fontSize: 24, fontWeight: "800", margin: 0 },
  closeBtn: { background: "var(--surface)", border: "none", color: "#fff", width: 40, height: 40, borderRadius: 12, cursor: "pointer" },
  drawerScroll: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, paddingBottom: 20 },
  cartItem: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, background: "var(--surface)", borderRadius: 18 },
  itemMeta: { display: "flex", gap: 12, alignItems: "center" },
  itemImgMini: { width: 48, height: 48, borderRadius: 12, background: "rgba(255,255,255,0.02)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  miniImg: { width: "100%", height: "100%", objectFit: "cover" },
  itemNameText: { fontWeight: "700", fontSize: 15 },
  itemPriceText: { fontSize: 13, color: "var(--text-muted)" },
  itemActions: { display: "flex", gap: 12, alignItems: "center" },
  qtyBox: { display: "flex", gap: 12, alignItems: "center", background: "rgba(0,0,0,0.2)", padding: "6px 12px", borderRadius: 12 },
  qtyBtn: { background: "none", border: "none", color: "#fff", fontSize: 18, fontWeight: "800", cursor: "pointer" },
  qtyVal: { fontWeight: "900", minWidth: 20, textAlign: "center" },
  trashBtn: { background: "none", border: "none", cursor: "pointer", fontSize: 18 },
  drawerFooter: { paddingTop: 20, borderTop: "1px solid var(--border)" },
  summaryRow: { display: "flex", justifyContent: "space-between", fontSize: 18, marginBottom: 18 },
  mainActionBtn: { width: "100%", padding: 18, background: "var(--primary)", color: "#fff", borderRadius: 18, border: "none", fontWeight: "800", fontSize: 18, cursor: "pointer" },

  modal: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "90%",
    maxWidth: 450,
    background: "var(--surface)",
    borderRadius: 28,
    padding: 28,
    zIndex: 1002,
    border: "1px solid var(--border)",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
    maxHeight: "90vh",
    overflowY: "auto",
    scrollbarWidth: "none"
  },
  modalTitle: { fontSize: 24, fontWeight: "800", marginBottom: 24, textAlign: "center", marginTop: 0 },
  inputGroup: { marginBottom: 20 },
  inputLabel: { fontSize: 13, fontWeight: "700", color: "var(--text-muted)", marginBottom: 10, display: "block", textTransform: "uppercase", letterSpacing: 0.5 },
  tablePicker: { display: "flex", flexWrap: "wrap", gap: 10 },
  tableCircle: { 
    width: 48, height: 48, borderRadius: 14, border: "1px solid var(--border)", 
    background: "rgba(255,255,255,0.03)", color: "var(--text-muted)", fontWeight: "700", fontSize: 16,
    cursor: "pointer", transition: "all 0.2s" 
  },
  tableCircleActive: { background: "var(--primary)", borderColor: "var(--primary)", color: "#000", boxShadow: "0 4px 12px rgba(34,197,94,0.3)", transform: "scale(1.05)" },
  textInput: { width: "100%", padding: "14px 16px", borderRadius: 14, background: "rgba(0,0,0,0.2)", border: "1px solid var(--border)", color: "#fff", outline: "none", fontSize: 15, transition: "border-color 0.2s" },
  paymentGrid: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 },
  paymentBtn: { background: "rgba(0,0,0,0.2)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "12px", borderRadius: 14, fontWeight: "600", fontSize: 14, cursor: "pointer", transition: "all 0.2s" },
  paymentBtnActive: { background: "rgba(255,255,255,0.05)", fontWeight: "800", boxShadow: "0 4px 12px rgba(0,0,0,0.2)", transform: "scale(1.02)" },
  areaInput: { width: "100%", padding: "14px 16px", borderRadius: 14, background: "rgba(0,0,0,0.2)", border: "1px solid var(--border)", color: "#fff", minHeight: 80, outline: "none", resize: "none", fontSize: 15, transition: "border-color 0.2s" },
  modalButtons: { display: "flex", gap: 12, marginTop: 24 },
  cancelBtn: { flex: 1, padding: "16px", borderRadius: 16, border: "1px solid var(--border)", background: "rgba(255,255,255,0.03)", color: "#fff", fontWeight: "600", fontSize: 16, cursor: "pointer", transition: "all 0.2s" },
  sendBtn: { flex: 2, padding: "16px", borderRadius: 16, border: "none", background: "var(--primary)", color: "#000", fontWeight: "800", fontSize: 16, cursor: "pointer", transition: "all 0.2s", boxShadow: "0 4px 12px rgba(34,197,94,0.3)" },
};

export default WaiterPOS;
