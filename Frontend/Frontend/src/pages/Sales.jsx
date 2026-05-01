import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { toast } from "../store/useToastStore";

const emptySaleForm = {
  saleType: "onsite",
  customerName: "",
  customerPhone: "",
  deliveryAddress: "",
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

  const balancePreview = useMemo(() => {
    return cartSubtotal - paymentsTotal;
  }, [cartSubtotal, paymentsTotal]);

  const availableProducts = useMemo(() => {
    return products.filter((product) => Number(product.stock) > 0);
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

    if (existingQty + quantity > Number(product.stock)) {
      setError(`Stock insuficiente para ${product.name}`);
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

    if (item.quantity + 1 > Number(product.stock)) {
      setError(`Stock insuficiente para ${product.name}`);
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
      await loadAll();
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo abrir la caja";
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

  const content = (
    <div>
      <PageHeader
        title="POS / Crear orden"
        description="Registra órdenes de forma rápida, con pagos opcionales y flujo listo para continuar en Órdenes."
        actions={
          <button
            style={styles.secondaryHeaderButton}
            onClick={() => navigate("/orders")}
          >
            Ir a órdenes
          </button>
        }
      />

        {error && <div style={styles.errorBox}>{error}</div>}
        {success && <div style={styles.successBox}>{success}</div>}

        <div style={styles.pageGrid} className="responsive-grid">
          <div style={styles.leftColumn}>
            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Estado de caja</h3>
                  <p style={styles.sectionText}>
                    Debe existir una caja abierta para operar desde el POS.
                  </p>
                </div>

                {cashSession && (
                  <span style={styles.openBadge}>Caja abierta</span>
                )}
              </div>

              {loading ? (
                <p style={styles.loadingText}>Cargando caja...</p>
              ) : cashSession ? (
                <div style={styles.cashSummary}>
                  <div style={styles.cashInfoGrid}>
                    <div style={styles.cashInfoItem}>
                      <span style={styles.infoLabel}>Caja</span>
                      <strong style={styles.infoValue}>#{cashSession.id}</strong>
                    </div>
                    <div style={styles.cashInfoItem}>
                      <span style={styles.infoLabel}>Base</span>
                      <strong style={styles.infoValue}>
                        ${Number(cashSession.opening_amount || 0).toFixed(2)}
                      </strong>
                    </div>
                    <div style={styles.cashInfoItem}>
                      <span style={styles.infoLabel}>Apertura</span>
                      <strong style={styles.infoValue}>
                        {new Date(cashSession.opened_at).toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  <div style={styles.cashActions}>
                    <button
                      style={styles.lightButton}
                      onClick={() => navigate("/finances")}
                    >
                      Ver finanzas
                    </button>
                    <button
                      style={styles.lightButton}
                      onClick={() => navigate("/orders")}
                    >
                      Gestionar órdenes
                    </button>
                  </div>
                </div>
              ) : (
                <div style={styles.cashOpenForm}>
                  <div style={styles.formGrid}>
                    <div>
                      <label style={styles.label}>Monto de apertura</label>
                      <input
                        style={styles.input}
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Ej. 50000"
                        value={openingAmount}
                        onChange={(e) => setOpeningAmount(e.target.value)}
                      />
                    </div>

                    <div>
                      <label style={styles.label}>Notas</label>
                      <input
                        style={styles.input}
                        placeholder="Opcional"
                        value={openingNotes}
                        onChange={(e) => setOpeningNotes(e.target.value)}
                      />
                    </div>
                  </div>

                  <button style={styles.primaryButton} onClick={openCashSession}>
                    Abrir caja
                  </button>
                </div>
              )}
            </div>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Datos de la orden</h3>
                  <p style={styles.sectionText}>
                    El formulario se adapta al tipo de pedido.
                  </p>
                </div>
              </div>

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Tipo de orden</label>
                  <select
                    style={styles.select}
                    value={saleForm.saleType}
                    onChange={(e) => handleSaleFormChange("saleType", e.target.value)}
                  >
                    <option value="onsite">Presencial</option>
                    <option value="delivery">Delivery</option>
                    <option value="pickup">Pickup</option>
                  </select>
                </div>

                <div>
                  <label style={styles.label}>Atiende</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. Laura"
                    value={saleForm.attendantName}
                    onChange={(e) => handleSaleFormChange("attendantName", e.target.value)}
                  />
                </div>

                {saleForm.saleType === "onsite" && (
                  <div>
                    <label style={styles.label}>Mesa</label>
                    <input
                      style={styles.input}
                      placeholder="Ej. 5"
                      value={saleForm.tableNumber}
                      onChange={(e) => handleSaleFormChange("tableNumber", e.target.value)}
                    />
                  </div>
                )}

                {(saleForm.saleType === "delivery" || saleForm.saleType === "pickup") && (
                  <div>
                    <label style={styles.label}>Cliente</label>
                    <input
                      style={styles.input}
                      placeholder="Nombre del cliente"
                      value={saleForm.customerName}
                      onChange={(e) => handleSaleFormChange("customerName", e.target.value)}
                    />
                  </div>
                )}

                {saleForm.saleType === "delivery" && (
                  <>
                    <div>
                      <label style={styles.label}>Teléfono</label>
                      <input
                        style={styles.input}
                        placeholder="Número de contacto"
                        value={saleForm.customerPhone}
                        onChange={(e) => handleSaleFormChange("customerPhone", e.target.value)}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Dirección</label>
                      <input
                        style={styles.input}
                        placeholder="Dirección del domicilio"
                        value={saleForm.deliveryAddress}
                        onChange={(e) => handleSaleFormChange("deliveryAddress", e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div style={styles.fullWidth}>
                  <label style={styles.label}>Notas</label>
                  <textarea
                    style={styles.textarea}
                    placeholder="Indicaciones adicionales para la orden"
                    value={saleForm.notes}
                    onChange={(e) => handleSaleFormChange("notes", e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Agregar productos</h3>
                  <p style={styles.sectionText}>
                    Selecciona productos disponibles y arma el pedido.
                  </p>
                </div>
              </div>

              <div style={styles.productPicker}>
                <div style={styles.productPickerMain}>
                  <label style={styles.label}>Producto</label>
                  <select
                    style={styles.select}
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                  >
                    <option value="">Selecciona un producto</option>
                    {availableProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} · ${Number(product.price).toFixed(2)} · Stock {product.stock}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={styles.productPickerQty}>
                  <label style={styles.label}>Cantidad</label>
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
                  <button style={styles.primaryButton} onClick={addToCart}>
                    Agregar
                  </button>
                </div>
              </div>

              {cart.length === 0 ? (
                <div style={styles.emptyState}>
                  Aún no has agregado productos al pedido.
                </div>
              ) : (
                <div style={styles.cartWrapper}>
                  {cart.map((item) => (
                    <div key={item.product_id} style={styles.cartRow}>
                      <div style={styles.cartInfo}>
                        <strong style={styles.cartName}>{item.product_name}</strong>
                        <span style={styles.cartMeta}>
                          ${Number(item.unit_price).toFixed(2)} c/u
                        </span>
                      </div>

                      <div style={styles.qtyControl}>
                        <button
                          style={styles.qtyButton}
                          onClick={() => decreaseCartItem(item.product_id)}
                        >
                          −
                        </button>
                        <span style={styles.qtyValue}>{item.quantity}</span>
                        <button
                          style={styles.qtyButton}
                          onClick={() => increaseCartItem(item.product_id)}
                        >
                          +
                        </button>
                      </div>

                      <div style={styles.cartAmount}>
                        ${Number(item.line_total).toFixed(2)}
                      </div>

                      <button
                        style={styles.removeButton}
                        onClick={() => removeFromCart(item.product_id)}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}

                  <div style={styles.cartFooter}>
                    <button style={styles.lightButton} onClick={clearCart}>
                      Vaciar carrito
                    </button>

                    <div style={styles.totalBox}>
                      <span style={styles.totalLabel}>Subtotal</span>
                      <strong style={styles.totalValue}>
                        ${cartSubtotal.toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={styles.rightColumn}>
            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Cobro inicial</h3>
                  <p style={styles.sectionText}>
                    Puedes dejar la orden sin pago o registrar un cobro inicial.
                  </p>
                </div>
              </div>

              <div style={styles.toggleRow}>
                <label style={styles.toggleLabel}>
                  <input
                    type="checkbox"
                    checked={includePayments}
                    onChange={(e) => setIncludePayments(e.target.checked)}
                  />
                  <span style={styles.toggleText}>Registrar pago inicial</span>
                </label>
              </div>

              {!includePayments ? (
                <div style={styles.infoPanel}>
                  La orden se guardará sin pago y podrás cobrarla después desde el módulo de Órdenes.
                </div>
              ) : (
                <div>
                  {payments.map((payment, index) => (
                    <div key={index} style={styles.paymentRow}>
                      <div>
                        <label style={styles.label}>Método</label>
                        <select
                          style={styles.select}
                          value={payment.method}
                          onChange={(e) =>
                            handlePaymentChange(index, "method", e.target.value)
                          }
                        >
                          <option value="cash">Efectivo</option>
                          <option value="card">Tarjeta</option>
                          <option value="transfer">Transferencia</option>
                          <option value="nequi">Nequi</option>
                          <option value="daviplata">Daviplata</option>
                        </select>
                      </div>

                      <div>
                        <label style={styles.label}>Monto</label>
                        <input
                          style={styles.input}
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={payment.amount}
                          onChange={(e) =>
                            handlePaymentChange(index, "amount", e.target.value)
                          }
                        />
                      </div>

                      <div style={styles.paymentAction}>
                        <button
                          style={styles.removePaymentButton}
                          onClick={() => removePaymentRow(index)}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}

                  <button style={styles.lightButton} onClick={addPaymentRow}>
                    Añadir método de pago
                  </button>

                  <div style={styles.paymentSummary}>
                    <div style={styles.summaryItem}>
                      <span>Total orden</span>
                      <strong>${cartSubtotal.toFixed(2)}</strong>
                    </div>
                    <div style={styles.summaryItem}>
                      <span>Total pagos</span>
                      <strong>${paymentsTotal.toFixed(2)}</strong>
                    </div>
                    <div style={styles.summaryItem}>
                      <span>Saldo pendiente</span>
                      <strong
                        style={{
                          color:
                            balancePreview > 0
                              ? "#b45309"
                              : balancePreview < 0
                              ? "#b91c1c"
                              : "#15803d",
                        }}
                      >
                        ${balancePreview.toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Acciones de la orden</h3>
                  <p style={styles.sectionText}>
                    Guarda la orden abierta o registra el cobro inicial de una vez.
                  </p>
                </div>
              </div>

              <div style={styles.actionButtons}>
                <button
                  style={styles.primaryButton}
                  disabled={saving || !cashSession}
                  onClick={() => createOrder({ withPayments: false })}
                >
                  {saving ? "Guardando..." : "Guardar orden"}
                </button>

                <button
                  style={styles.successButton}
                  disabled={saving || !cashSession}
                  onClick={() => createOrder({ withPayments: true })}
                >
                  {saving ? "Procesando..." : "Guardar y cobrar"}
                </button>
              </div>

              <div style={styles.infoList}>
                <div style={styles.infoPanel}>
                  <strong>Guardar orden:</strong> crea la orden sin registrar pago.
                </div>
                <div style={styles.infoPanel}>
                  <strong>Guardar y cobrar:</strong> crea la orden y registra un pago inicial.
                </div>
                <div style={styles.infoPanel}>
                  <strong>Después:</strong> podrás continuar el flujo desde Órdenes.
                </div>
              </div>
            </div>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Atajos rápidos</h3>
                  <p style={styles.sectionText}>
                    Navega a las vistas operativas más importantes.
                  </p>
                </div>
              </div>

              <div style={styles.quickLinks}>
                <button style={styles.lightButton} onClick={() => navigate("/orders")}>
                  Ver órdenes
                </button>
                <button style={styles.lightButton} onClick={() => navigate("/finances")}>
                  Ver finanzas
                </button>
                <button style={styles.lightButton} onClick={() => navigate("/products")}>
                  Ver productos
                </button>
                <button style={styles.lightButton} onClick={() => navigate("/dashboard")}>
                  Ir al dashboard
                </button>
              </div>
            </div>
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

const styles = {
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    marginBottom: 20,
    flexWrap: "wrap",
  },
  title: {
    margin: 0,
    fontSize: "30px",
    fontWeight: "800",
    color: "var(--text)",
  },
  text: {
    marginTop: 8,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: 720,
  },
  secondaryHeaderButton: {
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    borderRadius: 12,
    padding: "12px 16px",
    cursor: "pointer",
    fontWeight: "600",
  },
  errorBox: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    padding: "14px 16px",
    borderRadius: 14,
    marginBottom: 18,
  },
  successBox: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
    padding: "14px 16px",
    borderRadius: 14,
    marginBottom: 18,
  },
  pageGrid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.5fr) minmax(320px, 0.9fr)",
    gap: 20,
    alignItems: "start",
  },
  leftColumn: {
    display: "grid",
    gap: 20,
  },
  rightColumn: {
    display: "grid",
    gap: 20,
  },
  card: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 20,
    padding: 22,
    boxShadow: "var(--shadow-sm)",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 18,
    flexWrap: "wrap",
  },
  sectionTitle: {
    margin: 0,
    fontSize: 20,
    color: "var(--text)",
    fontWeight: 700,
  },
  sectionText: {
    marginTop: 6,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.5,
  },
  openBadge: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
    borderRadius: 999,
    padding: "8px 12px",
    fontSize: 13,
    fontWeight: 700,
  },
  loadingText: {
    margin: 0,
    color: "var(--text-muted)",
  },
  cashSummary: {
    display: "grid",
    gap: 16,
  },
  cashInfoGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 14,
  },
  cashInfoItem: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
    display: "grid",
    gap: 8,
  },
  infoLabel: {
    color: "var(--text-muted)",
    fontSize: 13,
  },
  infoValue: {
    color: "var(--text)",
    fontSize: 16,
  },
  cashActions: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
  },
  cashOpenForm: {
    display: "grid",
    gap: 16,
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: 16,
  },
  fullWidth: {
    gridColumn: "1 / -1",
  },
  label: {
    display: "block",
    marginBottom: 8,
    color: "var(--text)",
    fontSize: 14,
    fontWeight: 600,
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    outline: "none",
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
  },
  select: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    outline: "none",
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
  },
  textarea: {
    width: "100%",
    minHeight: 96,
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    outline: "none",
    boxSizing: "border-box",
    resize: "vertical",
    fontFamily: "inherit",
    background: "var(--surface)",
    color: "var(--text)",
  },
  productPicker: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 120px 140px",
    gap: 14,
    alignItems: "end",
  },
  productPickerMain: {
    minWidth: 0,
  },
  productPickerQty: {
    minWidth: 0,
  },
  productPickerAction: {
    minWidth: 0,
  },
  cartWrapper: {
    display: "grid",
    gap: 12,
  },
  cartRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.5fr) auto auto auto",
    gap: 12,
    alignItems: "center",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
  },
  cartInfo: {
    minWidth: 0,
    display: "grid",
    gap: 6,
  },
  cartName: {
    color: "var(--text)",
  },
  cartMeta: {
    color: "var(--text-muted)",
    fontSize: 13,
  },
  qtyControl: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  qtyButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontSize: 18,
    lineHeight: 1,
  },
  qtyValue: {
    minWidth: 20,
    textAlign: "center",
    fontWeight: 700,
    color: "var(--text)",
  },
  cartAmount: {
    fontWeight: 700,
    color: "var(--text)",
    whiteSpace: "nowrap",
  },
  removeButton: {
    border: "1px solid var(--danger)",
    background: "var(--danger-soft)",
    color: "var(--danger)",
    borderRadius: 10,
    padding: "10px 12px",
    cursor: "pointer",
    fontWeight: 600,
  },
  cartFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    marginTop: 8,
  },
  totalBox: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border-strong)",
    color: "var(--text)",
    borderRadius: 14,
    padding: "12px 16px",
    display: "grid",
    gap: 4,
    minWidth: 170,
  },
  totalLabel: {
    color: "var(--text-muted)",
    fontSize: 13,
  },
  totalValue: {
    fontSize: 22,
  },
  toggleRow: {
    marginBottom: 16,
  },
  toggleLabel: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    cursor: "pointer",
  },
  toggleText: {
    color: "var(--text)",
    fontWeight: 600,
  },
  paymentRow: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr auto",
    gap: 12,
    alignItems: "end",
    marginBottom: 14,
  },
  paymentAction: {
    display: "flex",
    alignItems: "end",
  },
  removePaymentButton: {
    border: "1px solid var(--danger)",
    background: "var(--danger-soft)",
    color: "var(--danger)",
    borderRadius: 10,
    padding: "12px 14px",
    cursor: "pointer",
    fontWeight: 600,
  },
  paymentSummary: {
    marginTop: 16,
    display: "grid",
    gap: 10,
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
  },
  summaryItem: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    color: "var(--text)",
  },
  actionButtons: {
    display: "grid",
    gap: 12,
  },
  primaryButton: {
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    borderRadius: 12,
    padding: "14px 16px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 15,
  },
  successButton: {
    border: "none",
    background: "var(--success)",
    color: "var(--bg)",
    borderRadius: 12,
    padding: "14px 16px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 15,
  },
  lightButton: {
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    borderRadius: 12,
    padding: "12px 14px",
    cursor: "pointer",
    fontWeight: 600,
  },
  infoList: {
    display: "grid",
    gap: 10,
    marginTop: 16,
  },
  infoPanel: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    borderRadius: 12,
    padding: "12px 14px",
    lineHeight: 1.5,
  },
  quickLinks: {
    display: "grid",
    gap: 10,
  },
  emptyState: {
    background: "var(--bg-soft)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    borderRadius: 14,
    padding: "18px 16px",
    textAlign: "center",
  },
};

export default Sales;