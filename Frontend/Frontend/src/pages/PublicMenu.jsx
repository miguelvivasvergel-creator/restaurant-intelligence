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

/** hex (#RRGGBB) → rgba(). Para teñir fondos con el color de marca. */
const hexToRgba = (hex, alpha = 1) => {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "");
  if (!m) return `rgba(13,148,136,${alpha})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
};

/**
 * flyToCart — la foto del plato vuela en miniatura hasta el carrito.
 * Usa Web Animations API (transform/opacity, GPU) y respeta
 * prefers-reduced-motion. Si no hay carrito visible aún, no hace nada.
 */
const flyToCart = (sourceEl, imgSrc, fallbackColor) => {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = document.getElementById("pm-cart-target");
    if (!target || !sourceEl) return;

    const s = sourceEl.getBoundingClientRect();
    const t = target.getBoundingClientRect();

    const ghost = document.createElement(imgSrc ? "img" : "div");
    if (imgSrc) ghost.src = imgSrc;
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${s.left + s.width / 2 - 28}px`,
      top: `${s.top + s.height / 2 - 28}px`,
      width: "56px",
      height: "56px",
      borderRadius: "14px",
      objectFit: "cover",
      background: imgSrc ? "#fff" : fallbackColor,
      boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
      zIndex: 6000,
      pointerEvents: "none",
    });
    document.body.appendChild(ghost);

    const dx = t.left + t.width / 2 - (s.left + s.width / 2);
    const dy = t.top + 24 - (s.top + s.height / 2);
    ghost.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(0.7)`, opacity: 0.95 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0.2 },
      ],
      { duration: 620, easing: "cubic-bezier(.45,0,.65,1)" }
    ).onfinish = () => ghost.remove();

    target.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }],
      { duration: 320, delay: 540, easing: "ease-out" }
    );
  } catch {
    /* la animación jamás debe romper el flujo de compra */
  }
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

/**
 * Placeholder 3D estilo Rappi para productos sin foto: ilustraciones glossy
 * de los Fluent Emoji de Microsoft (open source, MIT) servidas por CDN.
 * Se elige según la categoría; si el CDN falla, cae al icono SVG de línea.
 */
const FLUENT_CDN = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets";
const FOOD_3D = [
  [/pizza|calzon/, "Pizza/3D/pizza_3d.png"],
  [/hamburguesa|burger/, "Hamburger/3D/hamburger_3d.png"],
  [/perro|hot ?dog/, "Hot dog/3D/hot_dog_3d.png"],
  [/taco|mexican/, "Taco/3D/taco_3d.png"],
  [/sushi/, "Sushi/3D/sushi_3d.png"],
  [/papas|fritas|snack/, "French fries/3D/french_fries_3d.png"],
  [/sandwich|s[aá]ndwich/, "Sandwich/3D/sandwich_3d.png"],
  [/pollo|alitas|broaster/, "Poultry leg/3D/poultry_leg_3d.png"],
  [/carne|asado|parrilla|res/, "Cut of meat/3D/cut_of_meat_3d.png"],
  [/pasta|spaguetti|espagueti/, "Spaghetti/3D/spaghetti_3d.png"],
  [/sopa|caldo|ajiaco/, "Pot of food/3D/pot_of_food_3d.png"],
  [/arroz/, "Cooked rice/3D/cooked_rice_3d.png"],
  [/ensalada|entrada|vegetariano/, "Green salad/3D/green_salad_3d.png"],
  [/helado/, "Soft ice cream/3D/soft_ice_cream_3d.png"],
  [/postre|dulce|torta|pastel/, "Shortcake/3D/shortcake_3d.png"],
  [/caf[eé]|capuchino|t[eé]\b/, "Hot beverage/3D/hot_beverage_3d.png"],
  [/cerveza/, "Beer mug/3D/beer_mug_3d.png"],
  [/vino/, "Wine glass/3D/wine_glass_3d.png"],
  [/licor|trago|c[oó]ctel|coctel/, "Tropical drink/3D/tropical_drink_3d.png"],
  [/bebida|jugo|gaseosa|refresco|limonada/, "Cup with straw/3D/cup_with_straw_3d.png"],
];
const get3DFoodImage = (cat) => {
  const c = (cat || "").toLowerCase();
  const match = FOOD_3D.find(([re]) => re.test(c));
  const path = match ? match[1] : "Fork and knife with plate/3D/fork_and_knife_with_plate_3d.png";
  return `${FLUENT_CDN}/${encodeURI(path)}`;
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

/* Iconos de UI (sin emojis — set Lucide, trazo consistente) */
const IconPin = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>
  </svg>
);
const IconEye = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>
  </svg>
);
const IconContrast = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><path d="M12 2v20a10 10 0 0 0 0-20z" fill="currentColor" stroke="none"/>
  </svg>
);
const IconMoon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
  </svg>
);
const IconChat = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
  </svg>
);
const IconBulb = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z"/>
  </svg>
);
const IconCheckCircle = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/>
  </svg>
);
const IconSend = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m22 2-7 20-4-9-9-4 20-7z"/><path d="M22 2 11 13"/>
  </svg>
);
const IconTable = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 10h18"/><path d="M5 10v9M19 10v9"/><path d="M3 10l2-5h14l2 5"/>
  </svg>
);
const IconBag = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 7h12l1 14H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>
  </svg>
);
const IconBike = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h-4l-2 5h6l2.5 6.5"/><path d="M5.5 17.5 9 11"/>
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
  const [emoji3dFailed, setEmoji3dFailed] = useState(false);

  if (!src || failed) {
    // Sin foto: ilustración 3D según categoría (estilo Rappi).
    // Si el CDN no responde, cae al icono de línea de siempre.
    return (
      <div style={styles.productPlaceholder}>
        {emoji3dFailed ? (
          getCategoryIcon(category)
        ) : (
          <img
            src={get3DFoodImage(category)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setEmoji3dFailed(true)}
            style={styles.placeholder3d}
          />
        )}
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
          transition: "opacity 0.5s ease, filter 0.5s ease, transform 0.35s ease",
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
  // Detalle de producto (bottom sheet estilo Uber Eats)
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailQty, setDetailQty] = useState(1);

  // Responsive: móvil = lista 1 columna + barra flotante (como hasta ahora);
  // tablet (≥768) = grid de 2 columnas; desktop (≥1024) = además carrito
  // lateral fijo y modales centrados (patrón Uber Eats web).
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const isTablet = viewportWidth >= 768;
  const isDesktop = viewportWidth >= 1024;
  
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

  const addToCart = (product, event) => {
    if (restaurant && !restaurant.is_open) {
      toast.error("El restaurante está cerrado en este momento.");
      return;
    }
    // If this product has a pizza builder config, open the modal instead
    if (product.modifiers_config) {
      setPizzaBuilderProduct(product);
      return;
    }
    // Animación fly-to-cart desde la foto de la fila
    if (event?.currentTarget) {
      const photo = event.currentTarget.closest("[data-photo]") || event.currentTarget;
      flyToCart(photo, product.image_url, primaryColor);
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

  // Tocar la fila abre el detalle; el botón [+] agrega directo (quick add).
  const openProductDetail = (product) => {
    if (restaurant && !restaurant.is_open) {
      toast.error("El restaurante está cerrado en este momento.");
      return;
    }
    if (product.modifiers_config) {
      setPizzaBuilderProduct(product);
      return;
    }
    setDetailQty(1);
    setDetailProduct(product);
  };

  const addFromDetail = () => {
    const product = detailProduct;
    const qty = Math.max(1, detailQty);
    if (!product) return;
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id
          ? { ...item, quantity: item.quantity + qty }
          : item
        );
      }
      return [...prev, { ...product, quantity: qty }];
    });
    toast.success(`${product.name} añadido`);
    setDetailProduct(null);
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
          <div style={{ ...styles.successIconWrapper, color: 'var(--primary)' }}>
            {isTransfer ? <IconSend /> : <IconCheckCircle />}
          </div>
          <h1 style={styles.successTitle}>{isTransfer ? '¡Pedido registrado!' : '¡Pedido recibido!'}</h1>
          <p style={styles.successText}>
            {isTransfer
              ? 'Tu pedido quedó en espera. Envía el comprobante de la transferencia para que el restaurante lo confirme.'
              : 'Tu pedido ya llegó a la cocina y está en preparación.'}
          </p>

          <div style={styles.orderTicket}>
            <div style={styles.ticketLabel}>NÚMERO DE PEDIDO</div>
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
              <span style={styles.waBtnIcon}><IconChat /></span>
              <span>Enviar comprobante por WhatsApp</span>
            </a>
          )}


          <div style={styles.waOrderTip}>
            <span style={styles.waOrderTipIcon}><IconBulb /></span>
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
            Volver al menú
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

  // Overrides de escritorio (los modales pasan de sheet inferior a centrado)
  const backdropStyle = {
    ...styles.modalBackdrop,
    alignItems: isDesktop ? "center" : "flex-end",
    paddingLeft: isDesktop ? 20 : 0,
    paddingRight: isDesktop ? 20 : 0,
  };
  const sheetDesktop = isDesktop
    ? { borderRadius: 24, maxWidth: 520, margin: "0 auto", borderBottom: "1px solid var(--border)", height: "auto", maxHeight: "88vh" }
    : {};

  return (
    <div style={{ ...styles.page, ...pageThemeStyles }}>
      {/* Hero header */}
      <header style={{ ...styles.hero, ...(isDesktop ? { height: 250 } : {}) }}>
        <AnimatePresence mode="wait">
          {/* Ken Burns: zoom lento y continuo de la foto (vida sin distraer) */}
          <motion.div
            key={currentImageIdx}
            initial={{ opacity: 0, scale: 1 }}
            animate={{ opacity: 0.85, scale: 1.09 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: { duration: 1 }, scale: { duration: 5, ease: "linear" } }}
            style={{
              ...styles.heroBackground,
              backgroundImage: `url("${parsedGallery.length > 0 ? parsedGallery[currentImageIdx] : 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=1447&auto=format&fit=crop'}")`
            }}
          />
        </AnimatePresence>
        {/* Degradado teñido con el color de marca del restaurante */}
        <div style={{
          ...styles.heroOverlay,
          background: `linear-gradient(to top, ${hexToRgba(darken(primaryColor, 0.6), 0.92)} 0%, ${hexToRgba(darken(primaryColor, 0.5), 0.25)} 55%, rgba(0,0,0,0.15) 100%)`,
        }} />
        <div style={{...styles.heroContent, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', ...(isDesktop ? { maxWidth: 1160, margin: '0 auto' } : {})}}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            {restaurant?.logo_url && (
              <img src={restaurant.logo_url} alt="" style={styles.heroLogo} />
            )}
            <div style={{ minWidth: 0 }}>
              <h1 style={styles.restaurantName}>{restaurant?.name || "Rivelis"}</h1>
              <p style={styles.restaurantMeta}>
                {restaurant && (
                  <span style={{
                    ...styles.openBadge,
                    background: restaurant.is_open ? 'rgba(22,163,74,0.9)' : 'rgba(220,38,38,0.9)',
                  }}>
                    {restaurant.is_open ? 'Abierto' : 'Cerrado'}
                  </span>
                )}
                {restaurant?.address && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <IconPin /> {restaurant.address}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div style={{display: 'flex', gap: '8px', marginBottom: '4px', flexShrink: 0}}>
            <button
              onClick={() => setColorBlind(!colorBlind)}
              style={{...styles.accBtn, background: colorBlind ? "var(--primary)" : "rgba(255,255,255,0.2)"}}
              title="Modo para daltonismo"
              aria-label="Modo para daltonismo"
            ><IconEye /></button>
            <button
              onClick={() => setHighContrast(!highContrast)}
              style={{...styles.accBtn, background: highContrast ? "var(--primary)" : "rgba(255,255,255,0.2)"}}
              title="Alto contraste"
              aria-label="Alto contraste"
            ><IconContrast /></button>
          </div>
        </div>
      </header>

      {/* Main Container — lienzo cálido (no blanco clínico) teñido apenas con
          el color de marca; las cards blancas saltan sobre él. En desktop es
          un grid: contenido a la izquierda + carrito integrado y pegajoso. */}
      <div style={{
        ...styles.mainContainer,
        backgroundImage: `linear-gradient(180deg, ${hexToRgba(primaryColor, 0.06)} 0%, rgba(0,0,0,0) 280px)`,
        ...(isDesktop ? {
          paddingLeft: "max(40px, calc((100vw - 1200px) / 2))",
          paddingRight: "max(40px, calc((100vw - 1200px) / 2))",
        } : {}),
      }}>
        {/* Closed Banner */}
        {restaurant && !restaurant.is_open && !activeInvoice && (
          <div style={styles.closedBanner}>
            <h3 style={{ ...styles.closedBannerTitle, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <IconMoon /> Estamos cerrados
            </h3>
            <p style={styles.closedBannerText}>
              Por ahora no recibimos pedidos. Puedes mirar el menú y volver cuando abramos.
            </p>
          </div>
        )}

        <div style={isDesktop ? styles.desktopGrid : undefined}>
        <div style={isDesktop ? styles.desktopContent : undefined}>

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
                  <span style={{ ...styles.categoryChipIcon, color: selectedCategory === cat ? '#FFFFFF' : 'var(--primary)' }}>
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
        <main style={{ ...styles.main, ...(isTablet ? { maxWidth: "none" } : {}) }}>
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
              style={{
                ...styles.productGrid,
                ...(isTablet ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 } : {}),
              }}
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
                  whileHover={soldOut ? undefined : { y: -2 }}
                  whileTap={soldOut ? undefined : { scale: 0.99 }}
                  key={product.id}
                  className="pm-card"
                  style={{ ...styles.productCard, ...(soldOut ? styles.productCardSoldOut : {}) }}
                  onClick={() => { if (!soldOut) openProductDetail(product); }}
                >
                  {/* Contenido a la izquierda, foto a la derecha (patrón Uber Eats) */}
                  <div style={styles.cardBody}>
                    <h3 style={styles.productTitle}>{product.name}</h3>
                    <p style={styles.productDescription}>{product.description || "Preparado con ingredientes frescos del día."}</p>
                    <span style={styles.priceTag}>
                      {isConfigurable && <span style={styles.priceFrom}>desde </span>}
                      {formatCurrency(product.price)}
                    </span>
                  </div>
                  <div style={styles.cardImage} className="pm-photo" data-photo>
                    <MenuImage src={product.image_url} alt={product.name} category={product.category} />
                    {soldOut && <span style={styles.soldOutBadge}>Agotado</span>}
                    {!soldOut && (
                      <button
                        style={styles.addBtnSmall}
                        aria-label={`Agregar ${product.name}`}
                        onClick={(e) => { e.stopPropagation(); addToCart(product, e); }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                      </button>
                    )}
                  </div>
                </motion.div>
                );
              })}
            </motion.div>
          )}
        </main>

        </div>{/* /desktopContent */}

        {/* Carrito integrado (columna pegajosa, solo escritorio) */}
        {isDesktop && !activeInvoice && !loading && (
          <aside id="pm-cart-target" style={styles.cartAside}>
            <h3 style={styles.sidebarTitle}>Tu pedido</h3>
            {cart.length === 0 ? (
              <p style={styles.sidebarEmpty}>
                Aún no has agregado nada.<br />Toca un producto para empezar.
              </p>
            ) : (
              <>
                <div style={styles.sidebarItems}>
                  {cart.map(item => (
                    <div key={item.id} style={styles.cartItem}>
                      <div style={styles.cartItemText}>
                        <span style={styles.itemName}>{item.name}</span>
                        {item._optionsSummary && (
                          <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 500, lineHeight: 1.3 }}>{item._optionsSummary}</span>
                        )}
                        <span style={styles.itemPrice}>{formatCurrency(item.price)}</span>
                      </div>
                      <div style={styles.qtyControl}>
                        <button style={styles.qtyBtn} aria-label="Quitar uno" onClick={() => updateQuantity(item.id, -1)}>−</button>
                        <span style={styles.qtyVal}>{item.quantity}</span>
                        <button style={styles.qtyBtn} aria-label="Agregar uno" onClick={() => updateQuantity(item.id, 1)}>+</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={styles.subtotalRow}>
                  <span>Total</span>
                  <strong style={styles.totalValue}>{formatCurrency(total)}</strong>
                </div>
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={styles.primaryActionBtn}
                  onClick={() => setIsCheckoutOpen(true)}
                  disabled={!restaurant?.is_open}
                >
                  {restaurant?.is_open ? "Continuar" : "Restaurante cerrado"}
                </motion.button>
              </>
            )}
          </aside>
        )}

        </div>{/* /desktopGrid */}
      </div>

      {/* Floating cart bar (solo móvil/tablet) */}
      <AnimatePresence>
        {!isDesktop && restaurant?.is_open && cart.length > 0 && !isCartOpen && !isCheckoutOpen && !activeInvoice && (
          <div style={styles.cartBarWrapper} id="pm-cart-target">
            <motion.button
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              style={styles.cartBar}
              onClick={() => setIsCartOpen(true)}
            >
              <div style={styles.cartInfo}>
                {/* key por cantidad: el contador rebota con cada producto nuevo */}
                <motion.div
                  key={cart.reduce((a, b) => a + b.quantity, 0)}
                  initial={{ scale: 1.5 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 18 }}
                  style={styles.cartBadge}
                >
                  {cart.reduce((a, b) => a + b.quantity, 0)}
                </motion.div>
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
          <div style={backdropStyle} onClick={() => setIsCartOpen(false)}>
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={{ ...styles.bottomSheet, ...sheetDesktop }}
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.sheetHandle} />
              <div style={styles.sheetHeader}>
                <h2 style={styles.sheetTitle}>Tu pedido</h2>
                <button style={styles.closeBtn} onClick={() => setIsCartOpen(false)}>
                  <IconClose />
                </button>
              </div>
              
              <div style={styles.cartItemsScroll}>
                {cart.map(item => (
                  <div key={item.id} style={styles.cartItem}>
                    <div style={styles.cartItemImg}>
                      {item.image_url
                        ? <img src={item.image_url} alt={item.name} style={styles.itemImg} />
                        : <img src={get3DFoodImage(item.category)} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />}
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
                  <span>Total</span>
                  <strong style={styles.totalValue}>{formatCurrency(total)}</strong>
                </div>
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={styles.primaryActionBtn}
                  onClick={() => { setIsCartOpen(false); setIsCheckoutOpen(true); }}
                >
                  Continuar
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Checkout Modal Sheet */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <div style={backdropStyle} onClick={() => setIsCheckoutOpen(false)}>
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={{ ...styles.fullSheet, ...(isDesktop ? { ...sheetDesktop, maxWidth: 560 } : {}) }}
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
                  <label style={styles.inputLabel}>¿Cómo quieres tu pedido?</label>
                  <div style={styles.typeSelector}>
                    {[
                      {id: 'onsite', icon: <IconTable />, label: 'En el local'},
                      {id: 'pickup', icon: <IconBag />, label: 'Para llevar'},
                      {id: 'delivery', icon: <IconBike />, label: 'Domicilio'}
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
                  <label style={styles.inputLabel}>Tu nombre *</label>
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
                      {tableFromQR ? "Tu mesa (detectada por el QR)" : "Número de mesa (opcional)"}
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
                    <label style={styles.inputLabel}>¿Dónde te lo llevamos? *</label>
                    <input
                      style={styles.input}
                      placeholder="Ej. Calle 123 # 45-67, Apto 201"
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
                  <label style={styles.inputLabel}>Notas para la cocina (opcional)</label>
                  <textarea
                    style={styles.textarea}
                    placeholder="Ej. Sin cebolla, aderezos aparte..."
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
                  {orderLoading ? "Enviando tu pedido..." : `Confirmar pedido · ${formatCurrency(total)}`}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detalle de producto (bottom sheet en móvil, modal centrado en PC) */}
      <AnimatePresence>
        {detailProduct && (
          <div style={backdropStyle} onClick={() => setDetailProduct(null)}>
            <motion.div
              initial={isDesktop ? { opacity: 0, scale: 0.96 } : { y: "100%" }}
              animate={isDesktop ? { opacity: 1, scale: 1 } : { y: 0 }}
              exit={isDesktop ? { opacity: 0, scale: 0.96 } : { y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              style={{ ...styles.bottomSheet, ...(isDesktop ? { ...sheetDesktop, maxWidth: 480 } : {}) }}
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.sheetHandle} />
              <div style={styles.detailImageWrap}>
                <MenuImage src={detailProduct.image_url} alt={detailProduct.name} category={detailProduct.category} />
              </div>
              <h2 style={styles.detailTitle}>{detailProduct.name}</h2>
              <p style={styles.detailDescription}>
                {detailProduct.description || "Preparado con ingredientes frescos del día."}
              </p>

              <div style={styles.sheetFooter}>
                <div style={styles.detailFooterRow}>
                  <div style={styles.qtyControl}>
                    <button style={styles.qtyBtn} aria-label="Quitar uno" onClick={() => setDetailQty(q => Math.max(1, q - 1))}>−</button>
                    <span style={styles.qtyVal}>{detailQty}</span>
                    <button style={styles.qtyBtn} aria-label="Agregar uno" onClick={() => setDetailQty(q => Math.min(20, q + 1))}>+</button>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    style={{ ...styles.primaryActionBtn, flex: 1 }}
                    onClick={addFromDetail}
                  >
                    Agregar · {formatCurrency((detailProduct.price || 0) * detailQty)}
                  </motion.button>
                </div>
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
  
  // Hero Section (compacto: la carta es la protagonista, no la portada)
  hero: {
    position: 'relative',
    height: '210px',
    backgroundColor: '#0B132B',
    textAlign: 'center',
    color: '#FFFFFF',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingBottom: '52px'
  },
  heroLogo: {
    width: 54,
    height: 54,
    borderRadius: 14,
    objectFit: 'cover',
    border: '2px solid rgba(255,255,255,0.85)',
    background: '#fff',
    flexShrink: 0,
    boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
  },
  openBadge: {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: 999,
    color: '#fff',
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    marginRight: 8,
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
  restaurantName: { fontSize: '28px', fontWeight: '900', margin: '0 0 6px 0', letterSpacing: '-0.02em', color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  restaurantMeta: { fontSize: '13px', fontWeight: '500', color: 'rgba(255,255,255,0.92)', margin: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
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
    // Lienzo cálido (hueso), no blanco clínico: las cards blancas resaltan.
    backgroundColor: '#F6F4F0',
    borderRadius: '32px 32px 0 0',
    marginTop: '-40px',
    position: 'relative',
    zIndex: 10,
    minHeight: 'calc(100vh - 170px)',
    // Longhand a propósito: el layout de escritorio sobreescribe left/right
    // y React no permite mezclar el atajo `padding` con propiedades sueltas.
    paddingTop: 28,
    paddingBottom: 28,
    paddingLeft: 20,
    paddingRight: 20,
    boxShadow: '0 -10px 40px rgba(0,0,0,0.1)'
  },

  // Layout de escritorio: contenido + carrito integrado
  desktopGrid: {
    display: 'flex',
    gap: 28,
    alignItems: 'flex-start',
  },
  desktopContent: {
    flex: 1,
    minWidth: 0,
  },
  cartAside: {
    position: 'sticky',
    top: 20,
    width: 320,
    flexShrink: 0,
    background: '#FFFFFF',
    border: '1px solid #EBE7E0',
    borderRadius: 18,
    padding: 20,
    boxShadow: '0 4px 18px rgba(15,23,42,0.06)',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    maxHeight: 'calc(100vh - 40px)',
    overflowY: 'auto',
  },

  searchContainer: { marginBottom: '16px' },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: '50px',
    padding: '4px 24px',
    border: '1px solid #E8E4DC',
    boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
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
    backgroundColor: '#F6F4F0',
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
    border: '1.5px solid #E8E4DC',
    backgroundColor: '#FFFFFF',
    color: '#475569',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    transition: 'all 0.2s ease',
    fontFamily: 'inherit',
  },
  // El chip activo lleva el color de marca del restaurante (detalle Rappi)
  categoryChipActive: {
    backgroundColor: 'var(--primary)',
    borderColor: 'var(--primary)',
    color: '#FFFFFF',
    boxShadow: '0 4px 12px rgba(15,23,42,0.18)',
  },
  categoryChipIcon: {
    fontSize: '15px',
    color: 'var(--primary)',
    display: 'flex',
  },

  sectionTitle: {
    fontSize: '24px',
    fontWeight: '800',
    color: '#0B132B',
    margin: '0 0 20px 0',
    letterSpacing: '-0.02em'
  },

  // Lista de productos (filas estilo Uber Eats: contenido izq., foto der.)
  main: { margin: '0 auto', paddingBottom: '100px', maxWidth: 760 },
  productGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '18px',
    border: '1px solid #EBE7E0',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'stretch',
    padding: '14px',
    boxShadow: '0 2px 12px rgba(15,23,42,0.05)',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
  },
  cardImage: {
    width: '104px',
    height: '104px',
    backgroundColor: 'var(--surface-muted)',
    borderRadius: '14px',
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
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    width: '100%',
    background: 'linear-gradient(145deg, #FBF9F6 0%, #F0EDE7 100%)',
    color: 'var(--primary)',
  },
  placeholder3d: {
    width: '58%',
    maxWidth: 72,
    height: 'auto',
    filter: 'drop-shadow(0 6px 10px rgba(15,23,42,0.18))',
  },
  cardBody: { padding: '2px 14px 2px 2px', flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
  productTitle: { fontSize: '16px', fontWeight: '800', margin: '0 0 4px 0', color: '#0B132B', letterSpacing: '-0.01em' },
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
  // El precio en el color de marca: el dato que más mira el cliente
  priceTag: { fontSize: '16px', fontWeight: '800', color: 'var(--primary-strong)', marginTop: 'auto' },
  // Botón [+] superpuesto a la esquina de la foto, en color de marca
  addBtnSmall: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: '32px',
    height: '32px',
    backgroundColor: 'var(--primary)',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 3px 10px rgba(15,23,42,0.25)'
  },

  // Detalle de producto (bottom sheet)
  detailImageWrap: {
    width: '100%',
    height: '190px',
    borderRadius: '18px',
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'var(--surface-muted)',
    marginBottom: '16px',
    flexShrink: 0,
  },
  detailTitle: { margin: '0 0 8px 0', fontSize: 22, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.01em' },
  detailDescription: { margin: '0 0 20px 0', fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.6, overflowY: 'auto' },
  detailFooterRow: { display: 'flex', alignItems: 'center', gap: 12 },

  sidebarTitle: {
    margin: 0,
    fontSize: 17,
    fontWeight: 800,
    color: '#0B132B',
    letterSpacing: '-0.01em',
  },
  sidebarEmpty: {
    margin: 0,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 1.6,
    textAlign: 'center',
    padding: '24px 0',
  },
  sidebarItems: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    overflowY: 'auto',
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
