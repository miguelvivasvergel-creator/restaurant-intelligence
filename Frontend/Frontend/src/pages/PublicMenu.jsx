import { useEffect, useState, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";
import { applyTheme, darken } from "../theme/applyTheme";
import { parseThemeConfig } from "../theme/themeConfig";
import { toast } from "../store/useToastStore";
import ToastContainer from "../components/ui/ToastContainer";
import OrderTracker from "../components/OrderTracker";
import BurgerAnimation from "../components/ui/BurgerAnimation";
import PizzaBuilderModal from "../components/ui/PizzaBuilderModal";

/**
 * PublicMenu.jsx - Carta digital pública QR
 * Rediseño Premium Mobile-First
 * Estilo Rivelis: Elegante, dinámico y con soporte para imágenes.
 */

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(val || 0);
};

const CategoryIcons = {
  bebida: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 22h8"/><path d="M7 10h10l-1.5 9H8.5L7 10z"/><path d="M5 6h14M7 10L5 6M17 10l2-4"/>
    </svg>
  ),
  pizza: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2C6.5 2 2 6.5 2 12l10 10L22 12C22 6.5 17.5 2 12 2z"/>
      <path d="M12 2v10M2 12h10"/>
      <circle cx="15" cy="9" r="1.5" fill="currentColor"/>
      <circle cx="9" cy="15" r="1.5" fill="currentColor"/>
    </svg>
  ),
  hamburguesa: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11h18M3 13h18"/>
      <path d="M5 19h14a2 2 0 0 0 2-2v-1H3v1a2 2 0 0 0 2 2z"/>
      <path d="M3 11V9a9 9 0 0 1 18 0v2"/>
    </svg>
  ),
  postre: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2a5 5 0 0 1 5 5c0 2.76-5 11-5 11S7 9.76 7 7a5 5 0 0 1 5-5z"/>
      <circle cx="12" cy="7" r="2"/>
    </svg>
  ),
  entrada: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M3 12h18M3 18h12"/>
    </svg>
  ),
  carne: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 12c0 3 2 5 5 5s5-2 5-5-2-5-5-5"/>
      <path d="M9 12H3l2-4h6M14 7l2-4 3 1-1 4"/>
    </svg>
  ),
  pasta: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 15a9 9 0 0 0 18 0H3z"/>
      <path d="M12 6v9M8 9v6M16 9v6"/>
    </svg>
  ),
  licor: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 22h8M12 11v11"/>
      <path d="M6 2l1.5 9h9L18 2H6z"/>
    </svg>
  ),
  calzon: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6 C4 6 5 20 12 20 C19 20 20 6 20 6 Z"/>
      <path d="M4 6 Q12 10 20 6"/>
    </svg>
  ),
  default: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h18M3 6h18M3 18h12"/>
    </svg>
  ),
  todos: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
      <rect x="14" y="14" width="7" height="7" rx="1"/>
    </svg>
  ),
};

const getCategoryIcon = (cat) => {
  const c = (cat || "").toLowerCase();
  if (c.includes('bebida') || c.includes('jugo') || c.includes('gaseosa')) return CategoryIcons.bebida;
  if (c.includes('pizza')) return CategoryIcons.pizza;
  if (c.includes('hamburguesa') || c.includes('burger')) return CategoryIcons.hamburguesa;
  if (c.includes('postre') || c.includes('dulce')) return CategoryIcons.postre;
  if (c.includes('entrada') || c.includes('ensalada')) return CategoryIcons.entrada;
  if (c.includes('carne') || c.includes('asado')) return CategoryIcons.carne;
  if (c.includes('pasta')) return CategoryIcons.pasta;
  if (c.includes('licor') || c.includes('trago')) return CategoryIcons.licor;
  if (c.includes('calzon')) return CategoryIcons.calzon;
  return CategoryIcons.default;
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
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
  </svg>
);

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

/**
 * MenuImage — imagen con lazy loading + efecto blur-to-sharp y fallback elegante.
 * Mientras carga muestra un shimmer; al cargar, hace fade + desenfoque→nítido.
 * Si no hay src o falla, muestra el placeholder de la categoría.
 */
const MenuImage = ({ src, alt, category }) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div style={styles.productPlaceholder}>
        {getCategoryIcon(category)}
      </div>
    );
  }

  return (
    <>
      {!loaded && <div className="skeleton-shimmer" style={styles.imgShimmer} />}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        style={{
          ...styles.productImg,
          opacity: loaded ? 1 : 0,
          filter: loaded ? "blur(0)" : "blur(12px)",
          transition: "opacity 0.5s ease, filter 0.5s ease",
        }}
      />
    </>
  );
};

