import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import PizzaBuilderModal from "../components/ui/PizzaBuilderModal";
import { IconPizza, IconBurger, IconDrink, IconDish, IconClock, IconCash, IconCreditCard, IconSmartphone, IconChefHat } from "../components/ui/Icons";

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
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const IconCart = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
  </svg>
);

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const WaiterPOS = ({ isComponent = false }) => {
  const [products, setProducts] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  // Pizza builder
  const [pizzaBuilderProduct, setPizzaBuilderProduct] = useState(null);
  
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
      
      const visibleProducts = prodList.filter(p => p.category !== "Sabores Pizza");
      setRestaurant(rest);
      setProducts(visibleProducts);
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
    // Si la pizza tiene configuración de constructor, abrir el modal
    if (product.modifiers_config) {
      setPizzaBuilderProduct(product);
      return;
    }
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
    toast.success(`${product.name} agregado al pedido`, { duration: 1000 });
  };

  const addPizzaToCart = ({ product, finalPrice, optionsSummary, selectedOptions }) => {
    const cartItem = {
      ...product,
      price: finalPrice,
      quantity: 1,
      _optionsSummary: optionsSummary,
      _selectedOptions: selectedOptions,
      _customUnitPrice: finalPrice,
      id: `${product.id}_${Date.now()}`,
      _originalProductId: product.id,
    };
    setCart(prev => [...prev, cartItem]);
    toast.success(`${product.name} añadida al pedido`);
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

      await salesService.create(saleData);
      toast.success("¡Comanda enviada a cocina!");
      setCart([]);
      setOrderInfo({ table_number: "", customer_name: "", payment_method: "pending", notes: "" });
      setIsCheckoutOpen(false);
      setIsCartOpen(false);
    } catch (err) {
      // Surfacear el motivo real del backend (mesa ocupada, stock insuficiente, caja cerrada…)
      const detail =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        "Error al enviar comanda";
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div style={styles.container}>
      {/* Search & Header */}
      <div style={styles.topBar}>
        <div style={styles.searchWrapper}>
          <span style={styles.searchIcon}><IconSearch /></span>
          <input 
            style={styles.searchInput} 
            placeholder="Buscar plato o bebida en el menú..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Category Nav */}
      <div style={styles.catNav}>
        {categories.map(cat => (
          <motion.button 
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            style={{
              ...styles.catChip,
              ...(selectedCategory === cat ? styles.catChipActive : {})
            }}
          >
            <span style={styles.catIcon}>{getCategoryIcon(cat)}</span>
            {cat}
          </motion.button>
        ))}
      </div>

      {/* Product List */}
      {loading ? (
        <div style={styles.loadingState}>
          <span style={styles.spinner} />
          Cargando menú...
        </div>
      ) : filteredProducts.length === 0 ? (
        <div style={styles.emptyStateBox}>
          No se encontraron productos disponibles en esta categoría.
        </div>
      ) : (
        <div style={styles.mainGrid}>
          <AnimatePresence>
            {filteredProducts.map((product) => (
              <motion.div 
                key={product.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2 }}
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
                    <div style={styles.smallPlus}>Agregar</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Floating Action Button (Cart) */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.button 
            initial={{ y: 80, opacity: 0, x: "-50%" }}
            animate={{ y: 0, opacity: 1, x: "-50%" }}
            exit={{ y: 80, opacity: 0, x: "-50%" }}
            style={styles.fab}
            onClick={() => setIsCartOpen(true)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div style={styles.fabLeft}>
              <div style={styles.fabBadge}>
                <IconCart />
                <span style={styles.badgeCount}>{cart.reduce((a,b) => a + b.quantity, 0)}</span>
              </div>
              <span>Ver Comanda</span>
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
                <h2 style={styles.drawerTitle}>Comanda Activa</h2>
                <button style={styles.closeBtn} onClick={() => setIsCartOpen(false)}>
                  <IconClose />
                </button>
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
                        {item.image_url ? <img src={item.image_url} style={styles.miniImg} /> : <span>{getCategoryIcon(item.category)}</span>}
                      </div>
                      <div style={styles.itemText}>
                        <div style={styles.itemNameText}>{item.name}</div>
                          {item._optionsSummary && (
                            <div style={{ fontSize: 12, color: "#0D9488", fontWeight: 600, marginTop: 4, background: "rgba(13,148,136,0.1)", padding: "4px 8px", borderRadius: 6, display: "inline-flex", alignItems: "center" }}>
                              <IconPizza size={14} color="#0D9488" style={{ marginRight: 6 }} />
                              {item._optionsSummary}
                            </div>
                          )}
                        <div style={styles.itemPriceText}>{formatCurrency(item.price)}</div>
                      </div>
                    </div>
                    <div style={styles.itemActions}>
                      <div style={styles.qtyBox}>
                        <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, -1)}>−</button>
                        <span style={styles.qtyVal}>{item.quantity}</span>
                        <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, 1)}>+</button>
                      </div>
                      <button style={styles.trashBtn} onClick={() => removeFromCart(item.id)}>
                        <IconTrash />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div style={styles.drawerFooter}>
                <div style={styles.summaryRow}>
                  <span>Total estimado</span>
                  <strong style={{ color: "var(--success)" }}>{formatCurrency(total)}</strong>
                </div>
                <motion.button 
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={styles.mainActionBtn} 
                  onClick={() => { setIsCartOpen(false); setIsCheckoutOpen(true); }}
                >
                  Asignar Mesa y Enviar
                </motion.button>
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
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={styles.modal} 
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.modalHeader}>
                <h2 style={styles.modalTitle}>Enviar Comanda</h2>
                <button style={styles.closeBtn} onClick={() => setIsCheckoutOpen(false)}>
                  <IconClose />
                </button>
              </div>
              
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>Seleccionar Mesa <span style={{color: "var(--danger)"}}>*</span></label>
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
                  placeholder="Ej. Mesa Familiar / Juan"
                  value={orderInfo.customer_name}
                  onChange={e => setOrderInfo({...orderInfo, customer_name: e.target.value})}
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>Método de Pago inicial</label>
                <div style={styles.paymentGrid}>
                  {[
                    { id: "pending", label: "Cobrar después", icon: <IconClock size={14} />, color: "#D97706" },
                    { id: "cash", label: "Efectivo", icon: <IconCash size={14} />, color: "#0D9488" },
                    { id: "card", label: "Tarjeta", icon: <IconCreditCard size={14} />, color: "#2563EB" },
                    { id: "transfer", label: "Transferencia", icon: <IconSmartphone size={14} />, color: "#8b5cf6" }
                  ].map(method => (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      key={method.id}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                        ...styles.paymentBtn,
                        ...(orderInfo.payment_method === method.id ? { ...styles.paymentBtnActive, borderColor: method.color, color: method.color } : {})
                      }}
                      onClick={() => setOrderInfo({...orderInfo, payment_method: method.id})}
                    >
                      {method.icon}{method.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.inputLabel}>Notas para la cocina</label>
                <textarea
                  style={styles.areaInput}
                  placeholder="Ej. Término 3/4, sin cebolla, hielo aparte..."
                  value={orderInfo.notes}
                  onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})}
                />
              </div>

              <div style={styles.modalButtons}>
                <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }} 
                  style={styles.cancelBtn} 
                  onClick={() => setIsCheckoutOpen(false)}
                >
                  Atrás
                </motion.button>
                <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }}
                  style={{...styles.sendBtn, opacity: submitting ? 0.7 : 1}} 
                  onClick={handleSendOrder}
                  disabled={submitting}
                >
                  {submitting ? "Enviando..." : (<><IconChefHat size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />Enviar a cocina</>)}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  // ── Pizza Builder Modal (mesero) ──────────────────────────────────────────
  const pizzaModal = (
    <PizzaBuilderModal
      product={pizzaBuilderProduct}
      isOpen={!!pizzaBuilderProduct}
      onClose={() => setPizzaBuilderProduct(null)}
      onAddToCart={addPizzaToCart}
    />
  );

  if (isComponent) return <>{content}{pizzaModal}</>;

  return (
    <Layout>
      {content}
      {pizzaModal}
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  container: {
    maxWidth: 900,
    margin: "0 auto",
    paddingBottom: 110,
    paddingTop: 10,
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
    borderRadius: 16,
    border: "1px solid var(--border)",
    padding: "2px",
  },
  searchIcon: {
    display: "flex",
    alignItems: "center",
    color: "var(--text-muted)",
    marginLeft: 14,
  },
  searchInput: {
    flex: 1,
    background: "none",
    border: "none",
    padding: "12px",
    color: "var(--text)",
    fontSize: 15,
    outline: "none",
  },
  catNav: {
    display: "flex",
    gap: 10,
    overflowX: "auto",
    paddingBottom: 16,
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
    fontSize: 13,
    fontWeight: "700",
    transition: "all 0.2s",
  },
  catChipActive: {
    background: "var(--primary-soft)",
    color: "var(--primary)",
    borderColor: "var(--primary)",
  },
  catIcon: { fontSize: 16 },
  mainGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: 16,
  },
  card: {
    background: "var(--surface)",
    borderRadius: 20,
    border: "1px solid var(--border)",
    overflow: "hidden",
    cursor: "pointer",
    boxShadow: "var(--shadow-sm)",
    transition: "transform 0.15s",
  },
  imageBox: {
    height: 110,
    background: "rgba(255,255,255,0.01)",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderBottom: "1px solid var(--border)",
  },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  imgPlaceholder: { fontSize: 34 },
  addBadge: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 24,
    height: 24,
    background: "var(--primary)",
    color: "#fff",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "800",
    fontSize: 16,
    boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
  },
  cardInfo: { padding: 12 },
  prodName: { fontSize: 14, fontWeight: "700", margin: "0 0 8px 0", height: 36, overflow: "hidden", color: "var(--text)" },
  cardFooter: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  prodPrice: { fontWeight: "800", color: "var(--primary)", fontSize: 13 },
  smallPlus: { fontSize: 10, color: "var(--text-muted)", fontWeight: "700", background: "rgba(255,255,255,0.03)", padding: "3px 8px", borderRadius: 6 },

  loadingState: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    padding: 60,
    color: "var(--text-muted)",
  },
  spinner: {
    width: 20,
    height: 20,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  emptyStateBox: {
    padding: 40,
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 14,
    background: "rgba(255,255,255,0.01)",
    border: "1px dashed var(--border)",
    borderRadius: 16,
  },

  fab: {
    position: "fixed",
    bottom: 24,
    left: "50%",
    width: "calc(100% - 32px)",
    maxWidth: 480,
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    borderRadius: 20,
    padding: "16px 20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    border: "none",
    color: "#fff",
    boxShadow: "0 12px 30px rgba(13,148,136,0.3)",
    cursor: "pointer",
    zIndex: 100,
  },
  fabLeft: { display: "flex", alignItems: "center", gap: 12, fontWeight: "700", fontSize: 15 },
  fabBadge: { 
    background: "rgba(255,255,255,0.2)", 
    color: "#fff", 
    borderRadius: 8, 
    display: "flex", 
    alignItems: "center", 
    justifyContent: "center", 
    padding: "6px 10px",
    gap: 6,
    position: "relative",
  },
  badgeCount: {
    fontWeight: "900",
    fontSize: 12,
  },
  fabPrice: { fontSize: 16, fontWeight: "800" },

  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)", zIndex: 1000 },
  drawer: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    background: "var(--surface)",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    border: "1px solid var(--border)",
    borderBottom: "none",
    padding: 24,
    maxHeight: "80vh",
    zIndex: 1001,
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 -15px 40px rgba(0,0,0,0.4)",
    backdropFilter: "blur(20px)",
  },
  drawerHandle: { width: 36, height: 4, background: "rgba(255,255,255,0.1)", borderRadius: 10, margin: "0 auto 16px" },
  drawerHeader: { display: "flex", justifySelf: "stretch", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  drawerTitle: { fontSize: 20, fontWeight: "800", margin: 0, color: "var(--text)" },
  closeBtn: { background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", color: "var(--text-muted)", width: 34, height: 34, borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" },
  drawerScroll: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, paddingBottom: 16 },
  cartItem: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, background: "var(--bg-soft)", border: "1px solid var(--border)", borderRadius: 16 },
  itemMeta: { display: "flex", gap: 12, alignItems: "center" },
  itemImgMini: { width: 40, height: 40, borderRadius: 10, background: "rgba(255,255,255,0.02)", border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", fontSize: 20 },
  miniImg: { width: "100%", height: "100%", objectFit: "cover" },
  itemNameText: { fontWeight: "700", fontSize: 14, color: "var(--text)" },
  itemPriceText: { fontSize: 12, color: "var(--text-muted)", marginTop: 2 },
  itemActions: { display: "flex", gap: 10, alignItems: "center" },
  qtyBox: { display: "flex", gap: 10, alignItems: "center", background: "rgba(0,0,0,0.15)", padding: "4px 10px", borderRadius: 10, border: "1px solid var(--border)" },
  qtyBtn: { background: "none", border: "none", color: "var(--text)", fontSize: 16, fontWeight: "800", cursor: "pointer", padding: "0 4px" },
  qtyVal: { fontWeight: "900", minWidth: 16, textAlign: "center", fontSize: 13, color: "var(--text)" },
  trashBtn: { background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" },
  drawerFooter: { paddingTop: 16, borderTop: "1px solid var(--border)" },
  summaryRow: { display: "flex", justifyContent: "space-between", fontSize: 16, marginBottom: 14, color: "var(--text)" },
  mainActionBtn: { width: "100%", padding: 14, background: "var(--primary)", color: "#fff", borderRadius: 12, border: "none", fontWeight: "800", fontSize: 14, cursor: "pointer" },

  modal: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "90%",
    maxWidth: 440,
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px solid var(--border)",
    padding: 24,
    zIndex: 1002,
    boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
    maxHeight: "85vh",
    overflowY: "auto",
    scrollbarWidth: "none",
    backdropFilter: "blur(20px)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", margin: 0, color: "var(--text)" },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 11, fontWeight: "700", color: "var(--text-muted)", marginBottom: 8, display: "block", textTransform: "uppercase", letterSpacing: "0.05em" },
  tablePicker: { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 },
  tableCircle: { 
    height: 38, borderRadius: 10, border: "1px solid var(--border)", 
    background: "rgba(255,255,255,0.01)", color: "var(--text-muted)", fontWeight: "700", fontSize: 14,
    cursor: "pointer", transition: "all 0.15s", display: "flex", alignItems: "center", justifyContent: "center"
  },
  tableCircleActive: { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff", boxShadow: "0 2px 8px rgba(13,148,136,0.2)" },
  textInput: { width: "100%", padding: "12px 14px", borderRadius: 12, background: "var(--bg-soft)", border: "1px solid var(--border)", color: "var(--text)", outline: "none", fontSize: 14, transition: "border-color 0.2s", boxSizing: "border-box" },
  paymentGrid: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 },
  paymentBtn: { background: "rgba(255,255,255,0.01)", border: "1px solid var(--border)", color: "var(--text-muted)", padding: "10px", borderRadius: 12, fontWeight: "600", fontSize: 12, cursor: "pointer", transition: "all 0.2s" },
  paymentBtnActive: { background: "rgba(255,255,255,0.05)", fontWeight: "800" },
  areaInput: { width: "100%", padding: "12px 14px", borderRadius: 12, background: "var(--bg-soft)", border: "1px solid var(--border)", color: "var(--text)", minHeight: 60, outline: "none", resize: "vertical", fontSize: 14, transition: "border-color 0.2s", boxSizing: "border-box", fontFamily: "inherit" },
  modalButtons: { display: "flex", gap: 10, marginTop: 20 },
  cancelBtn: { flex: 1, padding: "12px", borderRadius: 12, border: "1px solid var(--border)", background: "transparent", color: "var(--text-muted)", fontWeight: "600", fontSize: 14, cursor: "pointer" },
  sendBtn: { flex: 2, padding: "12px", borderRadius: 12, border: "none", background: "var(--primary)", color: "#fff", fontWeight: "800", fontSize: 14, cursor: "pointer", boxShadow: "0 2px 8px rgba(13,148,136,0.2)" },
};

export default WaiterPOS;
