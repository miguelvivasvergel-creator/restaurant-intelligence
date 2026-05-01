import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import ReceiptTicket from "../components/ReceiptTicket";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { toast } from "../store/useToastStore";
import { useWebSocket } from "../hooks/useWebSocket";

const emptyPaymentRow = { method: "cash", amount: "" };
const emptyAddProductForm = { productId: "", quantity: "1" };

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

const getTodayInputValue = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const shiftDateInputValue = (dateStr, days) => {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const buildDayRange = (dateStr) => {
  // Ajuste para capturar pedidos nocturnos debido al desfase UTC/Local (-5h)
  // Expandimos el rango hasta la mañana del día siguiente UTC
  const date = new Date(`${dateStr}T00:00:00`);
  const nextDay = new Date(date);
  nextDay.setDate(nextDay.getDate() + 1);
  const nextDayStr = nextDay.toISOString().split('T')[0];

  return {
    start: `${dateStr}T00:00:00`,
    end: `${nextDayStr}T06:00:00`, // Captura pedidos hasta las 1am local (6am UTC)
  };
};

const formatSelectedDateLabel = (dateStr) => {
  const today = getTodayInputValue();
  const yesterday = shiftDateInputValue(today, -1);

  if (dateStr === today) return "Órdenes de hoy";
  if (dateStr === yesterday) return "Órdenes de ayer";

  const date = new Date(`${dateStr}T00:00:00`);
  return `Órdenes del ${date.toLocaleDateString()}`;
};

const Orders = ({ isComponent = false }) => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [ticketOrder, setTicketOrder] = useState(null);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [newPayments, setNewPayments] = useState([{ ...emptyPaymentRow }]);

  const [addProductForms, setAddProductForms] = useState({});

  const [selectedDate, setSelectedDate] = useState(getTodayInputValue());

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [saleTypeFilter, setSaleTypeFilter] = useState("");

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

  const loadOrders = async (restId, dateValue) => {
    const { start, end } = buildDayRange(dateValue);
    const orders = await salesService.getAll(restId, {
      start_date: start,
      end_date: end,
    });
    setOrders(orders || []);
  };

  const loadProducts = async () => {
    const products = await productsService.getAll();
    setProducts(products || []);
  };

  const loadAll = async (dateValue = selectedDate) => {
    try {
      setLoading(true);
      setError("");

      const restId = await loadRestaurant();
      if (!restId) return;

      await Promise.all([loadOrders(restId, dateValue), loadProducts()]);
    } catch (err) {
      console.log(err);
      setError("No se pudieron cargar las órdenes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(selectedDate);
  }, [selectedDate]);


  // Sincronización en tiempo real vía WebSockets
  useWebSocket(restaurantId, (message) => {
    if (message.type === "SALE_CREATED" || message.type === "SALE_UPDATED") {
      loadOrders(restaurantId, selectedDate);
    }
  });

  const filteredOrders = useMemo(() => {
    let list = [...orders];

    if (search.trim()) {
      const term = search.toLowerCase();

      list = list.filter((order) => {
        return (
          order.invoice_number?.toLowerCase().includes(term) ||
          order.customer_name?.toLowerCase().includes(term) ||
          order.customer_phone?.toLowerCase().includes(term) ||
          order.delivery_address?.toLowerCase().includes(term) ||
          order.attendant_name?.toLowerCase().includes(term) ||
          order.table_number?.toLowerCase().includes(term) ||
          order.sale_type?.toLowerCase().includes(term) ||
          order.status?.toLowerCase().includes(term)
        );
      });
    }

    if (statusFilter) {
      list = list.filter((order) => order.status === statusFilter);
    }

    if (paymentFilter) {
      list = list.filter((order) =>
        (order.payments || []).some(
          (payment) => payment.payment_method === paymentFilter
        )
      );
    }

    if (saleTypeFilter) {
      list = list.filter((order) => order.sale_type === saleTypeFilter);
    }

    return list;
  }, [orders, search, statusFilter, paymentFilter, saleTypeFilter]);

  const groupedOrders = useMemo(() => {
    const groups = {
      creada: [],
      confirmada: [],
      preparando: [],
      lista: [],
      entregada: [],
      cancelada: [],
    };

    filteredOrders.forEach((order) => {
      if (groups[order.status]) {
        groups[order.status].push(order);
      } else {
        groups.creada.push(order);
      }
    });

    return groups;
  }, [filteredOrders]);

  const generalMetrics = useMemo(() => {
    let totalRevenue = 0;
    let totalCollected = 0;

    filteredOrders.forEach((order) => {
      totalRevenue += Number(order.total || 0);
      (order.payments || []).forEach((payment) => {
        totalCollected += Number(payment.amount || 0);
      });
    });

    return {
      totalOrders: filteredOrders.length,
      totalRevenue,
      totalCollected,
      pending: totalRevenue - totalCollected,
    };
  }, [filteredOrders]);

  const getPaymentInfo = (order) => {
    const totalPaid = (order.payments || []).reduce(
      (acc, p) => acc + Number(p.amount || 0),
      0
    );

    const balance = Number(order.total || 0) - totalPaid;

    const paymentStatus =
      totalPaid === 0
        ? "pendiente"
        : balance > 0
        ? "parcial"
        : "pagado";

    return { totalPaid, balance, paymentStatus };
  };

  const getNextActions = (order) => {
    const status = order.status;
    const { balance } = getPaymentInfo(order);

    if (status === "creada") {
      return [
        { label: "Confirmar", status: "confirmada", variant: "primary" },
        { label: "Cancelar", status: "cancelada", variant: "danger" },
      ];
    }

    if (status === "confirmada") {
      return [
        { label: "Pasar a preparación", status: "preparando", variant: "primary" },
        { label: "Cancelar", status: "cancelada", variant: "danger" },
      ];
    }

    if (status === "preparando") {
      return [{ label: "Marcar lista", status: "lista", variant: "primary" }];
    }

    if (status === "lista") {
      return [
        {
          label: balance > 0 ? "Entregar (pendiente pago)" : "Entregar",
          status: "entregada",
          variant: "success",
        },
      ];
    }

    return [];
  };

  const toggleExpand = (orderId) => {
    setExpandedOrderId((prev) => (prev === orderId ? null : orderId));

    setAddProductForms((prev) => ({
      ...prev,
      [orderId]: prev[orderId] || { ...emptyAddProductForm },
    }));
  };

  const updateStatus = async (orderId, newStatus) => {
    try {
      setError("");
      setSuccess("");

      await salesService.updateStatus(orderId, newStatus);

      toast.success("Estado actualizado");
      await loadAll(selectedDate);
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo actualizar el estado";
      toast.error(msg);
    }
  };

  const handleRegisterPayment = async () => {
    try {
      setError("");
      setSuccess("");

      if (!selectedOrder) return;

      const validPayments = newPayments.filter(
        (payment) => payment.method && Number(payment.amount) > 0
      );

      if (validPayments.length === 0) {
        toast.error("Debes ingresar al menos un pago válido");
        return;
      }

      await salesService.addPayment(selectedOrder.id, validPayments);

      setPaymentModalOpen(false);
      setSelectedOrder(null);
      setNewPayments([{ ...emptyPaymentRow }]);
      toast.success("Pago registrado");
      await loadAll(selectedDate);
    } catch (err) {
      const msg = err.response?.data?.detail || "Error registrando pago";
      toast.error(msg);
    }
  };

  const handleAddProductFormChange = (orderId, field, value) => {
    setAddProductForms((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || { ...emptyAddProductForm }),
        [field]: value,
      },
    }));
  };

  const handleAddProductToOrder = async (orderId) => {
    try {
      setError("");
      setSuccess("");

      const form = addProductForms[orderId] || emptyAddProductForm;
      const productId = Number(form.productId);
      const quantity = Number(form.quantity);

      if (!productId) {
        toast.error("Debes seleccionar un producto");
        return;
      }

      if (!quantity || quantity <= 0) {
        toast.error("La cantidad debe ser mayor a 0");
        return;
      }

      await salesService.addProduct(orderId, productId, quantity);

      setAddProductForms((prev) => ({
        ...prev,
        [orderId]: { ...emptyAddProductForm },
      }));

      toast.success("Producto agregado");
      await loadAll(selectedDate);
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo agregar el producto";
      toast.error(msg);
    }
  };

  const statusBadgeStyles = {
    creada: {
      background: "#e0f2fe",
      color: "#0369a1",
      border: "1px solid #bae6fd",
    },
    confirmada: {
      background: "#fef3c7",
      color: "#b45309",
      border: "1px solid #fde68a",
    },
    preparando: {
      background: "#ede9fe",
      color: "#6d28d9",
      border: "1px solid #ddd6fe",
    },
    lista: {
      background: "#ccfbf1",
      color: "#0f766e",
      border: "1px solid #99f6e4",
    },
    entregada: {
      background: "#dcfce7",
      color: "#15803d",
      border: "1px solid #bbf7d0",
    },
    cancelada: {
      background: "#fee2e2",
      color: "#b91c1c",
      border: "1px solid #fecaca",
    },
  };

  const paymentBadgeStyles = {
    pendiente: {
      background: "#fee2e2",
      color: "#b91c1c",
      border: "1px solid #fecaca",
    },
    parcial: {
      background: "#fef3c7",
      color: "#b45309",
      border: "1px solid #fde68a",
    },
    pagado: {
      background: "#dcfce7",
      color: "#15803d",
      border: "1px solid #bbf7d0",
    },
  };

  const getActionButtonStyle = (variant) => {
    if (variant === "primary") return styles.primaryButton;
    if (variant === "success") return styles.successButton;
    if (variant === "danger") return styles.dangerButton;
    return styles.secondaryButton;
  };

  const statusLabels = {
    creada: "Creadas",
    confirmada: "Confirmadas",
    preparando: "Preparando",
    lista: "Listas",
    entregada: "Entregadas",
    cancelada: "Canceladas",
  };

  const selectedDateTitle = formatSelectedDateLabel(selectedDate);
  const content = (
    <div>
      <div style={styles.headerBlock}>
        <div>
          <h2 style={styles.pageTitle}>{selectedDateTitle}</h2>
          <p style={styles.pageText}>
            Gestiona el ciclo completo de cada orden, registra pagos y consulta histórico por día.
          </p>
        </div>

        <div style={styles.headerActions}>
          <button
            style={styles.secondaryButton}
            onClick={() => navigate("/finances")}
          >
            Ver finanzas
          </button>
          <button
            style={styles.primaryButton}
            onClick={() => navigate("/pos")}
          >
            Crear orden
          </button>
        </div>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}
      {success && <div style={styles.successBox}>{success}</div>}

      <div style={styles.dateCard}>
        <div style={styles.dateButtons}>
          <button
            style={styles.secondaryButton}
            onClick={() => setSelectedDate(getTodayInputValue())}
          >
            Hoy
          </button>
          <button
            style={styles.secondaryButton}
            onClick={() => setSelectedDate(shiftDateInputValue(getTodayInputValue(), -1))}
          >
            Ayer
          </button>
        </div>

        <div style={styles.datePickerBlock}>
          <label style={styles.dateLabel}>Buscar por fecha</label>
          <input
            type="date"
            style={styles.dateInput}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      <div style={styles.metricsGrid}>
        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Órdenes</span>
          <strong style={styles.metricValue}>{generalMetrics.totalOrders}</strong>
        </div>
        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Facturación</span>
          <strong style={styles.metricValue}>
            {formatCurrency(generalMetrics.totalRevenue)}
          </strong>
        </div>
        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Cobrado</span>
          <strong style={styles.metricValue}>
            {formatCurrency(generalMetrics.totalCollected)}
          </strong>
        </div>
        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Pendiente</span>
          <strong style={styles.metricValue}>
            {formatCurrency(generalMetrics.pending)}
          </strong>
        </div>
      </div>

      <div style={styles.filtersCard}>
        <input
          style={styles.searchInput}
          placeholder="Buscar por factura, cliente, mesa, mesero, dirección, estado..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          style={styles.select}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Todos los estados</option>
          <option value="creada">Creada</option>
          <option value="confirmada">Confirmada</option>
          <option value="preparando">Preparando</option>
          <option value="lista">Lista</option>
          <option value="entregada">Entregada</option>
          <option value="cancelada">Cancelada</option>
        </select>

        <select
          style={styles.select}
          value={saleTypeFilter}
          onChange={(e) => setSaleTypeFilter(e.target.value)}
        >
          <option value="">Todos los tipos</option>
          <option value="onsite">Presencial</option>
          <option value="delivery">Delivery</option>
          <option value="pickup">Pickup</option>
        </select>

        <select
          style={styles.select}
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
        >
          <option value="">Todos los pagos</option>
          <option value="cash">Efectivo</option>
          <option value="card">Tarjeta</option>
          <option value="transfer">Transferencia</option>
          <option value="nequi">Nequi</option>
          <option value="daviplata">Daviplata</option>
        </select>
      </div>

      {loading ? (
        <div style={styles.emptyState}>Cargando órdenes...</div>
      ) : filteredOrders.length === 0 ? (
        <div style={styles.emptyState}>
          No hay órdenes registradas para esta fecha.
        </div>
      ) : (
        <div style={styles.groupsWrapper}>
          {Object.entries(groupedOrders).map(([statusKey, statusOrders]) => {
            if (statusOrders.length === 0) return null;

            return (
              <div key={statusKey} style={styles.groupSection}>
                <div style={styles.groupHeader}>
                  <h3 style={styles.groupTitle}>{statusLabels[statusKey]}</h3>
                  <span style={styles.groupCount}>{statusOrders.length}</span>
                </div>

                <div style={styles.ordersList}>
                  {statusOrders.map((order) => {
                    const isExpanded = expandedOrderId === order.id;
                    const { totalPaid, balance, paymentStatus } = getPaymentInfo(order);
                    const isFinal = ["entregada", "cancelada"].includes(order.status);
                    const canEditItems = ["creada", "confirmada"].includes(order.status);
                    const actions = getNextActions(order);

                    return (
                      <div key={order.id} style={styles.orderCard}>
                        <div style={styles.orderHeader}>
                          <div style={styles.orderMainInfo}>
                            <div style={styles.invoiceRow}>
                              <h3 style={styles.invoiceTitle}>{order.invoice_number}</h3>

                              <span
                                style={{
                                  ...styles.badge,
                                  ...(statusBadgeStyles[order.status] ||
                                    statusBadgeStyles.creada),
                                }}
                              >
                                {order.status}
                              </span>

                              <span
                                style={{
                                  ...styles.badge,
                                  ...(paymentBadgeStyles[paymentStatus] ||
                                    paymentBadgeStyles.pendiente),
                                }}
                              >
                                {paymentStatus}
                              </span>
                            </div>

                            <p style={styles.orderMeta}>
                              {order.created_at ? new Date(order.created_at.endsWith('Z') ? order.created_at : order.created_at + 'Z').toLocaleString('es-CO', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true
                              }) : 'Fecha no disponible'} · {order.sale_type}
                              {order.table_number ? ` · Mesa ${order.table_number}` : ""}
                              {order.attendant_name
                                ? ` · Atiende: ${order.attendant_name}`
                                : ""}
                            </p>

                            <p style={styles.orderSubMeta}>
                              Cliente: {order.customer_name || "Consumidor final"}
                              {order.customer_phone ? ` · Tel: ${order.customer_phone}` : ""}
                            </p>

                            {order.delivery_address && (
                              <p style={styles.addressText}>
                                Dirección: {order.delivery_address}
                              </p>
                            )}
                          </div>

                          <div style={styles.orderAmounts}>
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Total</span>
                              <strong style={styles.amountValue}>
                                {formatCurrency(order.total)}
                              </strong>
                            </div>
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Pagado</span>
                              <strong style={styles.amountValue}>
                                {formatCurrency(totalPaid)}
                              </strong>
                            </div>
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Saldo</span>
                              <strong
                                style={{
                                  ...styles.amountValue,
                                  color: balance > 0 ? "#b45309" : "#15803d",
                                }}
                              >
                                {formatCurrency(balance)}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div style={styles.orderActionsTop}>
                          <button
                            style={styles.secondaryButton}
                            onClick={() => toggleExpand(order.id)}
                          >
                            {isExpanded ? "Ocultar detalle" : "Ver detalle"}
                          </button>

                          <button
                            style={styles.secondaryButton}
                            onClick={() => setTicketOrder(order)}
                          >
                            Ver ticket
                          </button>

                          {!isFinal && balance > 0 && (
                            <button
                              style={styles.primaryButton}
                              onClick={() => {
                                setSelectedOrder(order);
                                setPaymentModalOpen(true);
                              }}
                            >
                              Registrar pago
                            </button>
                          )}
                        </div>

                        {isExpanded && (
                          <div style={styles.expandedSection}>
                            <div style={styles.expandedGrid}>
                              <div style={styles.block}>
                                <h4 style={styles.blockTitle}>Productos de la orden</h4>

                                {!order.details || order.details.length === 0 ? (
                                  <div style={styles.lightEmpty}>
                                    No hay productos en la orden.
                                  </div>
                                ) : (
                                  <div style={styles.detailsList}>
                                    {order.details.map((detail) => (
                                      <div key={detail.id} style={styles.detailRow}>
                                        <div>
                                          <strong>{detail.product_name}</strong>
                                          <p style={styles.detailMeta}>
                                            {detail.quantity} x{" "}
                                            {formatCurrency(detail.unit_price)}
                                          </p>
                                        </div>
                                        <strong>
                                          {formatCurrency(detail.line_total)}
                                        </strong>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {canEditItems && (
                                  <div style={styles.addProductCard}>
                                    <h5 style={styles.smallTitle}>Agregar producto</h5>

                                    <div style={styles.addProductGrid}>
                                      <select
                                        style={styles.select}
                                        value={addProductForms[order.id]?.productId || ""}
                                        onChange={(e) =>
                                          handleAddProductFormChange(
                                            order.id,
                                            "productId",
                                            e.target.value
                                          )
                                        }
                                      >
                                        <option value="">Selecciona un producto</option>
                                        {products.map((product) => (
                                          <option key={product.id} value={product.id}>
                                            {product.name} ·{" "}
                                            {formatCurrency(product.price)} · Stock{" "}
                                            {product.stock}
                                          </option>
                                        ))}
                                      </select>

                                      <input
                                        style={styles.input}
                                        type="number"
                                        min="1"
                                        value={addProductForms[order.id]?.quantity || "1"}
                                        onChange={(e) =>
                                          handleAddProductFormChange(
                                            order.id,
                                            "quantity",
                                            e.target.value
                                          )
                                        }
                                      />

                                      <button
                                        style={styles.primaryButton}
                                        onClick={() =>
                                          handleAddProductToOrder(order.id)
                                        }
                                      >
                                        Agregar
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {!canEditItems && (
                                  <div style={styles.noteBoxNeutral}>
                                    En este estado ya no se pueden modificar los
                                    productos de la orden.
                                  </div>
                                )}
                              </div>

                              <div style={styles.block}>
                                <h4 style={styles.blockTitle}>Pagos registrados</h4>

                                {!order.payments || order.payments.length === 0 ? (
                                  <div style={styles.lightEmpty}>
                                    Aún no se han registrado pagos.
                                  </div>
                                ) : (
                                  <div style={styles.detailsList}>
                                    {order.payments.map((payment, index) => (
                                      <div
                                        key={`${order.id}-payment-${index}`}
                                        style={styles.detailRow}
                                      >
                                        <div>
                                          <strong>{payment.payment_method}</strong>
                                          <p style={styles.detailMeta}>
                                            {payment.created_at ? new Date(payment.created_at.endsWith('Z') ? payment.created_at : payment.created_at + 'Z').toLocaleString('es-CO', {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                              hour12: true
                                            }) : 'Hora no disponible'}
                                          </p>
                                        </div>
                                        <strong>
                                          {formatCurrency(payment.amount)}
                                        </strong>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {!isFinal && actions.length > 0 && (
                              <div style={styles.statusSection}>
                                <div style={styles.statusHeader}>
                                  <h4 style={styles.blockTitle}>Cambiar estado</h4>
                                  <p style={styles.statusHelpText}>
                                    Selecciona la siguiente acción para avanzar la
                                    orden en el flujo.
                                  </p>
                                </div>

                                <div style={styles.statusButtons}>
                                  {actions.map((action) => (
                                    <button
                                      key={action.status}
                                      style={getActionButtonStyle(action.variant)}
                                      onClick={() =>
                                        updateStatus(order.id, action.status)
                                      }
                                    >
                                      {action.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {order.status === "lista" && balance > 0 && (
                              <div style={styles.warningBox}>
                                ⚠️ Esta orden tiene un saldo pendiente de{" "}
                                <strong>{formatCurrency(balance)}</strong>. Para
                                entregarla, asegúrate de registrar el pago completo.
                              </div>
                            )}

                            {isFinal && (
                              <div style={styles.noteBoxNeutral}>
                                Esta orden ya está finalizada o cancelada. No se
                                permiten más cambios de estado.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {paymentModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.modalTitle}>Registrar pago</h2>
                <p style={styles.modalText}>
                  Orden: {selectedOrder?.invoice_number} · Pendiente:{" "}
                  {formatCurrency(getPaymentInfo(selectedOrder).balance)}
                </p>
              </div>
              <button
                style={styles.closeButton}
                onClick={() => {
                  setPaymentModalOpen(false);
                  setSelectedOrder(null);
                  setNewPayments([{ ...emptyPaymentRow }]);
                }}
              >
                &times;
              </button>
            </div>

            <div style={styles.modalBody}>
              {newPayments.map((p, idx) => (
                <div key={idx} style={styles.paymentRow}>
                  <select
                    style={styles.select}
                    value={p.method}
                    onChange={(e) => {
                      const updated = [...newPayments];
                      updated[idx].method = e.target.value;
                      setNewPayments(updated);
                    }}
                  >
                    <option value="cash">Efectivo</option>
                    <option value="card">Tarjeta</option>
                    <option value="transfer">Transferencia</option>
                    <option value="nequi">Nequi</option>
                    <option value="daviplata">Daviplata</option>
                  </select>

                  <input
                    style={styles.input}
                    type="number"
                    placeholder="Monto"
                    value={p.amount}
                    onChange={(e) => {
                      const updated = [...newPayments];
                      updated[idx].amount = e.target.value;
                      setNewPayments(updated);
                    }}
                  />

                  <button
                    style={styles.removeSmallButton}
                    onClick={() => {
                      if (newPayments.length === 1) return;
                      const updated = [...newPayments];
                      updated.splice(idx, 1);
                      setNewPayments(updated);
                    }}
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>

            <div style={styles.modalFooter}>
              <button
                style={styles.secondaryButton}
                onClick={() => {
                  setNewPayments([...newPayments, { ...emptyPaymentRow }]);
                }}
              >
                Añadir método
              </button>
              <button style={styles.primaryButton} onClick={handleRegisterPayment}>
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {ticketOrder && (
        <ReceiptTicket sale={ticketOrder} onClose={() => setTicketOrder(null)} />
      )}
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
  headerBlock: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  headerActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  pageTitle: {
    marginTop: 0,
    marginBottom: "8px",
    fontSize: "30px",
    color: "var(--text)",
  },
  pageText: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: "760px",
  },
  errorBox: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "18px",
  },
  successBox: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "18px",
  },
  dateCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
    marginBottom: "20px",
    display: "flex",
    justifyContent: "space-between",
    gap: "16px",
    alignItems: "center",
    flexWrap: "wrap",
    boxShadow: "var(--shadow-sm)",
  },
  dateButtons: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  datePickerBlock: {
    display: "grid",
    gap: "8px",
  },
  dateLabel: {
    color: "var(--text-muted)",
    fontSize: "13px",
    fontWeight: "700",
  },
  dateInput: {
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "14px",
    marginBottom: "20px",
  },
  metricCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: "8px",
  },
  metricLabel: {
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  metricValue: {
    color: "var(--text)",
    fontSize: "24px",
  },
  filtersCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.5fr) repeat(3, minmax(160px, 1fr))",
    gap: "12px",
    marginBottom: "20px",
    boxShadow: "var(--shadow-sm)",
  },
  searchInput: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
  },
  select: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    boxSizing: "border-box",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
  },
  groupsWrapper: {
    display: "grid",
    gap: "24px",
  },
  groupSection: {
    display: "grid",
    gap: "14px",
  },
  groupHeader: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  groupTitle: {
    margin: 0,
    color: "var(--text)",
    fontSize: "22px",
  },
  groupCount: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: "34px",
    height: "34px",
    padding: "0 10px",
    borderRadius: "999px",
    background: "var(--info)",
    color: "var(--bg)",
    fontWeight: "800",
  },
  ordersList: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  orderCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "22px",
    padding: "22px",
    boxShadow: "var(--shadow-sm)",
  },
  orderHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "18px",
    alignItems: "flex-start",
    flexWrap: "wrap",
  },
  orderMainInfo: {
    minWidth: 0,
    flex: 1,
  },
  invoiceRow: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
    marginBottom: "8px",
  },
  invoiceTitle: {
    margin: 0,
    color: "var(--text)",
    fontSize: "22px",
  },
  badge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "999px",
    padding: "7px 12px",
    fontSize: "12px",
    fontWeight: "700",
    textTransform: "capitalize",
  },
  orderMeta: {
    margin: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
  },
  orderSubMeta: {
    margin: "6px 0 0 0",
    color: "var(--text-muted)",
    lineHeight: 1.6,
  },
  addressText: {
    margin: "6px 0 0 0",
    color: "var(--text-muted)",
  },
  orderAmounts: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(120px, 1fr))",
    gap: "12px",
    minWidth: "360px",
  },
  amountBox: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "14px",
    display: "grid",
    gap: "6px",
  },
  amountLabel: {
    color: "var(--text-muted)",
    fontSize: "13px",
  },
  amountValue: {
    color: "var(--text)",
    fontSize: "18px",
  },
  orderActionsTop: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    marginTop: "18px",
  },
  expandedSection: {
    marginTop: "20px",
    borderTop: "1px solid var(--border)",
    paddingTop: "20px",
    display: "grid",
    gap: "20px",
  },
  expandedGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "18px",
  },
  block: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
  },
  blockTitle: {
    marginTop: 0,
    marginBottom: "14px",
    color: "var(--text)",
  },
  detailsList: {
    display: "grid",
    gap: "10px",
  },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    alignItems: "center",
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "12px 14px",
  },
  detailMeta: {
    margin: "4px 0 0 0",
    color: "var(--text-muted)",
    fontSize: "13px",
  },
  addProductCard: {
    marginTop: "16px",
    borderTop: "1px solid var(--border)",
    paddingTop: "16px",
  },
  smallTitle: {
    marginTop: 0,
    marginBottom: "12px",
    color: "var(--text)",
  },
  addProductGrid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 120px auto",
    gap: "10px",
    alignItems: "center",
  },
  summaryCard: {
    marginTop: "16px",
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "14px",
    display: "grid",
    gap: "10px",
  },
  summaryRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    color: "var(--text)",
  },
  statusSection: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
  },
  statusHeader: {
    marginBottom: "14px",
  },
  statusHelpText: {
    margin: 0,
    color: "var(--text-muted)",
    lineHeight: 1.5,
  },
  statusButtons: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  noteBox: {
    marginTop: "14px",
    background: "var(--info)",
    color: "var(--bg)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "12px 14px",
    lineHeight: 1.6,
  },
  warningBox: {
    marginTop: "14px",
    background: "var(--warning-soft)",
    color: "var(--warning)",
    border: "1px solid var(--warning)",
    borderRadius: "14px",
    padding: "12px 14px",
    lineHeight: 1.6,
  },
  noteBoxNeutral: {
    marginTop: "14px",
    background: "var(--surface)",
    color: "var(--text-muted)",
    border: "1px dashed var(--border-strong)",
    borderRadius: "14px",
    padding: "12px 14px",
    lineHeight: 1.6,
  },
  primaryButton: {
    padding: "12px 16px",
    borderRadius: "12px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
  },
  successButton: {
    padding: "12px 16px",
    borderRadius: "12px",
    border: "none",
    background: "var(--success)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
  },
  secondaryButton: {
    padding: "12px 16px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
  },
  dangerButton: {
    padding: "12px 16px",
    borderRadius: "12px",
    border: "1px solid var(--danger)",
    background: "var(--danger-soft)",
    color: "var(--danger)",
    cursor: "pointer",
    fontWeight: "700",
  },
  removeSmallButton: {
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid var(--danger)",
    background: "var(--danger-soft)",
    color: "var(--danger)",
    cursor: "pointer",
    fontWeight: "600",
    whiteSpace: "nowrap",
  },
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0, 0, 0, 0.7)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: "20px",
    zIndex: 9999,
  },
  modal: {
    width: "100%",
    maxWidth: "640px",
    background: "var(--surface)",
    borderRadius: "22px",
    padding: "22px",
    boxShadow: "var(--shadow-lg)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "14px",
    alignItems: "flex-start",
    marginBottom: "18px",
  },
  modalTitle: {
    margin: 0,
    color: "var(--text)",
  },
  modalText: {
    marginTop: "6px",
    marginBottom: 0,
    color: "var(--text-muted)",
  },
  closeButton: {
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    fontSize: "28px",
    lineHeight: 1,
    cursor: "pointer",
  },
  modalBody: {
    display: "grid",
    gap: "12px",
  },
  paymentRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(140px, 160px) auto",
    gap: "10px",
    alignItems: "center",
  },
  modalFooter: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "20px",
    flexWrap: "wrap",
  },
  emptyState: {
    padding: "20px",
    borderRadius: "16px",
    background: "var(--surface)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    textAlign: "center",
  },
  lightEmpty: {
    padding: "14px",
    borderRadius: "14px",
    background: "var(--surface)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    textAlign: "center",
  },
};

export default Orders;