import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { toast } from "../store/useToastStore";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconArrowRight = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
  </svg>
);

const IconPlus = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);

const IconMinus = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);

const IconTrash = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
  </svg>
);

const IconOpenCash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/><path d="M6 12h.01M18 12h.01"/>
  </svg>
);

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const emptySaleForm = {
  saleType: "onsite",
  customerName: "",
  customerPhone: "",
  deliveryAddress: "",
  deliveryFee: 0,
  notes: "",
  tableNumber: "",
  attendantName: "",
};

const emptyPayment = {
  method: "cash",
  amount: "",
};

const Sales = ({ isComponent = false }) => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [products, setProducts] = useState([]);
  const [cashSession, setCashSession] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openingAmount, setOpeningAmount] = useState("");
  const [openingNotes, setOpeningNotes] = useState("");

  const [closingAmount, setClosingAmount] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [showCloseForm, setShowCloseForm] = useState(false);

  const [saleForm, setSaleForm] = useState(emptySaleForm);
  const [cart, setCart] = useState([]);
  const [payments, setPayments] = useState([{ ...emptyPayment }]);

  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedQuantity, setSelectedQuantity] = useState("1");

  const [includePayments, setIncludePayments] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRestaurant = async () => {
    try {
      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);
      return restaurant.id;
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      }
      return null;
    }
  };

  const loadProducts = async () => {
    const products = await productsService.getAll();
    setProducts(products || []);
  };

  const loadCurrentCashSession = async (restId) => {
    const session = await salesService.getCurrentCashSession(restId);
    setCashSession(session);
  };

  const loadAll = async () => {
    try {
      setLoading(true);
      setError("");

      const restId = await loadRestaurant();
      if (!restId) return;

      await Promise.all([
        loadProducts(),
        loadCurrentCashSession(restId),
      ]);
    } catch (err) {
      console.log(err);
      setError("No se pudieron cargar los datos del POS");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const productMap = useMemo(() => {
    const map = {};
    for (const product of products) {
      map[product.id] = product;
    }
    return map;
  }, [products]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + Number(item.line_total || 0), 0);
  }, [cart]);

  const paymentsTotal = useMemo(() => {
    return payments.reduce((acc, payment) => acc + Number(payment.amount || 0), 0);
  }, [payments]);

  const orderTotal = useMemo(() => {
    return cartSubtotal + (Number(saleForm.deliveryFee) || 0);
  }, [cartSubtotal, saleForm.deliveryFee]);

  const balancePreview = useMemo(() => {
    return orderTotal - paymentsTotal;
  }, [orderTotal, paymentsTotal]);

  const availableProducts = useMemo(() => {
    return products.filter((product) => product.has_recipe && Number(product.stock_disponible) > 0);
  }, [products]);

  const handleSaleFormChange = (field, value) => {
    setSaleForm((prev) => ({ ...prev, [field]: value }));
  };

  const handlePaymentChange = (index, field, value) => {
    setPayments((prev) =>
      prev.map((payment, idx) =>
        idx === index ? { ...payment, [field]: value } : payment
      )
    );
  };

  const addPaymentRow = () => {
    setPayments((prev) => [...prev, { ...emptyPayment }]);
  };

  const removePaymentRow = (index) => {
    setPayments((prev) => {
      if (prev.length === 1) {
        return [{ ...emptyPayment }];
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const resetOrderForm = () => {
    setSaleForm(emptySaleForm);
    setCart([]);
    setPayments([{ ...emptyPayment }]);
    setSelectedProductId("");
    setSelectedQuantity("1");
    setIncludePayments(false);
  };

  const addToCart = () => {
    setError("");
    setSuccess("");

    const productId = Number(selectedProductId);
    const quantity = Number(selectedQuantity);
    const product = productMap[productId];

    if (!product) {
      setError("Debes seleccionar un producto");
      return;
    }

    if (!quantity || quantity <= 0) {
      setError("La cantidad debe ser mayor que 0");
      return;
    }

    const existing = cart.find((item) => item.product_id === productId);
    const existingQty = existing ? existing.quantity : 0;

    if (existingQty + quantity > Number(product.stock_disponible)) {
      setError(`Materia prima insuficiente para ${product.name}`);
      return;
    }

    if (existing) {
      setCart((prev) =>
        prev.map((item) =>
          item.product_id === productId
            ? {
                ...item,
                quantity: item.quantity + quantity,
                line_total: (item.quantity + quantity) * item.unit_price,
              }
            : item
        )
      );
    } else {
      setCart((prev) => [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          quantity,
          unit_price: Number(product.price),
          line_total: quantity * Number(product.price),
        },
      ]);
    }

    setSelectedProductId("");
    setSelectedQuantity("1");
  };

  const increaseCartItem = (productId) => {
    setError("");
    setSuccess("");

    const item = cart.find((row) => row.product_id === productId);
    const product = productMap[productId];

    if (!item || !product) return;

    if (item.quantity + 1 > Number(product.stock_disponible)) {
      setError(`Materia prima insuficiente para ${product.name}`);
      return;
    }

    setCart((prev) =>
      prev.map((row) =>
        row.product_id === productId
          ? {
              ...row,
              quantity: row.quantity + 1,
              line_total: (row.quantity + 1) * row.unit_price,
            }
          : row
      )
    );
  };

  const decreaseCartItem = (productId) => {
    setCart((prev) =>
      prev
        .map((row) =>
          row.product_id === productId
            ? {
                ...row,
                quantity: row.quantity - 1,
                line_total: (row.quantity - 1) * row.unit_price,
              }
            : row
        )
        .filter((row) => row.quantity > 0)
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const clearCart = () => {
    setCart([]);
  };

  const openCashSession = async () => {
    try {
      setError("");
      setSuccess("");

      if (!restaurantId) {
        toast.error("Debes crear un restaurante primero");
        return;
      }

      const amount = Number(openingAmount);
      if (isNaN(amount) || amount < 0) {
        toast.error("El monto de apertura debe ser válido");
        return;
      }

      await salesService.openCashSession(restaurantId, amount, openingNotes);

      setOpeningAmount("");
      setOpeningNotes("");
      toast.success("¡Caja abierta con éxito!");
      await loadCurrentCashSession(restaurantId);
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo abrir la caja";
      toast.error(msg);
    }
  };

  const closeCashSession = async () => {
    try {
      setError("");
      setSuccess("");

      if (!cashSession) {
        toast.error("No hay caja abierta");
        return;
      }

      const amount = Number(closingAmount);
      if (isNaN(amount) || amount < 0) {
        toast.error("El monto de cierre debe ser válido");
        return;
      }

      await salesService.closeCashSession(
        cashSession.id,
        amount,
        closingNotes
      );

      setClosingAmount("");
      setClosingNotes("");
      setShowCloseForm(false);
      toast.success("Caja cerrada correctamente");
      await loadCurrentCashSession(restaurantId);
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo cerrar la caja";
      toast.error(msg);
    }
  };

  const buildValidatedPayments = () => {
    if (!includePayments) return [];

    const validPayments = payments
      .filter((payment) => payment.method && Number(payment.amount) > 0)
      .map((payment) => ({
        payment_method: payment.method,
        amount: Number(payment.amount),
      }));

    if (validPayments.length === 0) {
      throw new Error("Debes agregar al menos un método de pago válido");
    }

    const totalPayments = validPayments.reduce((acc, payment) => acc + payment.amount, 0);

    if (totalPayments - cartSubtotal > 0.01) {
      throw new Error("Los pagos no pueden exceder el total de la orden");
    }

    return validPayments;
  };

  const validateOrderForm = () => {
    if (!cashSession) {
      setError("Debes abrir una caja antes de registrar órdenes");
      return false;
    }

    if (cart.length === 0) {
      setError("Debes agregar al menos un producto al pedido");
      return false;
    }

    if (saleForm.saleType === "delivery") {
      if (!saleForm.customerName.trim()) {
        setError("El nombre del cliente es obligatorio para domicilios");
        return false;
      }

      if (!saleForm.customerPhone.trim()) {
        setError("El teléfono es obligatorio para domicilios");
        return false;
      }

      if (!saleForm.deliveryAddress.trim()) {
        setError("La dirección es obligatoria para domicilios");
        return false;
      }
    }

    if (saleForm.saleType === "pickup") {
      if (!saleForm.customerName.trim()) {
        setError("El nombre del cliente es obligatorio para recogida");
        return false;
      }
    }

    if (saleForm.saleType === "onsite" && !saleForm.tableNumber.trim()) {
      setError("Debes indicar el número de mesa para venta presencial");
      return false;
    }

    if (!saleForm.attendantName.trim()) {
      setError("Debes indicar quién atiende la orden");
      return false;
    }

    return true;
  };

  const createOrder = async ({ withPayments = false }) => {
    try {
      setError("");
      setSuccess("");
      setSaving(true);

      if (!validateOrderForm()) return;

      let validatedPayments = [];
      if (withPayments) {
        validatedPayments = buildValidatedPayments();
      }

      await salesService.create({
        restaurant_id: restaurantId,
        sale_type: saleForm.saleType,
        payments: validatedPayments,
        table_number:
          saleForm.saleType === "onsite" ? saleForm.tableNumber || null : null,
        attendant_name: saleForm.attendantName || null,
        customer_name: saleForm.customerName || null,
        customer_phone: saleForm.customerPhone || null,
        delivery_address:
          saleForm.saleType === "delivery" ? saleForm.deliveryAddress || null : null,
        delivery_fee: saleForm.saleType === "delivery" ? Number(saleForm.deliveryFee) || 0 : 0,
        notes: saleForm.notes || null,
        items: cart.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
      });

      resetOrderForm();
      toast.success(withPayments ? "Venta cobrada con éxito" : "Orden registrada");
      await loadAll();
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || "Error al registrar orden";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const formatCOP = (val) => {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
    maximumFractionDigits: 0,
    }).format(val ?? 0);
  };

  const content = (
    <div style={styles.posContainer}>
      <PageHeader
        title="POS / Punto de Venta"
        description="Registra órdenes en salón, domicilios o pedidos para llevar de manera ágil con control de stock de recetas en tiempo real."
        actions={
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={styles.secondaryHeaderButton}
            onClick={() => navigate("/orders")}
          >
            Ver Historial <IconArrowRight />
          </motion.button>
        }
      />

      {error && <div style={styles.errorBox}>{error}</div>}
      {success && <div style={styles.successBox}>{success}</div>}

      <div style={styles.pageGrid}>
        {/* Left Column: Cash Session, Order Data, Products Input */}
        <div style={styles.leftColumn}>
          {/* Caja Session */}
          <SectionCard
            title="Control de Caja"
            description="Es requerido tener un turno de caja activo para poder registrar transacciones."
            actions={cashSession ? <span style={styles.openBadge}>Turno Activo</span> : null}
          >
            {loading ? (
              <div style={styles.innerLoading}>Cargando turno de caja...</div>
            ) : cashSession ? (
              <div style={styles.cashSummary}>
                <div style={styles.cashInfoGrid}>
                  <div style={styles.cashInfoItem}>
                    <span style={styles.infoLabel}>Sesión ID</span>
                    <strong style={styles.infoValue}>#{cashSession.id}</strong>
                  </div>
                  <div style={styles.cashInfoItem}>
                    <span style={styles.infoLabel}>Monto Base</span>
                    <strong style={styles.infoValue}>{formatCOP(cashSession.opening_amount)}</strong>
                  </div>
                  <div style={styles.cashInfoItem}>
                    <span style={styles.infoLabel}>Hora Apertura</span>
                    <strong style={styles.infoValue}>
                      {new Date(cashSession.opened_at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}
                    </strong>
                  </div>
                </div>

                {showCloseForm ? (
                  <div style={{...styles.cashOpenForm, marginTop: 15, paddingTop: 15, borderTop: "1px solid var(--border)"}}>
                    <h4 style={{ margin: "0 0 10px 0", fontSize: "14px" }}>Cerrar Turno de Caja</h4>
                    <div style={styles.formGrid}>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Monto de Cierre (COP) *</label>
                        <input
                          style={styles.input}
                          type="number"
                          min="0"
                          placeholder="Efectivo físico en caja"
                          value={closingAmount}
                          onChange={(e) => setClosingAmount(e.target.value)}
                        />
                      </div>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Notas de Cierre</label>
                        <input
                          style={styles.input}
                          placeholder="Ej. Sobró cambio"
                          value={closingNotes}
                          onChange={(e) => setClosingNotes(e.target.value)}
                        />
                      </div>
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
                      <motion.button 
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        style={styles.lightButton} 
                        onClick={() => setShowCloseForm(false)}
                      >
                        Cancelar
                      </motion.button>
                      <motion.button 
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        style={styles.dangerActionBtn} 
                        onClick={closeCashSession}
                      >
                        Confirmar Cierre
                      </motion.button>
                    </div>
                  </div>
                ) : (
                  <div style={styles.cashActions}>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      style={styles.dangerActionBtn}
                      onClick={() => setShowCloseForm(true)}
                    >
                      Cerrar Caja
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      style={styles.lightButton}
                      onClick={() => navigate("/orders")}
                    >
                      Historial de Turno
                    </motion.button>
                  </div>
                )}
              </div>
            ) : (
              <div style={styles.cashOpenForm}>
                <div style={styles.formGrid}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Monto de apertura (COP) *</label>
                    <input
                      style={styles.input}
                      type="number"
                      min="0"
                      placeholder="Ej. 100000"
                      value={openingAmount}
                      onChange={(e) => setOpeningAmount(e.target.value)}
                    />
                  </div>

                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Notas de Turno</label>
                    <input
                      style={styles.input}
                      placeholder="Ej. Base inicial en billetes sencillos"
                      value={openingNotes}
                      onChange={(e) => setOpeningNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
                  <motion.button 
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    style={styles.openCashBtn} 
                    onClick={openCashSession}
                  >
                    <IconOpenCash /> Abrir Turno de Caja
                  </motion.button>
                </div>
              </div>
            )}
          </SectionCard>

          {/* Datos de la Orden */}
          <SectionCard
            title="Detalles del Pedido"
            description="Configura el origen y los datos de destino de la venta."
          >
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Tipo de Servicio</label>
                <select
                  style={styles.select}
                  value={saleForm.saleType}
                  onChange={(e) => handleSaleFormChange("saleType", e.target.value)}
                >
                  <option value="onsite">Mesa / Salón (Presencial)</option>
                  <option value="delivery">Domicilio / Delivery</option>
                  <option value="pickup">Para llevar / Pickup</option>
                </select>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Atiende (Mesero / Cajero) *</label>
                <input
                  style={styles.input}
                  placeholder="Ej. Laura M."
                  value={saleForm.attendantName}
                  onChange={(e) => handleSaleFormChange("attendantName", e.target.value)}
                />
              </div>

              {saleForm.saleType === "onsite" && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Número de Mesa *</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. Mesa 4"
                    value={saleForm.tableNumber}
                    onChange={(e) => handleSaleFormChange("tableNumber", e.target.value)}
                  />
                </div>
              )}

              {(saleForm.saleType === "delivery" || saleForm.saleType === "pickup") && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Nombre del Cliente *</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. Carlos Mendoza"
                    value={saleForm.customerName}
                    onChange={(e) => handleSaleFormChange("customerName", e.target.value)}
                  />
                </div>
              )}

              {saleForm.saleType === "delivery" && (
                <>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Teléfono Cliente *</label>
                    <input
                      style={styles.input}
                      placeholder="Ej. 3004445566"
                      value={saleForm.customerPhone}
                      onChange={(e) => handleSaleFormChange("customerPhone", e.target.value)}
                    />
                  </div>

                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Dirección de Envío *</label>
                    <input
                      style={styles.input}
                      placeholder="Ej. Calle 123 # 45-67 Apt 302"
                      value={saleForm.deliveryAddress}
                      onChange={(e) => handleSaleFormChange("deliveryAddress", e.target.value)}
                    />
                  </div>

                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Zona de Domicilio *</label>
                    <select
                      style={styles.select}
                      value={saleForm.deliveryFee}
                      onChange={(e) => handleSaleFormChange("deliveryFee", Number(e.target.value))}
                    >
                      <option value={0}>Selecciona una zona / Sin costo extra...</option>
                      <option value={5000}>Cerca ($5.000)</option>
                      <option value={7000}>Medio ($7.000)</option>
                      <option value={9000}>Lejos ($9.000)</option>
                      <option value={6000}>Desconocido ($6.000)</option>
                    </select>
                  </div>
                </>
              )}

              <div style={styles.fullWidth}>
                <label style={styles.label}>Observaciones de Cocina / Notas</label>
                <textarea
                  style={styles.textarea}
                  placeholder="Ej. Sin cebolla, salsa aparte, etc."
                  value={saleForm.notes}
                  onChange={(e) => handleSaleFormChange("notes", e.target.value)}
                />
              </div>
            </div>
          </SectionCard>

          {/* Selección de Productos y Carrito */}
          <SectionCard
            title="Items de la Orden"
            description="Agrega platos y bebidas al carrito del pedido."
          >
            <div style={styles.productPicker}>
              <div style={styles.productPickerMain}>
                <label style={styles.label}>Producto</label>
                <select
                  style={styles.select}
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                >
                  <option value="">Selecciona un producto disponible...</option>
                  {availableProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} · {formatCOP(product.price)} · Stock: {product.stock_disponible}
                    </option>
                  ))}
                </select>
              </div>

              <div style={styles.productPickerQty}>
                <label style={styles.label}>Cant.</label>
                <input
                  style={styles.input}
                  type="number"
                  min="1"
                  step="1"
                  value={selectedQuantity}
                  onChange={(e) => setSelectedQuantity(e.target.value)}
                />
              </div>

              <div style={styles.productPickerAction}>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={styles.addCartBtn}
                  onClick={addToCart}
                >
                  <IconPlus /> Agregar
                </motion.button>
              </div>
            </div>

            <div style={styles.cartSection}>
              {cart.length === 0 ? (
                <div style={styles.emptyCartBox}>
                  El carrito está vacío. Agrega productos para comenzar la orden.
                </div>
              ) : (
                <div style={styles.cartWrapper}>
                  <div style={styles.cartHeader}>
                    <span>Detalle</span>
                    <span style={{ textAlign: "center" }}>Cantidad</span>
                    <span style={{ textAlign: "right" }}>Total</span>
                    <span></span>
                  </div>
                  {cart.map((item) => (
                    <div key={item.product_id} style={styles.cartRow}>
                      <div style={styles.cartInfo}>
                        <strong style={styles.cartName}>{item.product_name}</strong>
                        <span style={styles.cartMeta}>
                          {formatCOP(item.unit_price)} c/u
                        </span>
                      </div>

                      <div style={styles.qtyControl}>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          style={styles.qtyButton}
                          onClick={() => decreaseCartItem(item.product_id)}
                        >
                          <IconMinus />
                        </motion.button>
                        <span style={styles.qtyValue}>{item.quantity}</span>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          style={styles.qtyButton}
                          onClick={() => increaseCartItem(item.product_id)}
                        >
                          <IconPlus />
                        </motion.button>
                      </div>

                      <div style={styles.cartAmount}>
                        {formatCOP(item.line_total)}
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <motion.button
                          whileHover={{ scale: 1.1, color: "var(--danger)" }}
                          whileTap={{ scale: 0.9 }}
                          style={styles.removeButton}
                          onClick={() => removeFromCart(item.product_id)}
                          title="Eliminar producto"
                        >
                          <IconTrash />
                        </motion.button>
                      </div>
                    </div>
                  ))}

                  <div style={styles.cartFooter}>
                    <motion.button 
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      style={styles.clearCartBtn} 
                      onClick={clearCart}
                    >
                      Vaciar Carrito
                    </motion.button>

                    <div style={styles.totalBox}>
                      <span style={styles.totalLabel}>Subtotal Venta</span>
                      <strong style={styles.totalValue}>
                        {formatCOP(cartSubtotal)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>

        {/* Right Column: Payments, Actions, Quick Links */}
        <div style={styles.rightColumn}>
          {/* Cobro Inicial */}
          <SectionCard
            title="Registro de Pago"
            description="Asigna abonos o cancela la totalidad de la cuenta."
          >
            <div style={styles.toggleRow}>
              <label style={styles.toggleLabel}>
                <input
                  type="checkbox"
                  checked={includePayments}
                  onChange={(e) => setIncludePayments(e.target.checked)}
                  style={styles.checkbox}
                />
                <span style={styles.toggleText}>¿Registrar pago de inmediato?</span>
              </label>
            </div>

            <AnimatePresence mode="wait">
              {!includePayments ? (
                <motion.div
                  key="no-payment"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  style={styles.infoPanel}
                >
                  La orden se guardará con estatus <strong>"Pendiente"</strong> para cobro posterior desde el módulo de control de órdenes.
                </motion.div>
              ) : (
                <motion.div
                  key="payment-fields"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {payments.map((payment, index) => (
                    <div key={index} style={styles.paymentRow}>
                      <div style={{ flex: 1.2 }}>
                        <label style={styles.label}>Método</label>
                        <select
                          style={styles.select}
                          value={payment.method}
                          onChange={(e) =>
                            handlePaymentChange(index, "method", e.target.value)
                          }
                        >
                          <option value="cash">Efectivo</option>
                          <option value="card">Tarjetas Bancarias</option>
                          <option value="transfer">Transferencia</option>
                          <option value="nequi">Nequi</option>
                          <option value="daviplata">Daviplata</option>
                        </select>
                      </div>

                      <div style={{ flex: 1 }}>
                        <label style={styles.label}>Valor COP</label>
                        <input
                          style={styles.input}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={payment.amount}
                          onChange={(e) =>
                            handlePaymentChange(index, "amount", e.target.value)
                          }
                        />
                      </div>

                      <div style={styles.paymentAction}>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          style={styles.removePaymentButton}
                          onClick={() => removePaymentRow(index)}
                          title="Eliminar forma de pago"
                        >
                          <IconTrash />
                        </motion.button>
                      </div>
                    </div>
                  ))}

                  <motion.button 
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    style={styles.lightButtonWide} 
                    onClick={addPaymentRow}
                  >
                    + Agregar Otro Método
                  </motion.button>

                  <div style={styles.paymentSummary}>
                    <div style={styles.summaryItem}>
                      <span>Subtotal Productos:</span>
                      <strong style={{ fontSize: 16 }}>{formatCOP(cartSubtotal)}</strong>
                    </div>
                    {saleForm.saleType === "delivery" && Number(saleForm.deliveryFee) > 0 && (
                      <div style={styles.summaryItem}>
                        <span>Costo Domicilio:</span>
                        <strong style={{ fontSize: 16 }}>{formatCOP(saleForm.deliveryFee)}</strong>
                      </div>
                    )}
                    <div style={{...styles.summaryItem, color: "var(--primary)", marginTop: 4, paddingTop: 10, borderTop: "1px dashed var(--border)"}}>
                      <span>TOTAL ORDEN:</span>
                      <strong style={{ fontSize: 18 }}>{formatCOP(orderTotal)}</strong>
                    </div>
                    <div style={styles.summaryItem}>
                      <span>Abonos Registrados:</span>
                      <strong>{formatCOP(paymentsTotal)}</strong>
                    </div>
                    <div style={styles.summaryItemDivider} />
                    <div style={styles.summaryItem}>
                      <span>Saldo Restante:</span>
                      <strong
                        style={{
                          color:
                            balancePreview > 0
                              ? "#B45309"
                              : balancePreview < 0
                              ? "#DC2626"
                              : "#0F766E",
                        }}
                      >
                        {formatCOP(balancePreview)}
                      </strong>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SectionCard>

          {/* Acciones de Orden */}
          <SectionCard
            title="Enviar Orden"
            description="Confirma y registra los cambios en cocina y almacén."
          >
            <div style={styles.actionButtons}>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.primaryButton}
                disabled={saving || !cashSession}
                onClick={() => createOrder({ withPayments: false })}
              >
                {saving ? "Guardando..." : "Guardar como Pendiente"}
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.successButton}
                disabled={saving || !cashSession}
                onClick={() => createOrder({ withPayments: true })}
              >
                {saving ? "Procesando..." : "Registrar Pago y Cerrar"}
              </motion.button>
            </div>

            <div style={styles.actionsMeta}>
              <div style={styles.bulletNote}>
                <strong>Pendiente:</strong> Envía la orden a preparación de cocina sin registrar recaudos.
              </div>
              <div style={styles.bulletNote}>
                <strong>Pago y Cerrar:</strong> Emite la orden y liquida la cuenta en caja simultáneamente.
              </div>
            </div>
          </SectionCard>

          {/* Atajos de Navegación */}
          <SectionCard
            title="Navegación Rápida"
            description="Atajos del sistema."
          >
            <div style={styles.quickLinks}>
              <motion.button whileHover={{ x: 4 }} style={styles.linkButton} onClick={() => navigate("/orders")}>
                Monitor de Órdenes →
              </motion.button>
              <motion.button whileHover={{ x: 4 }} style={styles.linkButton} onClick={() => navigate("/finances")}>
                Control Financiero →
              </motion.button>
              <motion.button whileHover={{ x: 4 }} style={styles.linkButton} onClick={() => navigate("/products")}>
                Almacén / Productos →
              </motion.button>
              <motion.button whileHover={{ x: 4 }} style={styles.linkButton} onClick={() => navigate("/dashboard")}>
                Panel de Analítica →
              </motion.button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );

  if (isComponent) return content;

  return (
    <Layout>
      {content}
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  posContainer: { display: "flex", flexDirection: "column", gap: 10, height: "100%" },
  secondaryHeaderButton: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text)",
    borderRadius: 12,
    padding: "10px 16px",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: 13,
  },
  errorBox: {
    background: "rgba(220,38,38,0.12)",
    color: "#DC2626",
    border: "1px solid rgba(220,38,38,0.2)",
    padding: "14px 16px",
    borderRadius: 14,
    marginBottom: 10,
    fontSize: 14,
  },
  successBox: {
    background: "rgba(13,148,136,0.12)",
    color: "#0F766E",
    border: "1px solid rgba(13,148,136,0.2)",
    padding: "14px 16px",
    borderRadius: 14,
    marginBottom: 10,
    fontSize: 14,
  },
  pageGrid: {
    display: "grid",
    gridTemplateColumns: "1.2fr 0.8fr",
    gap: 24,
    alignItems: "start",
  },
  leftColumn: {
    display: "flex",
    flexDirection: "column",
    gap: 24,
  },
  rightColumn: {
    display: "flex",
    flexDirection: "column",
    gap: 24,
  },
  openBadge: {
    background: "rgba(13,148,136,0.15)",
    color: "#0F766E",
    border: "1px solid rgba(13,148,136,0.3)",
    borderRadius: 12,
    padding: "4px 12px",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  innerLoading: {
    padding: 20,
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 14,
  },
  cashSummary: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  cashInfoGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 14,
  },
  cashInfoItem: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  infoLabel: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  infoValue: {
    color: "var(--text)",
    fontSize: 14,
    fontWeight: 600,
  },
  cashActions: {
    display: "flex",
    gap: 10,
  },
  cashOpenForm: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 16,
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  fullWidth: {
    gridColumn: "1 / -1",
  },
  label: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    outline: "none",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    transition: "border-color 0.2s",
  },
  select: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    outline: "none",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    cursor: "pointer",
  },
  textarea: {
    width: "100%",
    minHeight: 80,
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    outline: "none",
    boxSizing: "border-box",
    resize: "vertical",
    fontFamily: "inherit",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
  },
  openCashBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "12px 20px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  productPicker: {
    display: "grid",
    gridTemplateColumns: "1fr 100px auto",
    gap: 14,
    alignItems: "end",
    marginBottom: 20,
  },
  productPickerMain: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  productPickerQty: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  productPickerAction: {},
  addCartBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "12px 20px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
  },
  cartSection: {
    marginTop: 10,
  },
  emptyCartBox: {
    background: "rgba(255,255,255,0.01)",
    border: "1px dashed var(--border)",
    color: "var(--text-muted)",
    borderRadius: 14,
    padding: "24px 16px",
    textAlign: "center",
    fontSize: 14,
  },
  cartWrapper: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  cartHeader: {
    display: "grid",
    gridTemplateColumns: "1.5fr 100px 100px 40px",
    gap: 12,
    padding: "0 14px",
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  cartRow: {
    display: "grid",
    gridTemplateColumns: "1.5fr 100px 100px 40px",
    gap: 12,
    alignItems: "center",
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: "10px 14px",
  },
  cartInfo: {
    minWidth: 0,
  },
  cartName: {
    color: "var(--text)",
    fontWeight: 600,
    fontSize: 14,
    display: "block",
  },
  cartMeta: {
    color: "var(--text-muted)",
    fontSize: 12,
    marginTop: 2,
    display: "block",
  },
  qtyControl: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  qtyButton: {
    width: 26,
    height: 26,
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.03)",
    color: "var(--text)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: {
    minWidth: 16,
    textAlign: "center",
    fontWeight: 700,
    color: "var(--text)",
    fontSize: 13,
  },
  cartAmount: {
    fontWeight: 700,
    color: "var(--text)",
    textAlign: "right",
    fontSize: 14,
  },
  removeButton: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  cartFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    marginTop: 12,
    borderTop: "1px solid var(--border)",
    paddingTop: 16,
  },
  clearCartBtn: {
    border: "1px solid rgba(220,38,38,0.2)",
    background: "rgba(220,38,38,0.08)",
    color: "#DC2626",
    borderRadius: 10,
    padding: "10px 16px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
  },
  totalBox: {
    background: "rgba(255,255,255,0.02)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    borderRadius: 14,
    padding: "12px 20px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
    minWidth: 160,
    textAlign: "right",
  },
  totalLabel: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  totalValue: {
    fontSize: 20,
    fontWeight: 800,
    color: "var(--success)",
  },
  toggleRow: {
    marginBottom: 16,
  },
  toggleLabel: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    cursor: "pointer",
    background: "rgba(255,255,255,0.01)",
    padding: "12px 16px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
  },
  checkbox: {
    cursor: "pointer",
    width: 16,
    height: 16,
    accentColor: "var(--primary)",
  },
  toggleText: {
    color: "var(--text)",
    fontSize: 13,
    fontWeight: 600,
  },
  infoPanel: {
    background: "rgba(255,255,255,0.02)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    borderRadius: 12,
    padding: "14px 16px",
    lineHeight: 1.5,
    fontSize: 13,
  },
  paymentRow: {
    display: "flex",
    gap: 12,
    alignItems: "flex-end",
    marginBottom: 14,
  },
  paymentAction: {},
  removePaymentButton: {
    border: "1px solid rgba(220,38,38,0.2)",
    background: "rgba(220,38,38,0.08)",
    color: "#DC2626",
    borderRadius: 10,
    padding: "12px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  lightButtonWide: {
    width: "100%",
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    borderRadius: 12,
    padding: "12px 14px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
  },
  paymentSummary: {
    marginTop: 16,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 16,
  },
  summaryItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    color: "var(--text-muted)",
    fontSize: 13,
  },
  summaryItemDivider: {
    height: 1,
    background: "var(--border)",
    margin: "4px 0",
  },
  actionButtons: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  primaryButton: {
    border: "none",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    borderRadius: 12,
    padding: "14px 16px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
  },
  successButton: {
    border: "none",
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    borderRadius: 12,
    padding: "14px 16px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  dangerActionBtn: {
    border: "none",
    background: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    color: "#fff",
    borderRadius: 10,
    padding: "8px 14px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 12,
    boxShadow: "0 4px 12px rgba(220, 38, 38, 0.2)",
  },
  lightButton: {
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    borderRadius: 10,
    padding: "8px 14px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 12,
  },
  actionsMeta: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    marginTop: 16,
  },
  bulletNote: {
    color: "var(--text-muted)",
    fontSize: 12,
    lineHeight: 1.4,
  },
  quickLinks: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  linkButton: {
    textAlign: "left",
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    padding: "12px 16px",
    borderRadius: 12,
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
  },
};

export default Sales;