const PublicMenu = () => {
  const { restaurantId } = useParams();
  // QR por mesa: /menu/:id?mesa=5 abre la carta con la mesa ya asignada.
  // El pedido llega a cocina con el número de mesa sin pasar por el mesero.
  const [searchParams] = useSearchParams();
  const tableFromQR = (searchParams.get("mesa") || "").trim().slice(0, 20);
  // QR de la tirilla: /menu/:id?pedido=FACT-XXX abre el seguimiento del pedido
  const invoiceFromQR = (searchParams.get("pedido") || "").trim().slice(0, 50);
  const [products, setProducts] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [orderLoading, setOrderLoading] = useState(false);
  
  const [activeInvoice, setActiveInvoice] = useState(
    () => invoiceFromQR || localStorage.getItem("active_order_invoice")
  );
  
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  
  // Accesibilidad
  const [highContrast, setHighContrast] = useState(false);
  const [colorBlind, setColorBlind] = useState(false);
  
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  // Pizza builder
  const [pizzaBuilderProduct, setPizzaBuilderProduct] = useState(null);
  
  const [successOrder, setSuccessOrder] = useState(null);
  
  const [orderInfo, setOrderInfo] = useState({
    sale_type: "onsite",
    payment_method: "cash",
    table_number: tableFromQR,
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
      
      // Ocultar los sabores del menú público (solo se ven dentro del constructor de pizzas)
      const visibleProducts = prodList.filter(p => p.category !== "Sabores Pizza");

      // Aplicar la personalización visual del restaurante al menú público
      if (rest?.theme_config) applyTheme(rest.theme_config);

      setRestaurant(rest);
      setProducts(visibleProducts);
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
    if (restaurant && !restaurant.is_open) {
      toast.error("El restaurante está cerrado en este momento.");
      return;
    }
    // If this product has a pizza builder config, open the modal instead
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
    toast.success(`${product.name} añadido`);
  };

  const addPizzaToCart = ({ product, finalPrice, optionsSummary, selectedOptions }) => {
    const cartItem = {
      ...product,
      price: finalPrice,
      quantity: 1,
      _optionsSummary: optionsSummary,
      _selectedOptions: selectedOptions,   // for backend inventory deduction
      _customUnitPrice: finalPrice,         // final price calculated by modal
      // Unique key per configuration so the same pizza with diff flavors stacks separately
      id: `${product.id}_${Date.now()}`,
      _originalProductId: product.id,       // real product_id for the API call
    };
    setCart(prev => [...prev, cartItem]);
    toast.success(`${product.name} añadida al carrito`);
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
          product_id: item._originalProductId || item.id,
          quantity: item.quantity,
          selected_options: item._selectedOptions || null,
          options_summary: item._optionsSummary || null,
          custom_unit_price: item._customUnitPrice || null,
        })),
        payment_method: orderInfo.payment_method,
        payments: []
      };

      const result = await salesService.createPublic(saleData);
      
      // Persistir si no es consumo en el local
      if (orderInfo.sale_type !== "onsite") {
        localStorage.setItem("active_order_invoice", result.invoice_number);
        setActiveInvoice(result.invoice_number);
      }
      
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

  // Prioriza theme_config (Fase 2) → primary_color legado → teal por defecto
  const primaryColor = useMemo(() => {
    const cfg = parseThemeConfig(restaurant?.theme_config);
    return cfg?.colors?.primary || restaurant?.primary_color || "#0D9488";
  }, [restaurant]);

  // Estilos dinámicos para accesibilidad y tema
  const pageThemeStyles = {
    "--primary": primaryColor,
    "--primary-hover": darken(primaryColor, 0.14),
    "--primary-strong": darken(primaryColor, 0.08),
    filter: colorBlind ? "sepia(100%) hue-rotate(-50deg) saturate(150%)" : (highContrast ? "contrast(150%) saturate(0%)" : "none"),
    transition: "filter 0.3s ease",
  };

  const parsedGallery = useMemo(() => {
    if (!restaurant?.gallery_urls) return [];
    try {
      return JSON.parse(restaurant.gallery_urls);
    } catch {
      return restaurant.gallery_urls.split(",").map(s => s.trim()).filter(Boolean);
    }
  }, [restaurant]);

  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  
  useEffect(() => {
    if (parsedGallery.length > 1) {
      const interval = setInterval(() => {
        setCurrentImageIdx(prev => (prev + 1) % parsedGallery.length);
      }, 3500);
      return () => clearInterval(interval);
    }
  }, [parsedGallery]);

  if (successOrder) {
    const isTransfer = orderInfo.payment_method === "transfer";
    const restaurantPhone = restaurant?.phone ? restaurant.phone.replace(/\D/g, '') : null;
    const orderSummaryText = encodeURIComponent(
      `Hola! He realizado el pedido ${successOrder.invoice_number} desde la carta digital de ${restaurant?.name || 'el restaurante'} por un total de $${(successOrder.total || 0).toLocaleString('es-CO')} COP. Mi nombre es ${successOrder.customer_name}. Adjunto el comprobante de pago.`
    );
    const whatsappUrl = restaurantPhone ? `https://wa.me/${restaurantPhone}?text=${orderSummaryText}` : null;

    return (
      <div style={{ ...styles.successContainer, ...pageThemeStyles }}>
        <motion.div 
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          style={styles.successCard}
        >
          <div style={styles.successIconWrapper}>
            <span style={styles.successIcon}>{isTransfer ? '📲' : '✨'}</span>
          </div>
          <h1 style={styles.successTitle}>{isTransfer ? '¡Pedido Registrado!' : '¡Pedido Recibido!'}</h1>
          <p style={styles.successText}>
            {isTransfer
              ? 'Tu pedido está en espera. Envía el comprobante de la transferencia para que el restaurante lo confirme.'
              : 'Tu orden ha sido registrada y está en preparación.'}
          </p>
          
          <div style={styles.orderTicket}>
            <div style={styles.ticketLabel}>ORDEN FACTURA</div>
            <div style={styles.ticketValue}>{successOrder.invoice_number}</div>
          </div>

          <div style={styles.orderSummary}>
            <div style={styles.summaryRow}>
              <span>Cliente:</span>
              <strong>{successOrder.customer_name}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Servicio:</span>
              <strong>
                {successOrder.sale_type === 'onsite' ? 'Comer en Salón' : 
                 successOrder.sale_type === 'pickup' ? 'Para Recoger' : 'Domicilio'}
              </strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Total Orden:</span>
              <strong style={{color: 'var(--primary)', fontSize: '1.2rem'}}>{formatCurrency(successOrder.total)}</strong>
            </div>
          </div>

          {isTransfer && whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={styles.whatsappBtn}
            >
              <span style={styles.waBtnIcon}>💬</span>
              <span>Enviar Comprobante por WhatsApp</span>
            </a>
          )}


          <div style={styles.waOrderTip}>
            <span style={styles.waOrderTipIcon}>💡</span>
            <p style={styles.waOrderTipText}>
              <strong>¿Sabías que puedes pedir directamente por WhatsApp?</strong>{' '}
              Escríbenos y nuestro asistente virtual toma tu pedido sin necesidad de abrir la carta digital.
              {restaurantPhone && (
                <a
                  href={`https://wa.me/${restaurantPhone}?text=${encodeURIComponent('¡Hola! Quisiera hacer un pedido.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={styles.waOrderLink}
                >
                  {' '}Pedí ahora por WhatsApp →
                </a>
              )}
            </p>
          </div>

          <button style={styles.primaryActionBtn} onClick={() => { setSuccessOrder(null); window.scrollTo(0,0); }}>
            Volver a la Carta
          </button>
        </motion.div>
        
        {activeInvoice && (
          <OrderTracker 
            invoiceNumber={activeInvoice} 
            onClose={() => { setActiveInvoice(null); localStorage.removeItem("active_order_invoice"); }} 
          />
        )}
      </div>
    );
  }

  return (
    <div style={{ ...styles.page, ...pageThemeStyles }}>
      {/* Hero header */}
      <header style={styles.hero}>
        <AnimatePresence mode="wait">
          <motion.div
            key={currentImageIdx}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.85 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1 }}
            style={{
              ...styles.heroBackground,
              backgroundImage: `url("${parsedGallery.length > 0 ? parsedGallery[currentImageIdx] : 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=1447&auto=format&fit=crop'}")`
            }}
          />
        </AnimatePresence>
        <div style={styles.heroOverlay} />
        <div style={{...styles.heroContent, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end'}}>
          <div>
            <h1 style={styles.restaurantName}>{restaurant?.name || "Rivelis"}</h1>
            <p style={styles.restaurantMeta}>
              {restaurant?.address ? `📍 ${restaurant.address}` : "Café & Brunch • Abierto hasta 10pm"}
            </p>
          </div>
          
          <div style={{display: 'flex', gap: '8px', marginBottom: '8px'}}>
            <button 
              onClick={() => setColorBlind(!colorBlind)}
              style={{...styles.accBtn, background: colorBlind ? "var(--primary)" : "rgba(255,255,255,0.2)"}}
              title="Modo Daltonismo"
            >👁️</button>
            <button 
              onClick={() => setHighContrast(!highContrast)}
              style={{...styles.accBtn, background: highContrast ? "var(--primary)" : "rgba(255,255,255,0.2)"}}
              title="Alto Contraste"
            >🌓</button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div style={styles.mainContainer}>
        {/* Closed Banner */}
        {restaurant && !restaurant.is_open && !activeInvoice && (
          <div style={styles.closedBanner}>
            <h3 style={styles.closedBannerTitle}>Restaurante Cerrado 🌙</h3>
            <p style={styles.closedBannerText}>
              En este momento no estamos recibiendo pedidos. ¡Te esperamos en nuestro próximo turno de atención!
            </p>
          </div>
        )}

        {/* Search */}
        {!activeInvoice && (
          <div style={styles.searchContainer}>
            <div style={styles.searchBox}>
              <input 
                type="text" 
                placeholder="¿Qué se te antoja?" 
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={styles.searchInput}
              />
            </div>
          </div>
        )}

        {/* Category Filter Chips */}
        {!activeInvoice && !loading && categories.length > 1 && (
          <div style={styles.categoryFiltersWrapper}>
            <div style={styles.categoryFiltersScroll}>
              {categories.map(cat => (
                  <motion.button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  style={{
                    ...styles.categoryChip,
                    ...(selectedCategory === cat ? styles.categoryChipActive : {})
                  }}
                >
                  <span style={styles.categoryChipIcon}>
                    {cat === 'Todos' ? CategoryIcons.todos : getCategoryIcon(cat)}
                  </span>
                  <span>{cat}</span>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* Section Title */}
        {!activeInvoice && !loading && filteredProducts.length > 0 && (
          <h2 style={styles.sectionTitle}>
            {selectedCategory === 'Todos' ? 'Todo el Menú' : selectedCategory}
          </h2>
        )}

        {/* Products list */}
        <main style={styles.main}>
          {activeInvoice ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '40vh', textAlign: 'center', padding: '20px 0' }}>
              <h2 style={{ fontSize: 24, fontWeight: '800', color: 'var(--text)', marginBottom: 12 }}>Tienes un pedido en curso</h2>
              <p style={{ color: 'var(--text-muted)', marginBottom: 40, fontSize: 15 }}>No puedes realizar nuevos pedidos hasta que este se complete o sea entregado.</p>
              <OrderTracker 
                invoiceNumber={activeInvoice} 
                onClose={() => {
                  setActiveInvoice(null);
                  localStorage.removeItem("active_order_invoice");
                }}
                inline={true}
              />
            </div>
          ) : loading ? (
            <BurgerAnimation />
          ) : filteredProducts.length === 0 ? (
            <div style={styles.statusMsg}>No se encontraron platos que coincidan con la búsqueda.</div>
          ) : (
            <motion.div 
              initial="hidden"
              animate="visible"
              variants={{
                hidden: { opacity: 0 },
                visible: {
                  opacity: 1,
                  transition: { staggerChildren: 0.05 }
                }
              }}
              style={styles.productGrid}
            >
              {filteredProducts.map(product => {
                // "Agotado": el plato tiene receta pero no hay stock disponible
                const soldOut = product.has_recipe && product.stock_disponible === 0;
                // Configurable (pizza, etc.): el precio final depende de lo que arme el cliente
                const isConfigurable = !!product.modifiers_config;
                return (
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 20 },
                    visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
                  }}
                  whileHover={soldOut ? undefined : { scale: 1.02, y: -2 }}
                  whileTap={soldOut ? undefined : { scale: 0.95 }}
                  key={product.id}
                  style={{ ...styles.productCard, ...(soldOut ? styles.productCardSoldOut : {}) }}
                  onClick={() => { if (!soldOut) addToCart(product); }}
                >
                  <div style={styles.cardImage}>
                    <MenuImage src={product.image_url} alt={product.name} category={product.category} />
                    {soldOut && <span style={styles.soldOutBadge}>Agotado</span>}
                  </div>
                  <div style={styles.cardBody}>
                    <h3 style={styles.productTitle}>{product.name}</h3>
                    <p style={styles.productDescription}>{product.description || "Ingredientes frescos y seleccionados del día."}</p>
                    <div style={styles.priceRow}>
                      <span style={styles.priceTag}>
                        {isConfigurable && <span style={styles.priceFrom}>desde </span>}
                        {formatCurrency(product.price)}
                      </span>
                      {!soldOut && (
                        <button style={styles.addBtnSmall}>
                          {isConfigurable ? (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
                          ) : (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
                );
              })}
            </motion.div>
          )}
        </main>
      </div>

      {/* Floating cart bar */}
      <AnimatePresence>
        {restaurant?.is_open && cart.length > 0 && !isCartOpen && !isCheckoutOpen && !activeInvoice && (
          <div style={styles.cartBarWrapper}>
            <motion.button 
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              style={styles.cartBar} 
              onClick={() => setIsCartOpen(true)}
            >
              <div style={styles.cartInfo}>
                <div style={styles.cartBadge}>{cart.reduce((a, b) => a + b.quantity, 0)}</div>
                <span style={styles.cartLabel}>Ver mi pedido</span>
              </div>
              <strong style={styles.cartTotal}>{formatCurrency(total)}</strong>
            </motion.button>
          </div>
        )}
      </AnimatePresence>

      {/* Cart bottom drawer */}
      <AnimatePresence>
        {isCartOpen && (
          <div style={styles.modalBackdrop} onClick={() => setIsCartOpen(false)}>
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={styles.bottomSheet} 
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.sheetHandle} />
              <div style={styles.sheetHeader}>
                <h2 style={styles.sheetTitle}>Mi Carrito</h2>
                <button style={styles.closeBtn} onClick={() => setIsCartOpen(false)}>
                  <IconClose />
                </button>
              </div>
              
              <div style={styles.cartItemsScroll}>
                {cart.map(item => (
                  <div key={item.id} style={styles.cartItem}>
                    <div style={styles.cartItemImg}>
                      {item.image_url ? <img src={item.image_url} alt={item.name} style={styles.itemImg} /> : <span>🍴</span>}
                    </div>
                    <div style={styles.cartItemText}>
                       <span style={styles.itemName}>{item.name}</span>
                       {item._optionsSummary && (
                         <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 500, lineHeight: 1.3 }}>{item._optionsSummary}</span>
                       )}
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
                  <span>Total estimado</span>
                  <strong style={styles.totalValue}>{formatCurrency(total)}</strong>
                </div>
                <motion.button 
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={styles.primaryActionBtn} 
                  onClick={() => { setIsCartOpen(false); setIsCheckoutOpen(true); }}
                >
                  Continuar Pedido
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Checkout Modal Sheet */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <div style={styles.modalBackdrop} onClick={() => setIsCheckoutOpen(false)}>
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={styles.fullSheet} 
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.sheetHandle} />
              <div style={styles.sheetHeader}>
                <h2 style={styles.sheetTitle}>Confirmar Pedido</h2>
                <button style={styles.closeBtn} onClick={() => setIsCheckoutOpen(false)}>
                  <IconClose />
                </button>
              </div>

              <div style={styles.formContent}>
                <div style={styles.formSection}>
                  <label style={styles.inputLabel}>¿Dónde vas a consumir?</label>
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
                  <label style={styles.inputLabel}>Nombre Completo *</label>
                  <input 
                    style={styles.input} 
                    placeholder="Ej. Juan Pérez"
                    value={orderInfo.customer_name}
                    onChange={e => setOrderInfo({...orderInfo, customer_name: e.target.value})}
                  />
                </div>

                <div style={styles.inputWrap}>
                  <label style={styles.inputLabel}>Teléfono / WhatsApp *</label>
                  <input 
                    style={styles.input} 
                    placeholder="Ej. 300 123 4567"
                    value={orderInfo.customer_phone}
                    onChange={e => setOrderInfo({...orderInfo, customer_phone: e.target.value})}
                  />
                </div>

                {orderInfo.sale_type === 'onsite' && (
                  <div style={styles.inputWrap}>
                    <label style={styles.inputLabel}>
                      {tableFromQR ? "Tu Mesa (detectada por QR)" : "Número de Mesa (Opcional)"}
                    </label>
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
                    <label style={styles.inputLabel}>Dirección de Entrega *</label>
                    <input 
                      style={styles.input} 
                      placeholder="Ej. Calle 123 # 45-67 Apt 201"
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
                      <option value="cash">Efectivo</option>
                      <option value="transfer">Transferencia Digital</option>
                      <option value="card">Tarjeta Bancaria</option>
                    </select>
                  </div>
                </div>

                <div style={styles.inputWrap}>
                  <label style={styles.inputLabel}>Indicaciones Especiales (Opcional)</label>
                  <textarea 
                    style={styles.textarea} 
                    placeholder="Ej. Término 3/4, aderezos aparte..."
                    value={orderInfo.notes}
                    onChange={e => setOrderInfo({...orderInfo, notes: e.target.value})}
                  />
                </div>
              </div>

              <div style={styles.sheetFooter}>
                <motion.button 
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={{...styles.primaryActionBtn, background: '#0D9488', opacity: orderLoading ? 0.7 : 1}} 
                  onClick={handleSendOrder}
                  disabled={orderLoading}
                >
                  {orderLoading ? "Procesando..." : `Confirmar Orden - ${formatCurrency(total)}`}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ToastContainer />

      {/* Pizza Builder Modal */}
      <PizzaBuilderModal
        product={pizzaBuilderProduct}
        isOpen={!!pizzaBuilderProduct}
        onClose={() => setPizzaBuilderProduct(null)}
        onAddToCart={addPizzaToCart}
      />
    </div>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#0B132B',
    color: 'var(--text)',
    fontFamily: 'var(--font-body)',
    overflowX: 'hidden'
  },
  
  // Hero Section
  hero: {
    position: 'relative',
    height: '350px',
    backgroundColor: '#0B132B',
    textAlign: 'center',
    color: '#FFFFFF',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingBottom: '60px'
  },
  heroBackground: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'url("https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=1447&auto=format&fit=crop")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    opacity: 0.85
  },
  heroOverlay: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(to top, rgba(11, 19, 43, 0.95) 0%, rgba(11, 19, 43, 0.2) 100%)',
  },
  heroContent: { position: 'relative', zIndex: 1, padding: '0 20px', width: '100%', textAlign: 'left' },
  restaurantName: { fontSize: '42px', fontWeight: '900', margin: '0 0 5px 0', letterSpacing: '-0.03em', color: '#FFFFFF' },
  restaurantMeta: { fontSize: '15px', fontWeight: '500', color: 'rgba(255,255,255,0.9)', margin: 0 },
  accBtn: {
    border: 'none',
    borderRadius: '50%',
    width: '40px',
    height: '40px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
  },
  
  mainContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: '32px 32px 0 0',
    marginTop: '-40px',
    position: 'relative',
    zIndex: 10,
    minHeight: 'calc(100vh - 310px)',
    padding: '32px 20px',
    boxShadow: '0 -10px 40px rgba(0,0,0,0.1)'
  },

  searchContainer: { marginBottom: '16px' },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: '50px',
    padding: '4px 24px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
  },
  searchInput: {
    flex: 1,
    padding: '12px 0',
    border: 'none',
    backgroundColor: 'transparent',
    fontSize: '15px',
    outline: 'none',
    color: '#334155',
    fontWeight: '500'
  },
  
  // Category Filters
  categoryFiltersWrapper: {
    marginBottom: '24px',
    marginLeft: '-20px',
    marginRight: '-20px',
    position: 'sticky',
    top: 0,
    zIndex: 30,
    backgroundColor: '#FFFFFF',
    paddingTop: '10px',
    boxShadow: '0 6px 12px -8px rgba(0,0,0,0.12)',
  },
  categoryFiltersScroll: {
    display: 'flex',
    gap: '8px',
    overflowX: 'auto',
    paddingLeft: '20px',
    paddingRight: '20px',
    paddingBottom: '8px',
    scrollbarWidth: 'none',
    msOverflowStyle: 'none',
    WebkitOverflowScrolling: 'touch',
  },
  categoryChip: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '9px 16px',
    borderRadius: '50px',
    border: '1.5px solid #E2E8F0',
    backgroundColor: '#F8FAFC',
    color: '#475569',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    transition: 'all 0.2s ease',
    fontFamily: 'inherit',
  },
  categoryChipActive: {
    backgroundColor: '#0B132B',
    borderColor: '#0B132B',
    color: '#FFFFFF',
    boxShadow: '0 4px 12px rgba(11,19,43,0.2)',
  },
  categoryChipIcon: {
    fontSize: '15px',
  },

  sectionTitle: {
    fontSize: '24px',
    fontWeight: '800',
    color: '#0B132B',
    margin: '0 0 20px 0',
    letterSpacing: '-0.02em'
  },

  // Product Grid
  main: { margin: '0 auto', paddingBottom: '100px' },
  productGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '24px',
    border: '1px solid #F1F5F9',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'row',
    padding: '16px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
  },
  cardImage: {
    width: '100px',
    height: '100px',
    backgroundColor: 'var(--surface-muted)',
    borderRadius: '16px',
    overflow: 'hidden',
    flexShrink: 0,
    position: 'relative',
  },
  productImg: { width: '100%', height: '100%', objectFit: 'cover' },
  imgShimmer: { position: 'absolute', inset: 0, borderRadius: '16px' },
  soldOutBadge: {
    position: 'absolute', top: 6, left: 6,
    background: 'rgba(11,19,43,0.82)', color: '#fff',
    fontSize: 10, fontWeight: 800, letterSpacing: '0.04em',
    padding: '3px 8px', borderRadius: 999, textTransform: 'uppercase',
  },
  priceFrom: { fontSize: '12px', fontWeight: 600, color: '#94a3b8' },
  productCardSoldOut: { opacity: 0.55, filter: 'grayscale(0.6)', cursor: 'default' },
  productPlaceholder: {
    fontSize: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%'
  },
  cardBody: { padding: '0 0 0 16px', flex: 1, display: "flex", flexDirection: "column", position: 'relative' },
  productTitle: { fontSize: '18px', fontWeight: '800', margin: '0 0 6px 0', color: '#0B132B', letterSpacing: '-0.01em' },
  productDescription: { 
    fontSize: '13px', 
    color: '#64748B', 
    margin: '0 0 12px 0', 
    lineHeight: '1.4',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden'
  },
  priceRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: "auto" },
  priceTag: { fontSize: '18px', fontWeight: '800', color: 'var(--primary)' },
  addBtnSmall: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: '36px',
    height: '36px',
    backgroundColor: 'var(--primary)',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },

  // Floating Cart Bar
  cartBarWrapper: {
    position: 'fixed',
    bottom: '20px', left: '50%',
    width: 'calc(100% - 32px)',
    maxWidth: '480px',
    zIndex: 1000
  },
  cartBar: {
    width: '100%',
    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
    borderRadius: '20px',
    padding: '16px 20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    border: 'none',
    color: '#fff',
    boxShadow: '0 12px 30px rgba(13,148,136,0.3)',
    cursor: 'pointer'
  },
  cartInfo: { display: 'flex', alignItems: 'center', gap: '12px' },
  cartBadge: { 
    backgroundColor: 'rgba(255,255,255,0.2)', 
    color: '#fff', 
    minWidth: '22px', height: '22px', 
    borderRadius: '6px', 
    display: 'flex', alignItems: 'center', justifyContent: 'center', 
    fontSize: '12px', fontWeight: '900' 
  },
  cartLabel: { fontWeight: '700', fontSize: '15px' },
  cartTotal: { fontSize: '16px', fontWeight: '800' },

  // Sheets & Modals
  modalBackdrop: {
    position: 'fixed', inset: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    backdropFilter: 'blur(8px)',
    zIndex: 2000,
    display: 'flex', alignItems: 'flex-end'
  },
  bottomSheet: {
    width: '100%',
    backgroundColor: 'var(--surface)',
    borderTopLeftRadius: '28px', borderTopRightRadius: '28px',
    border: '1px solid var(--border)',
    borderBottom: 'none',
    padding: '24px',
    maxHeight: '80vh',
    display: 'flex', flexDirection: 'column',
    boxShadow: '0 -15px 40px rgba(0,0,0,0.4)',
    backdropFilter: 'blur(20px)',
  },
  fullSheet: {
    width: '100%',
    backgroundColor: 'var(--surface)',
    borderTopLeftRadius: '28px', borderTopRightRadius: '28px',
    border: '1px solid var(--border)',
    borderBottom: 'none',
    padding: '24px',
    height: '92vh',
    display: 'flex', flexDirection: 'column',
    boxShadow: '0 -15px 40px rgba(0,0,0,0.4)',
    backdropFilter: 'blur(20px)',
  },
  sheetHandle: { width: '36px', height: '4px', backgroundColor: 'var(--border-strong)', borderRadius: '10px', margin: '0 auto 16px' },
  sheetHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' },
  sheetTitle: { margin: 0, fontSize: 18, fontWeight: '800', color: 'var(--text)' },
  closeBtn: { backgroundColor: 'var(--surface-muted)', border: '1px solid var(--border)', width: '34px', height: '34px', borderRadius: '10px', cursor: 'pointer', display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" },
  
  cartItemsScroll: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '16px' },
  cartItem: { 
    display: 'flex', alignItems: 'center', gap: '12px',
    padding: '12px', backgroundColor: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: '16px' 
  },
  cartItemImg: { 
    width: '48px', height: '48px', borderRadius: '10px', 
    backgroundColor: 'var(--surface-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', border: '1px solid var(--border)',
    fontSize: 20
  },
  itemImg: { width: '100%', height: '100%', objectFit: 'cover' },
  cartItemText: { flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' },
  itemName: { fontWeight: '700', fontSize: '14px', color: 'var(--text)' },
  itemPrice: { color: 'var(--text-muted)', fontSize: '12px', fontWeight: '700' },
  qtyControl: { 
    display: 'flex', alignItems: 'center', gap: '10px', 
    backgroundColor: 'var(--surface-muted)', padding: '6px 12px', borderRadius: '10px', border: '1px solid var(--border)'
  },
  qtyBtn: { border: 'none', background: 'none', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', color: 'var(--text)', padding: "0 4px" },
  qtyVal: { fontWeight: '900', fontSize: '14px', minWidth: '20px', textAlign: 'center', color: "var(--text)" },

  sheetFooter: { paddingTop: '16px', borderTop: '1px solid var(--border)' },
  subtotalRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  totalValue: { fontSize: '20px', fontWeight: '900', color: 'var(--success)' },
  primaryActionBtn: { 
    width: '100%', padding: '14px', borderRadius: '12px', 
    border: 'none', backgroundColor: 'var(--primary)', color: '#fff', 
    fontSize: '15px', fontWeight: '800', cursor: 'pointer', 
    boxShadow: '0 4px 12px rgba(13,148,136,0.2)' 
  },

  // Checkout Form
  formContent: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '16px' },
  formSection: { display: 'flex', flexDirection: 'column', gap: '8px' },
  inputLabel: { fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: "0.05em" },
  typeSelector: { display: 'flex', gap: '8px' },
  typeChip: { 
    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
    padding: '12px 8px', borderRadius: '14px', border: '1px solid var(--border)', 
    backgroundColor: 'var(--surface-muted)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s ease', color: "var(--text-muted)" 
  },
  typeIcon: { fontSize: '20px' },
  typeChipActive: { backgroundColor: 'var(--primary-soft)', color: 'var(--primary)', borderColor: 'var(--primary)' },
  inputWrap: { display: 'flex', flexDirection: 'column', gap: '6px' },
  input: { 
    padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--border)', 
    fontSize: '14px', outline: 'none', backgroundColor: 'var(--bg-soft)', color: "var(--text)",
    transition: 'border-color 0.2s ease', boxSizing: "border-box", width: "100%"
  },
  select: { padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--border)', fontSize: '14px', width: '100%', backgroundColor: 'var(--bg-soft)', color: "var(--text)", cursor: "pointer" },
  textarea: { padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--border)', fontSize: '14px', minHeight: '60px', backgroundColor: 'var(--bg-soft)', color: "var(--text)", resize: 'vertical', boxSizing: "border-box", width: "100%", fontFamily: "inherit" },

  // Success Screen
  successContainer: { minHeight: '100vh', backgroundColor: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' },
  successCard: { backgroundColor: 'var(--surface)', borderRadius: '32px', padding: '36px 24px', width: '100%', maxWidth: '440px', textAlign: 'center', border: "1px solid var(--border)", boxShadow: "var(--shadow-lg)", backdropFilter: "blur(20px)" },
  successIconWrapper: { width: '70px', height: '70px', backgroundColor: 'rgba(13,148,136,0.12)', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' },
  successIcon: { fontSize: '32px' },
  successTitle: { fontSize: '24px', fontWeight: '800', margin: '0 0 8px 0', color: 'var(--text)' },
  successText: { color: 'var(--text-muted)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 },
  orderTicket: { backgroundColor: 'var(--surface-muted)', borderRadius: '16px', padding: '20px', marginBottom: '24px', border: '1px dashed var(--border)' },
  ticketLabel: { fontSize: '10px', fontWeight: '900', color: 'var(--text-muted)', letterSpacing: '2px', marginBottom: '6px' },
  ticketValue: { fontSize: '32px', fontWeight: '900', color: 'var(--primary)', fontFamily: "monospace" },
  orderSummary: { backgroundColor: 'var(--bg-soft)', borderRadius: '16px', border: "1px solid var(--border)", padding: '18px', marginBottom: '24px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px' },
  summaryRow: { display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: 'var(--text-muted)' },
  whatsappBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    width: '100%',
    padding: '15px',
    borderRadius: '14px',
    border: 'none',
    background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
    color: '#fff',
    fontSize: '15px',
    fontWeight: '800',
    cursor: 'pointer',
    textDecoration: 'none',
    marginBottom: '16px',
    boxShadow: '0 6px 20px rgba(37,211,102,0.35)',
    letterSpacing: '-0.01em',
  },
  waBtnIcon: { fontSize: '20px' },
  waOrderTip: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    background: 'rgba(37,211,102,0.07)',
    border: '1px solid rgba(37,211,102,0.2)',
    borderRadius: '14px',
    padding: '14px',
    marginBottom: '18px',
    textAlign: 'left',
  },
  waOrderTipIcon: { fontSize: '18px', flexShrink: 0, marginTop: '1px' },
  waOrderTipText: { margin: 0, fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 },
  waOrderLink: { color: '#25D366', fontWeight: '700', textDecoration: 'none' },

  // Loader
  loadingWrapper: { textAlign: 'center', padding: '100px 0', color: "var(--text-muted)" },
  spinner: {
    width: 24,
    height: 24,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    display: "inline-block",
  },
  statusMsg: { textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)', fontSize: '15px' }
};

export default PublicMenu;
