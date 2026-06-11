import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import GlobalOrderAlert from "../components/GlobalOrderAlert";
import PizzaBuilderModal from "../components/ui/PizzaBuilderModal";
import { IconPizza, IconBurger, IconDrink, IconDish, IconUserOutline, IconClock, IconCash, IconCreditCard, IconSmartphone } from "../components/ui/Icons";

/**
 * WaiterPortal - Interfaz independiente para meseros.
 * Acceso mediante PIN. Sin barra lateral.
 * Diseño: Glassmorphism premium.
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};

const getCategoryIcon = (cat) => {
  const c = (cat || "").toLowerCase();
  if (c.includes('bebida') || c.includes('jugo')) return <IconDrink size={18} />;
  if (c.includes('pizza')) return <IconPizza size={18} />;
  if (c.includes('hamburguesa') || c.includes('burger')) return <IconBurger size={18} />;
  if (c.includes('postre') || c.includes('dulce') || c.includes('entrada') || c.includes('carne') || c.includes('asado') || c.includes('pasta') || c.includes('licor') || c.includes('trago')) return <IconDish size={18} />;
  return <IconDish size={18} />;
};

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconSearch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const IconCart = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
  </svg>
);

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const WaiterPortal = () => {
  const { restaurantId } = useParams();
  const navigate = useNavigate();
  
  const [restaurant, setRestaurant] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentStaff, setCurrentStaff] = useState(null);
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Constructor de pizzas (sabores / mitad y mitad / personalizada)
  const [pizzaBuilderProduct, setPizzaBuilderProduct] = useState(null);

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
        // Los sabores de pizza no son productos vendibles por sí solos:
        // solo se eligen dentro del constructor de pizzas.
        setProducts(prodData.filter(p => p.category !== "Sabores Pizza"));
      } catch (err) {
        toast.error("Restaurante no encontrado");
      } finally {
        setLoading(false);
      }
    };
    loadRestaurant();
    
    // Auto-login si ya hay sesión, si no, ir al portal unificado
    const savedStaff = sessionStorage.getItem("current_staff");
    if (savedStaff) {
      const parsed = JSON.parse(savedStaff);
      if (parsed.role === "Mesero" || parsed.role === "Cajero") {
        setCurrentStaff(parsed);
        setIsAuthenticated(true);
      } else {
        navigate(`/portal/${restaurantId}`);
      }
    } else {
      navigate(`/portal/${restaurantId}`);
    }
  }, [restaurantId, navigate]);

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
    // Productos configurables (pizza con sabores, mitad y mitad, etc.):
    // abrir el constructor en lugar de agregar directamente.
    if (product.modifiers_config) {
      setPizzaBuilderProduct(product);
      return;
    }
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
    toast.success(`${product.name} agregado`);
  };

  const addPizzaToCart = ({ product, finalPrice, optionsSummary, selectedOptions }) => {
    const cartItem = {
      ...product,
      price: finalPrice,
      quantity: 1,
      _optionsSummary: optionsSummary,
      _selectedOptions: selectedOptions,    // para descuento de inventario en el backend
      _customUnitPrice: finalPrice,         // precio final calculado por el modal
      // Clave única por configuración: la misma pizza con sabores distintos se apila aparte
      id: `${product.id}_${Date.now()}`,
      _originalProductId: product.id,       // product_id real para la API
    };
    setCart(prev => [...prev, cartItem]);
    toast.success(`${product.name} agregada`);
  };

  const handleSendOrder = async () => {
    if (!orderInfo.table_number) {
      toast.error("Mesa obligatoria");
      return;
    }

    const localStaff = JSON.parse(sessionStorage.getItem("current_staff") || "null");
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
          product_id: item._originalProductId || item.id,
          quantity: item.quantity,
          selected_options: item._selectedOptions || null,
          options_summary: item._optionsSummary || null,
          custom_unit_price: item._customUnitPrice || null,
        })),
        payments: orderInfo.payment_method !== "pending" ? [
          { payment_method: orderInfo.payment_method, amount: total }
        ] : []
      };
      await salesService.createPublic(saleData);
      toast.success("¡Comanda enviada a cocina!");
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
    return null; // Redirección manejada en el useEffect
  }

  return (
    <div style={styles.app}>
      <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.headerTop}>
           <h1 style={styles.brandTitle}>{restaurant?.name}</h1>
           <div style={styles.headerMeta}>
             <span style={styles.staffName}><IconUserOutline size={14} style={{ marginRight: 4 }} /> {currentStaff?.name}</span>
             <button onClick={() => { 
               setIsAuthenticated(false); 
               setCurrentStaff(null); 
               sessionStorage.removeItem("current_staff");
               navigate(`/portal/${restaurantId}`);
             }} style={styles.exitBtn}>Salir</button>
           </div>
        </div>
        <div style={styles.searchBox}>
          <span style={styles.searchIcon}><IconSearch /></span>
          <input 
            style={styles.searchInput} 
            placeholder="Buscar platos o bebidas del menú..." 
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
            <span style={{ marginRight: 6 }}>{getCategoryIcon(cat)}</span> {cat}
          </button>
        ))}
      </div>

      <div style={styles.grid}>
        {filteredProducts.map((p, idx) => (
          <motion.div 
            key={p.id} 
            initial={{ opacity: 0, y: 8 }} 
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
              <strong style={styles.pPrice}>
                {p.modifiers_config && <span style={styles.priceFrom}>desde </span>}
                {formatCurrency(p.price)}
              </strong>
            </div>
          </motion.div>
        ))}
      </div>
      </div>

      {cart.length > 0 && (
        <button style={styles.fab} onClick={() => setIsCartOpen(true)}>
          <div style={styles.fabLeft}>
            <div style={styles.fabBadge}>
              <IconCart />
              <span style={styles.badgeCount}>{cart.reduce((a,b) => a+b.quantity, 0)}</span>
            </div>
            <span>Ver Comanda</span>
          </div>
          <strong>{formatCurrency(cart.reduce((a,b) => a + (b.price * b.quantity), 0))}</strong>
        </button>
      )}

      {/* Cart & Checkout sheets */}
      <AnimatePresence>
        {isCartOpen && (
          <div style={styles.overlay} onClick={() => setIsCartOpen(false)}>
            <motion.div 
              initial={{ y: "100%" }} 
              animate={{ y: 0 }} 
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={styles.drawer} 
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.drawerHandle} />
              <div style={styles.drawerHeader}>
                <h2 style={styles.drawerTitle}>Comanda Activa</h2>
                <button onClick={() => setIsCartOpen(false)} style={styles.closeBtn}>
                  <IconClose />
                </button>
              </div>

              <div style={styles.drawerScroll}>
                {cart.map(item => (
                  <div key={item.id} style={styles.cartItem}>
                    <div>
                      <div style={styles.itemNameText}>{item.name}</div>
                      {item._optionsSummary && (
                        <small style={styles.itemOptionsText}>{item._optionsSummary}</small>
                      )}
                      <small style={styles.itemPriceText}>{formatCurrency(item.price)}</small>
                    </div>
                    <div style={styles.qtyBox}>
                      <button style={styles.qtyBtn} onClick={() => setCart(cart.map(i => i.id === item.id ? {...i, quantity: Math.max(1, i.quantity - 1)} : i))}>-</button>
                      <span style={styles.qtyVal}>{item.quantity}</span>
                      <button style={styles.qtyBtn} onClick={() => setCart(cart.map(i => i.id === item.id ? {...i, quantity: i.quantity + 1} : i))}>+</button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={styles.drawerFooter}>
                <div style={styles.summaryRow}>
                  <span>Total estimado</span>
                  <strong style={{ color: "var(--success)" }}>{formatCurrency(cart.reduce((a,b) => a + (b.price * b.quantity), 0))}</strong>
                </div>
                <motion.button 
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={styles.confirmBtn} 
                  onClick={() => {setIsCartOpen(false); setIsCheckoutOpen(true)}}
                >
                  Asignar Mesa
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCheckoutOpen && (
          <div style={styles.overlay} onClick={() => setIsCheckoutOpen(false)}>
            <motion.div 
              initial={{ scale: 0.95, y: 15, opacity: 0 }} 
              animate={{ scale: 1, y: 0, opacity: 1 }} 
              exit={{ scale: 0.95, y: 15, opacity: 0 }} 
              transition={{ duration: 0.25 }} 
              style={styles.modal} 
              onClick={e => e.stopPropagation()}
            >
               <div style={styles.modalHeader}>
                 <h3 style={styles.modalTitle}>Enviar Comanda</h3>
                 <button onClick={() => setIsCheckoutOpen(false)} style={styles.closeBtn}>
                   <IconClose />
                 </button>
               </div>
               
               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Seleccionar Mesa <span style={{color: "var(--danger)"}}>*</span></label>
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
                 <label style={styles.inputLabel}>Cliente / Identificador (Opcional)</label>
                 <input 
                   style={styles.textInput} 
                   placeholder="Ej: Mesa Familiar"
                   value={orderInfo.customer_name} 
                   onChange={e => setOrderInfo({...orderInfo, customer_name: e.target.value})} 
                 />
               </div>

               <div style={styles.inputGroup}>
                 <label style={styles.inputLabel}>Método de Pago inicial</label>
                 <div style={styles.paymentGrid}>
                   {[
                     { id: "pending", label: "Pendiente (Cobrar luego)", icon: <IconClock size={16}/>, color: "#D97706" },
                     { id: "cash", label: "Efectivo", icon: <IconCash size={16}/>, color: "#0D9488" },
                     { id: "card", label: "Tarjeta", icon: <IconCreditCard size={16}/>, color: "#2563EB" },
                     { id: "transfer", label: "Transferencia", icon: <IconSmartphone size={16}/>, color: "#8b5cf6" }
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
                 <label style={styles.inputLabel}>Notas Especiales (Cocina)</label>
                 <textarea 
                   style={styles.textArea} 
                   placeholder="Ej: Término medio, salsas aparte..."
                   value={orderInfo.notes} 
                   onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})} 
                 />
               </div>
               
               <div style={styles.modalButtons}>
                 <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.cancelBtn} onClick={() => setIsCheckoutOpen(false)}>Atrás</motion.button>
                 <motion.button 
                   whileHover={{ scale: 1.02 }} 
                   whileTap={{ scale: 0.98 }} 
                   style={styles.sendBtn} 
                   onClick={handleSendOrder} 
                   disabled={submitting}
                 >
                   {submitting ? "Enviando..." : "Confirmar Orden"}
                 </motion.button>
               </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
 
       {/* Constructor de pizzas (sabores / mitad y mitad / personalizada) */}
       <PizzaBuilderModal
         product={pizzaBuilderProduct}
         isOpen={!!pizzaBuilderProduct}
         onClose={() => setPizzaBuilderProduct(null)}
         onAddToCart={addPizzaToCart}
       />

       <GlobalOrderAlert restaurantId={parseInt(restaurantId)} />
    </div>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  app: { minHeight: "100vh", background: "var(--bg)", color: "var(--text)", padding: "16px", paddingBottom: "100px" },
  container: { width: "100%", maxWidth: 720, margin: "0 auto" },
  fullCenter: { display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" },
  loginContainer: { height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 20 },
  loginCard: { background: "var(--surface)", padding: 32, borderRadius: 30, width: "100%", maxWidth: 360, textAlign: "center", border: "1px solid var(--border)", boxShadow: "var(--shadow-lg)" },
  logoCircle: { width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg, var(--primary) 0%, #0B7D72 100%)", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: "900", color: "#fff" },
  loginTitle: { margin: 0, fontSize: 22, color: "var(--text)" },
  loginSub: { color: "var(--text-muted)", fontSize: 13, marginTop: 4, marginBottom: 24, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 },
  pinInput: { width: "100%", background: "var(--surface-muted)", border: "1px solid var(--border)", padding: 14, borderRadius: 16, color: "var(--text)", fontSize: 24, textAlign: "center", letterSpacing: 10, outline: "none", marginBottom: 20 },
  numpad: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 20 },
  numBtn: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", height: 54, borderRadius: 16, fontSize: 20, fontWeight: "600", cursor: "pointer" },
  loginBtn: { width: "100%", background: "var(--primary)", color: "#fff", border: "none", padding: 14, borderRadius: 16, fontWeight: "700", fontSize: 15, cursor: "pointer", boxShadow: "0 4px 12px rgba(13,148,136,0.2)" },
  
  header: { marginBottom: 20 },
  headerTop: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  brandTitle: { fontSize: 20, margin: 0, color: "var(--primary)", fontWeight: 800 },
  headerMeta: { display: "flex", alignItems: "center", gap: 12 },
  staffName: { fontSize: 13, color: "var(--text-muted)", fontWeight: "700" },
  exitBtn: { background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "6px 12px", borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: "pointer" },
  searchBox: { background: "var(--surface)", borderRadius: 16, border: "1px solid var(--border)", padding: "2px", display: "flex", alignItems: "center" },
  searchIcon: { display: "flex", color: "var(--text-muted)", marginLeft: 14 },
  searchInput: { background: "none", border: "none", padding: "12px", width: "100%", color: "var(--text)", outline: "none" },
  
  catNav: { display: "flex", gap: 10, overflowX: "auto", paddingBottom: 16, scrollbarWidth: "none" },
  catChip: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "10px 18px", borderRadius: 12, whiteSpace: "nowrap", fontSize: 13, fontWeight: 700, cursor: "pointer" },
  catChipActive: { background: "var(--primary-soft)", color: "var(--primary)", borderColor: "var(--primary)" },
  
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 14 },
  card: { background: "var(--surface)", borderRadius: 20, overflow: "hidden", border: "1px solid var(--border)", cursor: "pointer" },
  cardImg: { height: 100, background: "var(--surface-muted)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, borderBottom: "1px solid var(--border)", position: "relative" },
  priceFrom: { fontSize: 11, fontWeight: 600, color: "var(--text-muted)" },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  cardBody: { padding: 12 },
  pName: { fontSize: 14, margin: "0 0 6px 0", fontWeight: "700", color: "var(--text)" },
  pPrice: { color: "var(--success)", fontSize: 13, fontWeight: "800" },
  
  fab: {
    position: "fixed",
    bottom: 24, left: 16, right: 16,
    margin: "0 auto",
    width: "calc(100% - 32px)",
    maxWidth: 688,
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff", 
    border: "none", 
    padding: "16px 20px", 
    borderRadius: 20, 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    fontWeight: "800", 
    boxShadow: "0 12px 30px rgba(13,148,136,0.3)",
    cursor: "pointer",
    zIndex: 999
  },
  fabLeft: { display: "flex", alignItems: "center", gap: 12, fontSize: 15 },
  fabBadge: { 
    background: "rgba(255,255,255,0.2)", 
    color: "#fff", 
    borderRadius: 8, 
    display: "flex", 
    alignItems: "center", 
    justifyContent: "center", 
    padding: "6px 10px",
    gap: 6,
  },
  badgeCount: {
    fontWeight: "900",
    fontSize: 12,
  },
  
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 },
  drawer: { position: "fixed", bottom: 0, left: 0, right: 0, margin: "0 auto", width: "100%", maxWidth: 720, background: "var(--surface)", borderTopLeftRadius: 28, borderTopRightRadius: 28, border: "1px solid var(--border)", padding: 24, maxHeight: "80vh", display: "flex", flexDirection: "column", boxShadow: "0 -15px 40px rgba(0,0,0,0.4)" },
  drawerHandle: { width: 36, height: 4, background: "var(--border-strong)", borderRadius: 10, margin: "0 auto 16px" },
  drawerHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  drawerTitle: { fontSize: 18, fontWeight: "800", margin: 0, color: "var(--text)" },
  closeBtn: { background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--text-muted)", width: 34, height: 34, borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" },
  drawerScroll: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, paddingBottom: 16 },
  cartItem: { display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--bg-soft)", border: "1px solid var(--border)", padding: 12, borderRadius: 16 },
  itemNameText: { fontWeight: "700", fontSize: 14, color: "var(--text)" },
  itemOptionsText: { fontSize: 11, color: "var(--text-muted)", marginTop: 2, display: "block", lineHeight: 1.3 },
  itemPriceText: { fontSize: 12, color: "var(--text-muted)", marginTop: 2, display: "block" },
  qtyBox: { display: "flex", gap: 10, alignItems: "center", background: "var(--surface-muted)", padding: "4px 10px", borderRadius: 10, border: "1px solid var(--border)" },
  qtyBtn: { background: "none", border: "none", color: "var(--text)", fontSize: 16, fontWeight: "800", cursor: "pointer", padding: "0 4px" },
  qtyVal: { fontWeight: "900", minWidth: 16, textAlign: "center", fontSize: 13, color: "var(--text)" },
  drawerFooter: { paddingTop: 16, borderTop: "1px solid var(--border)" },
  summaryRow: { display: "flex", justifyContent: "space-between", fontSize: 16, marginBottom: 14, color: "var(--text)" },
  confirmBtn: { width: "100%", padding: 14, background: "var(--primary)", color: "#fff", borderRadius: 12, border: "none", fontWeight: "800", fontSize: 14, cursor: "pointer" },
  
  modal: { background: "var(--surface)", width: "90%", maxWidth: 440, borderRadius: 24, border: "1px solid var(--border)", padding: 24, boxShadow: "0 24px 60px rgba(0,0,0,0.5)", maxHeight: "85vh", overflowY: "auto", scrollbarWidth: "none", backdropFilter: "blur(20px)" },
  modalHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: "800", margin: 0, color: "var(--text)" },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 11, fontWeight: "700", color: "var(--text-muted)", marginBottom: 8, display: "block", textTransform: "uppercase", letterSpacing: "0.05em" },
  tableGrid: { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 },
  tableBtn: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-muted)", height: 38, borderRadius: 10, fontWeight: "700", fontSize: 14, cursor: "pointer", transition: "all 0.15s", display: "flex", alignItems: "center", justifyContent: "center" },
  tableBtnActive: { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff", boxShadow: "0 2px 8px rgba(13,148,136,0.2)" },
  textInput: { width: "100%", background: "var(--bg-soft)", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 14px", color: "var(--text)", outline: "none", fontSize: 14, transition: "border-color 0.2s", boxSizing: "border-box" },
  paymentGrid: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 },
  paymentBtn: { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "10px", borderRadius: 12, fontWeight: "600", fontSize: 12, cursor: "pointer", transition: "all 0.2s" },
  paymentBtnActive: { background: "var(--primary-soft)", color: "var(--primary)", borderColor: "var(--primary)", fontWeight: "800" },
  textArea: { width: "100%", background: "var(--bg-soft)", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 14px", color: "var(--text)", minHeight: 60, resize: "vertical", outline: "none", fontSize: 14, transition: "border-color 0.2s", boxSizing: "border-box", fontFamily: "inherit" },
  modalButtons: { display: "flex", gap: 10, marginTop: 20 },
  cancelBtn: { flex: 1, padding: "12px", borderRadius: 12, border: "1px solid var(--border)", background: "transparent", color: "var(--text-muted)", fontWeight: "600", fontSize: 14, cursor: "pointer" },
  sendBtn: { flex: 2, background: "var(--primary)", color: "#fff", border: "none", padding: "12px", borderRadius: 12, fontWeight: "800", fontSize: 14, cursor: "pointer", boxShadow: "0 2px 8px rgba(13,148,136,0.2)" }
};

export default WaiterPortal;
