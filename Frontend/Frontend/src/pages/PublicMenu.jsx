import { useEffect, useState, useMemo } from "react";
import { useParams } from "react-router-dom";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import ToastContainer from "../components/ui/ToastContainer";

/**
 * PublicMenu.jsx - Rediseño Premium Mobile-First
 * Estilo Rivelys: Elegante, dinámico y con soporte para imágenes.
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(val || 0);
};

const PublicMenu = () => {
  const { restaurantId } = useParams();
  const [products, setProducts] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [orderLoading, setOrderLoading] = useState(false);
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  
  const [successOrder, setSuccessOrder] = useState(null);
  
  const [orderInfo, setOrderInfo] = useState({
    sale_type: "onsite", 
    payment_method: "cash",
    table_number: "",
    customer_name: "",
    customer_phone: "",
    delivery_address: "",
    notes: ""
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [rest, prodList] = await Promise.all([
        restaurantService.getByIdPublic(restaurantId),
        productsService.getAllPublic(restaurantId)
      ]);
      setRestaurant(rest);
      setProducts(prodList);
    } catch (err) {
      toast.error("No se pudo cargar el menú.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (restaurantId) loadData();
    window.scrollTo(0, 0);
  }, [restaurantId]);

  const categories = useMemo(() => {
    const cats = ["Todos", ...new Set(products.map(p => p.category).filter(Boolean))];
    return cats;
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
        return prev.map(item => item.id === product.id 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
    toast.success(`${product.name} añadido`);
  };

  const updateQuantity = (productId, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id === productId) {
        const newQty = Math.max(0, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }).filter(item => item.quantity > 0));
  };

  const total = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  const handleSendOrder = async () => {
    if (!orderInfo.customer_name || !orderInfo.customer_phone) {
      toast.error("Tu nombre y teléfono son obligatorios");
      return;
    }
    
    if (orderInfo.sale_type === "delivery" && !orderInfo.delivery_address) {
      toast.error("Por favor, danos a dónde enviamos tu pedido");
      return;
    }

    try {
      setOrderLoading(true);
      const saleData = {
        restaurant_id: Number(restaurantId),
        sale_type: orderInfo.sale_type,
        table_number: orderInfo.sale_type === "onsite" ? (orderInfo.table_number || "Cliente") : null,
        customer_name: orderInfo.customer_name,
        customer_phone: orderInfo.customer_phone,
        delivery_address: orderInfo.sale_type === "delivery" ? orderInfo.delivery_address : null,
        notes: orderInfo.notes,
        items: cart.map(item => ({
          product_id: item.id,
          quantity: item.quantity
        })),
        payments: [
          {
            payment_method: orderInfo.payment_method,
            amount: total
          }
        ]
      };

      const result = await salesService.createPublic(saleData);
      setSuccessOrder(result);
      setCart([]);
      setIsCheckoutOpen(false);
      setIsCartOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast.error("Hubo un error al procesar tu pedido.");
    } finally {
      setOrderLoading(false);
    }
  };

  if (successOrder) {
    return (
      <div style={styles.successContainer}>
        <div style={styles.successCard}>
          <div style={styles.successIconWrapper}>
            <span style={styles.successIcon}>✨</span>
          </div>
          <h1 style={styles.successTitle}>¡Pedido Recibido!</h1>
          <p style={styles.successText}>Tu orden está en camino a la cocina.</p>
          
          <div style={styles.orderTicket}>
            <div style={styles.ticketLabel}>ORDEN #</div>
            <div style={styles.ticketValue}>{successOrder.invoice_number}</div>
          </div>

          <div style={styles.orderSummary}>
            <div style={styles.summaryRow}>
              <span>Para:</span>
              <strong>{successOrder.customer_name}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Servicio:</span>
              <strong>
                {successOrder.sale_type === 'onsite' ? 'Comer aquí' : 
                 successOrder.sale_type === 'pickup' ? 'Recoger' : 'Domicilio'}
              </strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Total:</span>
              <strong style={{color: 'var(--primary)', fontSize: '1.2rem'}}>{formatCurrency(successOrder.total)}</strong>
            </div>
          </div>

          <button style={styles.primaryBtn} onClick={() => setSuccessOrder(null)}>
            Seguir Comprando
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Header con Logo */}
      <header style={styles.hero}>
        <div style={styles.heroBackground} />
        <div style={styles.heroContent}>
          <div style={styles.logoContainer}>
            {restaurant?.logo_url ? (
              <img src={restaurant.logo_url} alt="Logo" style={styles.logoImg} />
            ) : (
              <div style={styles.logoPlaceholder}>{restaurant?.name?.charAt(0) || "R"}</div>
            )}
          </div>
          <h1 style={styles.restaurantName}>{restaurant?.name || "Cargando..."}</h1>
          <p style={styles.restaurantMeta}>
            {restaurant?.address ? `📍 ${restaurant.address}` : "Calidad y Sabor en cada bocado"}
          </p>
          <div style={styles.statusBadge}>ABIERTOS AHORA</div>
        </div>
      </header>

      {/* Buscador y Categorías */}
      <div style={styles.stickyHeader}>
        <div style={styles.searchContainer}>
          <div style={styles.searchBox}>
            <span style={styles.searchIcon}>🔍</span>
            <input 
              type="text" 
              placeholder="Busca tu plato favorito..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={styles.searchInput}
            />
          </div>
        </div>
        <div style={styles.categoryNav}>
          {categories.map(cat => (
            <button 
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              style={{
                ...styles.catChip,
                ...(selectedCategory === cat ? styles.catChipActive : {})
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Productos */}
      <main style={styles.main}>
        {loading ? (
          <div style={styles.loadingWrapper}>
            <div style={styles.loader} />
            <p>Preparando el menú...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={styles.statusMsg}>No encontramos platos con ese nombre.</div>
        ) : (
          <div style={styles.productGrid}>
            {filteredProducts.map(product => (
              <div key={product.id} style={styles.productCard} onClick={() => addToCart(product)}>
                <div style={styles.cardImage}>
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} style={styles.productImg} />
                  ) : (
                    <div style={styles.productPlaceholder}>
                      {product.category?.toLowerCase().includes('bebida') ? '🥤' : '🍽️'}
                    </div>
                  )}
                  <div style={styles.addOverlay}>
                    <span style={styles.addIcon}>+</span>
                  </div>
                </div>
                <div style={styles.cardBody}>
                  <h3 style={styles.productTitle}>{product.name}</h3>
                  <p style={styles.productDescription}>{product.description || "Ingredientes frescos y sabor inigualable."}</p>
                  <div style={styles.priceRow}>
                    <span style={styles.priceTag}>{formatCurrency(product.price)}</span>
                    <button style={styles.addBtnSmall}>Añadir</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Barra de Carrito Flotante */}
      {cart.length > 0 && !isCartOpen && !isCheckoutOpen && (
        <div style={styles.cartBarWrapper}>
          <button style={styles.cartBar} onClick={() => setIsCartOpen(true)}>
            <div style={styles.cartInfo}>
              <div style={styles.cartBadge}>{cart.reduce((a, b) => a + b.quantity, 0)}</div>
              <span style={styles.cartLabel}>Ver mi pedido</span>
            </div>
            <strong style={styles.cartTotal}>{formatCurrency(total)}</strong>
          </button>
        </div>
      )}

      {/* Modal Carrito */}
      {isCartOpen && (
        <div style={styles.modalBackdrop} onClick={() => setIsCartOpen(false)}>
          <div style={styles.bottomSheet} onClick={e => e.stopPropagation()}>
            <div style={styles.sheetHandle} />
            <div style={styles.sheetHeader}>
              <h2 style={styles.sheetTitle}>Mi Carrito</h2>
              <button style={styles.closeBtn} onClick={() => setIsCartOpen(false)}>✕</button>
            </div>
            
            <div style={styles.cartItemsScroll}>
              {cart.map(item => (
                <div key={item.id} style={styles.cartItem}>
                  <div style={styles.cartItemImg}>
                    {item.image_url ? <img src={item.image_url} alt={item.name} style={styles.itemImg} /> : <span>🍴</span>}
                  </div>
                  <div style={styles.cartItemText}>
                    <span style={styles.itemName}>{item.name}</span>
                    <span style={styles.itemPrice}>{formatCurrency(item.price)}</span>
                  </div>
                  <div style={styles.qtyControl}>
                    <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, -1)}>−</button>
                    <span style={styles.qtyVal}>{item.quantity}</span>
                    <button style={styles.qtyBtn} onClick={() => updateQuantity(item.id, 1)}>+</button>
                  </div>
                </div>
              ))}
            </div>

            <div style={styles.sheetFooter}>
              <div style={styles.subtotalRow}>
                <span>Total</span>
                <strong style={styles.totalValue}>{formatCurrency(total)}</strong>
              </div>
              <button style={styles.primaryActionBtn} onClick={() => { setIsCartOpen(false); setIsCheckoutOpen(true); }}>
                Continuar al pago
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Checkout */}
      {isCheckoutOpen && (
        <div style={styles.modalBackdrop} onClick={() => setIsCheckoutOpen(false)}>
          <div style={styles.fullSheet} onClick={e => e.stopPropagation()}>
            <div style={styles.sheetHandle} />
            <div style={styles.sheetHeader}>
              <h2 style={styles.sheetTitle}>Finalizar Pedido</h2>
              <button style={styles.closeBtn} onClick={() => setIsCheckoutOpen(false)}>✕</button>
            </div>

            <div style={styles.formContent}>
              <div style={styles.formSection}>
                <label style={styles.inputLabel}>¿Dónde comerás?</label>
                <div style={styles.typeSelector}>
                  {[
                    {id: 'onsite', icon: '🏠', label: 'Aquí'},
                    {id: 'pickup', icon: '🥡', label: 'Para llevar'},
                    {id: 'delivery', icon: '🛵', label: 'Domicilio'}
                  ].map(type => (
                    <button 
                      key={type.id}
                      style={{...styles.typeChip, ...(orderInfo.sale_type === type.id ? styles.typeChipActive : {})}}
                      onClick={() => setOrderInfo({...orderInfo, sale_type: type.id})}
                    >
                      <span style={styles.typeIcon}>{type.icon}</span>
                      <span>{type.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={styles.inputWrap}>
                <label style={styles.inputLabel}>Nombre Completo</label>
                <input 
                  style={styles.input} 
                  placeholder="¿A quién buscamos?"
                  value={orderInfo.customer_name}
                  onChange={e => setOrderInfo({...orderInfo, customer_name: e.target.value})}
                />
              </div>

              <div style={styles.inputWrap}>
                <label style={styles.inputLabel}>Teléfono / WhatsApp</label>
                <input 
                  style={styles.input} 
                  placeholder="Ej: 300 123 4567"
                  value={orderInfo.customer_phone}
                  onChange={e => setOrderInfo({...orderInfo, customer_phone: e.target.value})}
                />
              </div>

              {orderInfo.sale_type === 'onsite' && (
                <div style={styles.inputWrap}>
                  <label style={styles.inputLabel}>Número de Mesa</label>
                  <input 
                    style={styles.input} 
                    placeholder="Mesa #"
                    value={orderInfo.table_number}
                    onChange={e => setOrderInfo({...orderInfo, table_number: e.target.value})}
                  />
                </div>
              )}

              {orderInfo.sale_type === 'delivery' && (
                <div style={styles.inputWrap}>
                  <label style={styles.inputLabel}>Dirección de Entrega</label>
                  <input 
                    style={styles.input} 
                    placeholder="Calle, Carrera, Barrio..."
                    value={orderInfo.delivery_address}
                    onChange={e => setOrderInfo({...orderInfo, delivery_address: e.target.value})}
                  />
                </div>
              )}

              <div style={styles.inputWrap}>
                <label style={styles.inputLabel}>Método de Pago</label>
                <div style={styles.paymentSelect}>
                  <select 
                    style={styles.select}
                    value={orderInfo.payment_method}
                    onChange={e => setOrderInfo({...orderInfo, payment_method: e.target.value})}
                  >
                    <option value="cash">💵 Efectivo</option>
                    <option value="transfer">📲 Transferencia</option>
                    <option value="card">💳 Tarjeta (Datáfono)</option>
                  </select>
                </div>
              </div>

              <div style={styles.inputWrap}>
                <label style={styles.inputLabel}>Notas (Opcional)</label>
                <textarea 
                  style={styles.textarea} 
                  placeholder="¿Alguna instrucción especial?"
                  value={orderInfo.notes}
                  onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})}
                />
              </div>
            </div>

            <div style={styles.sheetFooter}>
              <button 
                style={{...styles.primaryActionBtn, background: '#10b981', opacity: orderLoading ? 0.7 : 1}} 
                onClick={handleSendOrder}
                disabled={orderLoading}
              >
                {orderLoading ? "Procesando..." : `Confirmar Orden - ${formatCurrency(total)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
};

const styles = {
  page: { 
    minHeight: '100vh', 
    backgroundColor: '#f8fafc', 
    color: '#1e293b', 
    fontFamily: '"Outfit", sans-serif',
    overflowX: 'hidden'
  },
  
  // Hero Section
  hero: { 
    position: 'relative', 
    padding: '60px 20px 40px',
    backgroundColor: '#0f172a',
    textAlign: 'center',
    color: '#fff',
    overflow: 'hidden'
  },
  heroBackground: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    background: 'radial-gradient(circle at top right, #1e293b, #0f172a)',
    opacity: 0.8
  },
  heroContent: { position: 'relative', zIndex: 1 },
  logoContainer: {
    width: '100px',
    height: '100px',
    margin: '0 auto 20px',
    borderRadius: '24px',
    background: '#fff',
    padding: '5px',
    boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  logoImg: { width: '100%', height: '100%', objectFit: 'cover' },
  logoPlaceholder: { fontSize: '40px', fontWeight: 'bold', color: '#0f172a' },
  restaurantName: { fontSize: '32px', fontWeight: '800', margin: '0 0 8px 0', letterSpacing: '-1px' },
  restaurantMeta: { fontSize: '15px', color: '#94a3b8', marginBottom: '15px' },
  statusBadge: {
    display: 'inline-block',
    padding: '6px 16px',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    color: '#10b981',
    borderRadius: '99px',
    fontSize: '12px',
    fontWeight: '700',
    border: '1px solid #10b981'
  },

  // Search & Filters
  stickyHeader: {
    position: 'sticky',
    top: 0,
    backgroundColor: 'rgba(255,255,255,0.8)',
    backdropFilter: 'blur(12px)',
    zIndex: 100,
    padding: '15px 0',
    borderBottom: '1px solid #e2e8f0'
  },
  searchContainer: { padding: '0 20px', marginBottom: '15px' },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: '16px',
    padding: '0 16px',
    border: '1px solid #e2e8f0'
  },
  searchIcon: { fontSize: '18px', marginRight: '10px' },
  searchInput: {
    flex: 1,
    padding: '14px 0',
    border: 'none',
    backgroundColor: 'transparent',
    fontSize: '16px',
    outline: 'none',
    color: '#1e293b'
  },
  categoryNav: {
    display: 'flex',
    overflowX: 'auto',
    gap: '10px',
    padding: '0 20px',
    scrollbarWidth: 'none',
    msOverflowStyle: 'none'
  },
  catChip: {
    padding: '10px 24px',
    borderRadius: '14px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#fff',
    color: '#64748b',
    fontSize: '14px',
    fontWeight: '700',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    transition: 'all 0.2s ease'
  },
  catChipActive: {
    backgroundColor: '#0f172a',
    color: '#fff',
    borderColor: '#0f172a',
    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
  },

  // Product Grid
  main: { maxWidth: '1200px', margin: '0 auto', padding: '20px 20px 140px' },
  productGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
    gap: '20px'
  },
  productCard: {
    backgroundColor: '#fff',
    borderRadius: '24px',
    overflow: 'hidden',
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
    border: '1px solid #f1f5f9',
    cursor: 'pointer',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
  },
  cardImage: {
    position: 'relative',
    height: '160px',
    backgroundColor: '#f8fafc',
    overflow: 'hidden'
  },
  productImg: { width: '100%', height: '100%', objectFit: 'cover' },
  productPlaceholder: {
    width: '100%', height: '100%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '60px'
  },
  addOverlay: {
    position: 'absolute',
    bottom: '12px', right: '12px',
    width: '36px', height: '36px',
    backgroundColor: '#0f172a',
    borderRadius: '12px',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: '#fff', opacity: 0.9
  },
  addIcon: { fontSize: '24px', fontWeight: 'bold' },
  cardBody: { padding: '16px' },
  productTitle: { fontSize: '16px', fontWeight: '800', margin: '0 0 6px 0', color: '#0f172a' },
  productDescription: { 
    fontSize: '13px', 
    color: '#64748b', 
    margin: '0 0 16px 0', 
    lineHeight: '1.4',
    height: '36px',
    overflow: 'hidden',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical'
  },
  priceRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  priceTag: { fontSize: '18px', fontWeight: '900', color: '#0f172a' },
  addBtnSmall: {
    padding: '6px 12px',
    backgroundColor: '#f1f5f9',
    border: 'none',
    borderRadius: '8px',
    fontSize: '12px',
    fontWeight: '700',
    color: '#0f172a'
  },

  // Floating Cart Bar
  cartBarWrapper: {
    position: 'fixed',
    bottom: '30px', left: '50%',
    transform: 'translateX(-50%)',
    width: 'calc(100% - 40px)',
    maxWidth: '500px',
    zIndex: 1000
  },
  cartBar: {
    width: '100%',
    backgroundColor: '#0f172a',
    borderRadius: '24px',
    padding: '18px 24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    border: 'none',
    color: '#fff',
    boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
    cursor: 'pointer'
  },
  cartInfo: { display: 'flex', alignItems: 'center', gap: '15px' },
  cartBadge: { 
    backgroundColor: '#3b82f6', 
    color: '#fff', 
    minWidth: '24px', height: '24px', 
    borderRadius: '8px', 
    display: 'flex', alignItems: 'center', justifyContent: 'center', 
    fontSize: '14px', fontWeight: '900' 
  },
  cartLabel: { fontWeight: '700', fontSize: '16px' },
  cartTotal: { fontSize: '18px', fontWeight: '800' },

  // Modals & Sheets
  modalBackdrop: {
    position: 'fixed', inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    backdropFilter: 'blur(8px)',
    zIndex: 2000,
    display: 'flex', alignItems: 'flex-end'
  },
  bottomSheet: {
    width: '100%',
    backgroundColor: '#fff',
    borderTopLeftRadius: '32px', borderTopRightRadius: '32px',
    padding: '24px',
    maxHeight: '85vh',
    display: 'flex', flexDirection: 'column',
    boxShadow: '0 -10px 40px rgba(0,0,0,0.1)'
  },
  fullSheet: {
    width: '100%',
    backgroundColor: '#fff',
    borderTopLeftRadius: '32px', borderTopRightRadius: '32px',
    padding: '24px',
    height: '94vh',
    display: 'flex', flexDirection: 'column'
  },
  sheetHandle: { width: '40px', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '10px', margin: '0 auto 20px' },
  sheetHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' },
  sheetTitle: { margin: 0, fontSize: '24px', fontWeight: '900', color: '#0f172a' },
  closeBtn: { border: 'none', backgroundColor: '#f1f5f9', width: '40px', height: '40px', borderRadius: '14px', cursor: 'pointer', fontSize: '18px' },
  
  cartItemsScroll: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '20px' },
  cartItem: { 
    display: 'flex', alignItems: 'center', gap: '15px',
    padding: '12px', backgroundColor: '#f8fafc', borderRadius: '20px' 
  },
  cartItemImg: { 
    width: '60px', height: '60px', borderRadius: '12px', 
    backgroundColor: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', border: '1px solid #e2e8f0'
  },
  itemImg: { width: '100%', height: '100%', objectFit: 'cover' },
  cartItemText: { flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' },
  itemName: { fontWeight: '800', fontSize: '15px', color: '#0f172a' },
  itemPrice: { color: '#64748b', fontSize: '13px', fontWeight: '700' },
  qtyControl: { 
    display: 'flex', alignItems: 'center', gap: '12px', 
    backgroundColor: '#fff', padding: '8px 14px', borderRadius: '14px', border: '1px solid #e2e8f0' 
  },
  qtyBtn: { border: 'none', background: 'none', fontSize: '18px', fontWeight: 'bold', cursor: 'pointer', color: '#0f172a' },
  qtyVal: { fontWeight: '900', fontSize: '16px', minWidth: '24px', textAlign: 'center' },

  sheetFooter: { paddingTop: '24px', borderTop: '1px solid #f1f5f9' },
  subtotalRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' },
  totalValue: { fontSize: '24px', fontWeight: '900', color: '#0f172a' },
  primaryActionBtn: { 
    width: '100%', padding: '20px', borderRadius: '20px', 
    border: 'none', backgroundColor: '#0f172a', color: '#fff', 
    fontSize: '18px', fontWeight: '800', cursor: 'pointer', 
    boxShadow: '0 10px 20px rgba(0,0,0,0.1)' 
  },

  // Checkout Form
  formContent: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '24px', paddingBottom: '20px' },
  formSection: { display: 'flex', flexDirection: 'column', gap: '12px' },
  inputLabel: { fontSize: '14px', fontWeight: '800', color: '#64748b', marginBottom: '4px' },
  typeSelector: { display: 'flex', gap: '10px' },
  typeChip: { 
    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
    padding: '16px 10px', borderRadius: '20px', border: '2px solid #f1f5f9', 
    backgroundColor: '#f8fafc', fontSize: '13px', fontWeight: '800', cursor: 'pointer', transition: 'all 0.2s ease' 
  },
  typeIcon: { fontSize: '24px' },
  typeChipActive: { backgroundColor: '#0f172a', color: '#fff', borderColor: '#0f172a', transform: 'scale(1.05)' },
  inputWrap: { display: 'flex', flexDirection: 'column', gap: '8px' },
  input: { 
    padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0', 
    fontSize: '16px', outline: 'none', backgroundColor: '#f8fafc',
    transition: 'border-color 0.2s ease'
  },
  select: { padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0', fontSize: '16px', width: '100%', backgroundColor: '#f8fafc' },
  textarea: { padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0', fontSize: '16px', minHeight: '100px', backgroundColor: '#f8fafc', resize: 'none' },

  // Success Screen
  successContainer: { minHeight: '100vh', backgroundColor: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' },
  successCard: { backgroundColor: '#fff', borderRadius: '48px', padding: '48px 32px', width: '100%', maxWidth: '500px', textAlign: 'center', boxShadow: '0 40px 80px rgba(0,0,0,0.08)' },
  successIconWrapper: { width: '80px', height: '80px', backgroundColor: '#ecfdf5', borderRadius: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' },
  successIcon: { fontSize: '40px' },
  successTitle: { fontSize: '32px', fontWeight: '900', margin: '0 0 10px 0', color: '#0f172a' },
  successText: { color: '#64748b', fontSize: '17px', marginBottom: '32px' },
  orderTicket: { backgroundColor: '#f8fafc', borderRadius: '24px', padding: '30px', marginBottom: '32px', border: '2px dashed #cbd5e1' },
  ticketLabel: { fontSize: '12px', fontWeight: '900', color: '#94a3b8', letterSpacing: '2px', marginBottom: '8px' },
  ticketValue: { fontSize: '42px', fontWeight: '900', color: '#0f172a' },
  orderSummary: { backgroundColor: '#f1f5f9', borderRadius: '24px', padding: '24px', marginBottom: '32px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '14px' },
  summaryRow: { display: 'flex', justifyContent: 'space-between', fontSize: '16px', color: '#475569' },
  primaryBtn: { width: '100%', padding: '20px', borderRadius: '24px', border: 'none', backgroundColor: '#0f172a', color: '#fff', fontSize: '18px', fontWeight: '800', cursor: 'pointer' },

  // Loader
  loadingWrapper: { textAlign: 'center', padding: '100px 0' },
  loader: { 
    width: '40px', height: '40px', border: '4px solid #f3f3f3', borderTop: '4px solid #0f172a', 
    borderRadius: '50%', margin: '0 auto 15px', animation: 'spin 1s linear infinite' 
  },
  statusMsg: { textAlign: 'center', padding: '80px 20px', color: '#94a3b8', fontSize: '18px' }
};

export default PublicMenu;
