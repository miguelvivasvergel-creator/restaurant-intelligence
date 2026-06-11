import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import ReceiptTicket from "../components/ReceiptTicket";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { salesService } from "../services/salesService";
import { staffService } from "../services/staffService";
import { deliveryService } from "../services/deliveryService";
import { toast } from "../store/useToastStore";
import {
  IconUserOutline,
  IconChat,
  IconEyeOpen,
  IconBike,
  IconSiren,
  IconMapPin,
  IconPackage,
  IconSmartphone,
} from "../components/ui/Icons";
import { useWebSocket } from "../hooks/useWebSocket";
import { IconPizza } from "../components/ui/Icons";
import { decodeToken } from "../utils/authUtils";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconPlus = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconCalendar = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const IconSearch = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const IconTicket = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="2" ry="2" /><path d="M12 2v20M2 12h20" />
  </svg>
);

const emptyPaymentRow = { method: "cash", amount: "" };
const emptyAddProductForm = { productId: "", quantity: "1" };

const formatCOP = (val) => {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val ?? 0);
};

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
  const date = new Date(`${dateStr}T00:00:00`);
  const nextDay = new Date(date);
  nextDay.setDate(nextDay.getDate() + 1);
  const nextDayStr = nextDay.toISOString().split('T')[0];

  return {
    start: `${dateStr}T00:00:00`,
    end: `${nextDayStr}T06:00:00`,
  };
};

const formatSelectedDateLabel = (dateStr) => {
  const today = getTodayInputValue();
  const yesterday = shiftDateInputValue(today, -1);

  if (dateStr === today) return "Órdenes de hoy";
  if (dateStr === yesterday) return "Órdenes de ayer";

  const date = new Date(`${dateStr}T00:00:00`);
  return `Órdenes del ${date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })}`;
};

const Orders = ({ isComponent = false }) => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [drivers, setDrivers] = useState([]);        // Staff with role Domicilio
  const [externalServices, setExternalServices] = useState([]); // Registered delivery companies

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [ticketOrder, setTicketOrder] = useState(null);
  const [proofModalImage, setProofModalImage] = useState(null);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [newPayments, setNewPayments] = useState([{ ...emptyPaymentRow }]);

  // Dispatch modal state
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchOrder, setDispatchOrder] = useState(null);
  const [dispatchTab, setDispatchTab] = useState("interno"); // "interno" | "externo"
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [dispatchLoading, setDispatchLoading] = useState(false);

  const [addProductForms, setAddProductForms] = useState({});

  const [selectedDate, setSelectedDate] = useState(getTodayInputValue());

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [saleTypeFilter, setSaleTypeFilter] = useState("");
  const [pausedPhones, setPausedPhones] = useState([]);
  const [userRole, setUserRole] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      const user = decodeToken(token);
      setUserRole(user?.role?.toLowerCase() || "");
    }
  }, []);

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

  const loadPausedSessions = async () => {
    try {
      const data = await salesService.getPausedSessions();
      setPausedPhones(data.paused_phones || []);
    } catch (err) {
      console.warn("No se pudieron cargar sesiones de WhatsApp pausadas.", err);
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

  const loadDriversAndServices = async (restId) => {
    try {
      const [allStaff, services] = await Promise.all([
        staffService.getAll(restId),
        deliveryService.getAll(),
      ]);
      setDrivers((allStaff || []).filter((s) => s.role === "Domicilio" && s.active));
      setExternalServices(services || []);
    } catch (err) {
      console.warn("No se pudieron cargar domiciliarios o mensajerías externas.", err);
    }
  };

  const loadAll = async (dateValue = selectedDate) => {
    try {
      setLoading(true);
      setError("");

      const restId = await loadRestaurant();
      if (!restId) return;

      await Promise.all([
        loadOrders(restId, dateValue),
        loadProducts(),
        loadDriversAndServices(restId),
        loadPausedSessions(),
      ]);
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
      // Refresh driver availability when a sale changes
      if (restaurantId) loadDriversAndServices(restaurantId);
    }
    if (message.type === "DELIVERY_ACCEPTED") {
      toast.success(
        `¡${message.service_name} aceptó el pedido ${message.invoice_number}! Conductor: ${message.driver_name || "asignado"}.`
      );
      loadOrders(restaurantId, selectedDate);
    }
    if (message.type === "DELIVERY_REJECTED") {
      toast.error(
        `${message.service_name} rechazó el pedido ${message.invoice_number}. Asigna otro servicio.`
      );
      loadOrders(restaurantId, selectedDate);
    }
    if (message.type === "SUPPORT_REQUESTED") {
      toast.warning(
        `El cliente ${message.customer_name} (${message.customer_phone}) solicita soporte humano en la caja. El bot ha sido pausado.`,
        { autoClose: false, closeOnClick: true }
      );
      loadPausedSessions();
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
      if (order.status !== 'cancelada') {
        totalRevenue += Number(order.total || 0);
        (order.payments || []).forEach((payment) => {
          totalCollected += Number(payment.amount || 0);
        });
      }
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

    const isManagerOrAdmin = ["admin", "administrador", "owner"].includes(userRole);
    const canCancel = isManagerOrAdmin || status === "creada";

    if (status === "creada") {
      if (order.payment_method === "transfer" && order.payment_proof) {
        return [
          { label: "Aprobar Pago", status: "confirmada", variant: "success" },
          ...(canCancel ? [{ label: "Rechazar Pago", status: "cancelada", variant: "danger" }] : []),
        ];
      }
      return [
        { label: "Confirmar", status: "confirmada", variant: "primary" },
        ...(canCancel ? [{ label: "Cancelar", status: "cancelada", variant: "danger" }] : []),
      ];
    }

    if (status === "confirmada") {
      return [
        { label: "Pasar a preparación", status: "preparando", variant: "primary" },
        ...(canCancel ? [{ label: "Cancelar", status: "cancelada", variant: "danger" }] : []),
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

  const handleDispatch = async () => {
    if (!dispatchOrder) return;
    if (dispatchTab === "interno" && !selectedDriverId) {
      toast.error("Selecciona un domiciliario de planta.");
      return;
    }
    if (dispatchTab === "externo" && !selectedServiceId) {
      toast.error("Selecciona una empresa de mensajería externa.");
      return;
    }
    try {
      setDispatchLoading(true);
      await salesService.dispatchOrder(dispatchOrder.id, {
        staffId: dispatchTab === "interno" ? Number(selectedDriverId) : null,
        deliveryServiceId: dispatchTab === "externo" ? Number(selectedServiceId) : null,
      });
      const label =
        dispatchTab === "interno"
          ? `Domiciliario asignado correctamente.`
          : `Solicitud enviada a la mensajería. Recibirás una notificación cuando acepten.`;
      toast.success(label);
      setDispatchModalOpen(false);
      setDispatchOrder(null);
      setSelectedDriverId("");
      setSelectedServiceId("");
      await loadAll(selectedDate);
    } catch (err) {
      let msg = "No se pudo despachar el pedido.";
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        msg = detail.map(d => d.msg).join(", ");
      } else if (typeof detail === "string") {
        msg = detail;
      }
      toast.error(msg);
    } finally {
      setDispatchLoading(false);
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
      background: "rgba(14,165,233,0.12)",
      color: "#38bdf8",
      border: "1px solid rgba(14,165,233,0.25)",
    },
    confirmada: {
      background: "rgba(217,119,6,0.12)",
      color: "#B45309",
      border: "1px solid rgba(217,119,6,0.25)",
    },
    preparando: {
      background: "rgba(168,85,247,0.12)",
      color: "#c084fc",
      border: "1px solid rgba(168,85,247,0.25)",
    },
    lista: {
      background: "rgba(20,184,166,0.12)",
      color: "#2dd4bf",
      border: "1px solid rgba(20,184,166,0.25)",
    },
    entregada: {
      background: "rgba(13,148,136,0.12)",
      color: "#0F766E",
      border: "1px solid rgba(13,148,136,0.25)",
    },
    cancelada: {
      background: "rgba(220,38,38,0.12)",
      color: "#DC2626",
      border: "1px solid rgba(220,38,38,0.25)",
    },
  };

  const paymentBadgeStyles = {
    pendiente: {
      background: "rgba(220,38,38,0.12)",
      color: "#DC2626",
      border: "1px solid rgba(220,38,38,0.25)",
    },
    parcial: {
      background: "rgba(217,119,6,0.12)",
      color: "#B45309",
      border: "1px solid rgba(217,119,6,0.25)",
    },
    pagado: {
      background: "rgba(13,148,136,0.12)",
      color: "#0F766E",
      border: "1px solid rgba(13,148,136,0.25)",
    },
  };

  const getActionButtonStyle = (variant) => {
    if (variant === "primary") return styles.primaryActionBtn;
    if (variant === "success") return styles.successActionBtn;
    if (variant === "danger") return styles.dangerActionBtn;
    return styles.secondaryActionBtn;
  };

  const statusLabels = {
    creada: "Creadas",
    confirmada: "Confirmadas",
    preparando: "Preparándose",
    lista: "Listas para Entregar",
    entregada: "Entregadas",
    cancelada: "Canceladas",
  };

  const selectedDateTitle = formatSelectedDateLabel(selectedDate);

  const headerActions = (
    <div style={styles.headerActions}>
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        style={styles.secondaryHeaderBtn}
        onClick={() => navigate("/finances")}
      >
        Ir a Finanzas
      </motion.button>
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        style={styles.primaryHeaderBtn}
        onClick={() => navigate("/pos")}
      >
        <IconPlus /> Crear Orden
      </motion.button>
    </div>
  );

  const content = (
    <div style={styles.ordersContainer}>
      <PageHeader
        title={selectedDateTitle}
        description="Panel operativo de control. Gestiona la preparación y el estado de pago de los pedidos en tiempo real."
        actions={headerActions}
      />

      {error && <div style={styles.errorBox}>{error}</div>}
      {success && <div style={styles.successBox}>{success}</div>}

      {/* Banner de clientes esperando soporte */}
      {pausedPhones.length > 0 && (
        <div style={styles.supportAlertBanner}>
          <div style={styles.supportAlertHeader}>
            <span style={{ display: "flex", color: "#DC2626" }}><IconUserOutline size={16} /></span>
            <span style={{ fontWeight: "700", color: "#DC2626" }}>Clientes esperando que una persona los atienda en WhatsApp:</span>
          </div>
          <div style={styles.supportAlertList}>
            {pausedPhones.map((phone) => {
              const matchingOrder = orders.find(o => o.customer_phone && o.customer_phone.replace(/\D/g, "") === phone);
              const displayName = matchingOrder ? matchingOrder.customer_name : "Cliente WhatsApp";
              return (
                <div key={phone} style={styles.supportAlertItem}>
                  <span><strong>{displayName}</strong> ({phone})</span>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <a
                      href={`https://wa.me/${phone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={styles.chatSupportBtn}
                    >
                      <IconChat size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Chatear
                    </a>
                    <button
                      onClick={async () => {
                        try {
                          await salesService.resetBotSession(phone);
                          toast.success("Bot de WhatsApp reactivado");
                          loadPausedSessions();
                        } catch (err) {
                          toast.error("Error al reactivar el bot");
                        }
                      }}
                      style={styles.reactivateBotBtn}
                    >
                      Reactivar Bot
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Date selector */}
      <div style={styles.dateSelectorRow}>
        <div style={styles.quickDateBtns}>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={{
              ...styles.quickDateBtn,
              ...(selectedDate === getTodayInputValue() ? styles.activeQuickDateBtn : {}),
            }}
            onClick={() => setSelectedDate(getTodayInputValue())}
          >
            Hoy
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={{
              ...styles.quickDateBtn,
              ...(selectedDate === shiftDateInputValue(getTodayInputValue(), -1) ? styles.activeQuickDateBtn : {}),
            }}
            onClick={() => setSelectedDate(shiftDateInputValue(getTodayInputValue(), -1))}
          >
            Ayer
          </motion.button>
        </div>

        <div style={styles.datePickerInputGroup}>
          <span style={styles.calendarIcon}><IconCalendar /></span>
          <input
            type="date"
            style={styles.dateInput}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      {/* Metrics Cards */}
      <div style={styles.metricsGrid} className="grid-4-resp">
        <MetricCard
          label="Pedidos Totales"
          value={generalMetrics.totalOrders}
          tone="primary"
        />
        <MetricCard
          label="Ingresos Registrados"
          value={formatCOP(generalMetrics.totalRevenue)}
          tone="default"
        />
        <MetricCard
          label="Monto Cobrado"
          value={formatCOP(generalMetrics.totalCollected)}
          tone="success"
        />
        <MetricCard
          label="Cuentas Pendientes"
          value={formatCOP(generalMetrics.pending)}
          tone="warning"
        />
      </div>

      {/* Filters */}
      <div style={styles.filtersBlock} className="grid-2-resp">
        <div style={styles.searchWrapper}>
          <span style={styles.searchIcon}><IconSearch /></span>
          <input
            style={styles.searchInput}
            placeholder="Buscar por factura, cliente, mesa o mesero..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={styles.selectsWrapper} className="grid-3-resp">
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
            <option value="">Tipo de servicio</option>
            <option value="onsite">Presencial</option>
            <option value="delivery">Delivery</option>
            <option value="pickup">Pickup</option>
          </select>

          <select
            style={styles.select}
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
          >
            <option value="">Método de pago</option>
            <option value="cash">Efectivo</option>
            <option value="card">Tarjeta</option>
            <option value="transfer">Transferencia</option>
            <option value="nequi">Nequi</option>
            <option value="daviplata">Daviplata</option>
          </select>
        </div>
      </div>

      {/* Orders body grouped */}
      {loading ? (
        <div style={styles.loadingState}>
          <span style={styles.spinner} />
          Cargando pedidos operativos…
        </div>
      ) : filteredOrders.length === 0 ? (
        <div style={{ padding: "40px 0" }}>
          <SectionCard>
            <EmptyState
              title="No hay pedidos registrados"
              description="No hay transacciones registradas para los filtros o la fecha seleccionada."
              action={
                <button style={styles.emptyActionBtn} onClick={() => navigate("/pos")}>
                  Registrar una venta
                </button>
              }
            />
          </SectionCard>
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
                      <motion.div
                        key={order.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        style={styles.orderCard}
                      >
                        <div style={styles.orderHeaderBox}>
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

                            {/* Indicador de progreso operativo sutil */}
                            {!["cancelada", "entregada"].includes(order.status) && (
                              <div style={{ display: "flex", gap: "4px", margin: "8px 0 10px 0", height: "3px", width: "160px" }}>
                                <div style={{ flex: 1, borderRadius: "2px", background: "#38bdf8", opacity: 1 }} title="Recibido" />
                                <div style={{ flex: 1, borderRadius: "2px", background: "#c084fc", opacity: ["preparando", "lista"].includes(order.status) ? 1 : 0.15 }} title="En Cocina" />
                                <div style={{ flex: 1, borderRadius: "2px", background: "#2dd4bf", opacity: ["lista"].includes(order.status) ? 1 : 0.15 }} title="Listo" />
                              </div>
                            )}

                            <p style={styles.orderMeta}>
                              {order.created_at ? new Date(order.created_at.endsWith('Z') ? order.created_at : order.created_at + 'Z').toLocaleString('es-CO', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true
                              }) : 'Fecha no disponible'} · {order.sale_type === "onsite" ? "Salón" : order.sale_type === "delivery" ? "Domicilio" : "Para Llevar"}
                              {order.table_number ? ` · Mesa ${order.table_number}` : ""}
                              {order.attendant_name ? ` · Mesero: ${order.attendant_name}` : ""}
                            </p>

                            <p style={styles.orderSubMeta}>
                              Cliente: <strong>{order.customer_name || "Consumidor Final"}</strong>
                              {order.customer_phone ? (
                                <>
                                  {" · Tel: "}
                                  <a
                                    href={`https://wa.me/${order.customer_phone.replace(/\D/g, "")}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      color: "var(--primary)",
                                      fontWeight: "800",
                                      textDecoration: "underline",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "3px",
                                      marginLeft: "2px"
                                    }}
                                    title="Abrir chat en WhatsApp"
                                  >
                                    <IconChat size={12} style={{ verticalAlign: "-2px", marginRight: 3 }} />{order.customer_phone}
                                  </a>
                                  {pausedPhones.includes(order.customer_phone.replace(/\D/g, "")) && (
                                    <button
                                      onClick={async (e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        try {
                                          await salesService.resetBotSession(order.customer_phone.replace(/\D/g, ""));
                                          toast.success("Bot de WhatsApp reactivado para este cliente");
                                          loadPausedSessions();
                                        } catch (err) {
                                          toast.error("Error al reactivar el bot");
                                        }
                                      }}
                                      style={styles.cardReactivateBotBtn}
                                    >
                                      Reactivar Bot
                                    </button>
                                  )}
                                </>
                              ) : ""}
                            </p>

                            {order.delivery_address && (
                              <p style={styles.addressText}>
                                Dirección: {order.delivery_address}
                              </p>
                            )}
                          </div>

                          <div style={styles.orderAmounts}>
                            {Number(order.delivery_fee) > 0 && (
                              <div style={styles.amountBox}>
                                <span style={styles.amountLabel}>Domicilio</span>
                                <strong style={styles.amountValue}>
                                  {formatCOP(order.delivery_fee)}
                                </strong>
                              </div>
                            )}
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Total Cuenta</span>
                              <strong style={styles.amountValue}>
                                {formatCOP(order.total)}
                              </strong>
                            </div>
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Cobrado</span>
                              <strong style={styles.amountValue}>
                                {formatCOP(totalPaid)}
                              </strong>
                            </div>
                            <div style={styles.amountBox}>
                              <span style={styles.amountLabel}>Saldo Restante</span>
                              <strong
                                style={{
                                  ...styles.amountValue,
                                  color: balance > 0 ? "#B45309" : "#0F766E",
                                }}
                              >
                                {formatCOP(balance)}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div style={styles.orderActionsTop}>
                          <motion.button
                            whileTap={{ scale: 0.95 }}
                            style={styles.outlineBtn}
                            onClick={() => toggleExpand(order.id)}
                          >
                            {isExpanded ? "Ocultar detalle" : "Detalle de Productos"}
                          </motion.button>

                          {order.payment_proof && (
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              style={styles.proofBtn}
                              onClick={() => setProofModalImage(order.payment_proof)}
                            >
                              <IconEyeOpen size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Ver comprobante
                            </motion.button>
                          )}

                          {order.sale_type === "delivery" && !(["entregada", "cancelada"].includes(order.status)) && (
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              style={styles.dispatchBtn}
                              onClick={() => {
                                setDispatchOrder(order);
                                setDispatchTab("interno");
                                setSelectedDriverId("");
                                setSelectedServiceId("");
                                setDispatchModalOpen(true);
                              }}
                            >
                              <IconBike size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Despachar
                            </motion.button>
                          )}

                          <motion.button
                            whileTap={{ scale: 0.95 }}
                            style={styles.outlineBtn}
                            onClick={() => setTicketOrder(order)}
                          >
                            <IconTicket /> Imprimir Ticket
                          </motion.button>

                            {!isFinal && balance > 0 && (
                              <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                style={styles.successBadgeBtn}
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setPaymentModalOpen(true);
                                }}
                              >
                                Registrar Abono
                              </motion.button>
                            )}

                            {(userRole === "admin" || userRole === "administrador") && !isFinal && (
                              <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                style={{ ...styles.outlineBtn, color: "var(--danger)", borderColor: "rgba(220,38,38,0.3)", background: "rgba(220,38,38,0.05)" }}
                                onClick={() => {
                                  if (window.confirm("¿Estás seguro de que quieres forzar la cancelación de este pedido? Esto registrará mermas si ya estaba preparado.")) {
                                    updateStatus(order.id, "cancelada");
                                  }
                                }}
                              >
                                <IconSiren size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Forzar cancelación
                              </motion.button>
                            )}
                          </div>

                        {/* Collapsible detail panel */}
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.25 }}
                              style={styles.expandedSection}
                            >
                              <div style={styles.expandedGrid} className="grid-2-resp">
                                <div style={styles.block}>
                                  <h4 style={styles.blockTitle}>Composición del Pedido</h4>

                                  {!order.details || order.details.length === 0 ? (
                                    <div style={styles.lightEmpty}>
                                      No hay productos en esta orden.
                                    </div>
                                  ) : (
                                    <div style={styles.detailsList}>
                                      {order.details.map((detail) => {
                                        let summary = detail.options_summary;
                                        if (!summary && detail.selected_options) {
                                          try {
                                            const parsed = JSON.parse(detail.selected_options);
                                            if (parsed.flavors && parsed.flavors.length > 0) {
                                              if (parsed.flavors.length === 1) summary = `Sabor: ${parsed.flavors[0]}`;
                                              else if (parsed.flavors.length === 2) summary = `Mitad y Mitad (${parsed.flavors.join(", ")})`;
                                              else summary = `Combinada (${parsed.flavors.join(", ")})`;
                                              
                                              if (parsed.extras && parsed.extras.length > 0) {
                                                summary += ` | Extras: ${parsed.extras.join(", ")}`;
                                              }
                                            }
                                          } catch(e) {}
                                        }
                                        return (
                                          <div key={detail.id} style={styles.detailRow}>
                                            <div>
                                              <strong>{detail.product_name}</strong>
                                              <p style={styles.detailMeta}>
                                                {detail.quantity} x{" "}
                                                {formatCOP(detail.unit_price)}
                                              </p>
                                              {summary && (
                                                <div style={{ fontSize: 12, color: "#0D9488", fontWeight: 600, marginTop: 4, background: "rgba(13,148,136,0.1)", padding: "4px 8px", borderRadius: 6, display: "inline-flex", alignItems: "center" }}>
                                                  <IconPizza size={14} color="#0D9488" style={{ marginRight: 6 }} />
                                                  {summary}
                                                </div>
                                              )}
                                            </div>
                                            <strong style={{ color: "var(--text)" }}>
                                              {formatCOP(detail.line_total)}
                                            </strong>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {canEditItems && (
                                    <div style={styles.addProductCard}>
                                      <h5 style={styles.smallTitle}>Añadir más items</h5>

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
                                          <option value="">Seleccionar plato...</option>
                                          {products.map((product) => (
                                            <option key={product.id} value={product.id}>
                                              {product.name} · {formatCOP(product.price)} · Stock: {product.stock_disponible}
                                            </option>
                                          ))}
                                        </select>

                                        <input
                                          style={styles.qtyInput}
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
                                          style={styles.addProductSubmitBtn}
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
                                      La orden está cerrada. Los productos no se pueden modificar.
                                    </div>
                                  )}
                                </div>

                                <div style={styles.block}>
                                  <h4 style={styles.blockTitle}>Historial de Pagos</h4>

                                  {!order.payments || order.payments.length === 0 ? (
                                    <div style={styles.lightEmpty}>
                                      No se registran transacciones de pago.
                                    </div>
                                  ) : (
                                    <div style={styles.detailsList}>
                                      {order.payments.map((payment, index) => (
                                        <div
                                          key={`${order.id}-payment-${index}`}
                                          style={styles.detailRow}
                                        >
                                          <div>
                                            <strong style={{ textTransform: "capitalize" }}>
                                              {payment.payment_method === "cash" ? "Efectivo" : payment.payment_method}
                                            </strong>
                                            <p style={styles.detailMeta}>
                                              {payment.created_at ? new Date(payment.created_at.endsWith('Z') ? payment.created_at : payment.created_at + 'Z').toLocaleString('es-CO', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true
                                              }) : 'Hora no disponible'}
                                            </p>
                                          </div>
                                          <strong style={{ color: "var(--success)" }}>
                                            {formatCOP(payment.amount)}
                                          </strong>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Action buttons workflow */}
                              {!isFinal && actions.length > 0 && (
                                <div style={styles.statusSection}>
                                  <div style={styles.statusHeader}>
                                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "var(--text)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                                      Avance de Preparación
                                    </h4>
                                    <p style={styles.statusHelpText}>
                                      Modifica el estado en el flujo operativo de la cocina.
                                    </p>
                                  </div>

                                  <div style={styles.statusButtons}>
                                    {actions.map((action) => (
                                      <motion.button
                                        whileHover={{ scale: 1.02 }}
                                        whileTap={{ scale: 0.98 }}
                                        key={action.status}
                                        style={getActionButtonStyle(action.variant)}
                                        onClick={() =>
                                          updateStatus(order.id, action.status)
                                        }
                                      >
                                        {action.label}
                                      </motion.button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {order.status === "lista" && balance > 0 && (
                                <div style={styles.warningBox}>
                                  <strong>Atención:</strong> Esta orden tiene un saldo pendiente de{" "}
                                  <strong>{formatCOP(balance)}</strong>. Registra el abono antes de realizar la entrega.
                                </div>
                              )}

                              {isFinal && (
                                <div style={styles.noteBoxNeutral}>
                                  Este pedido fue finalizado o cancelado. Historial guardado.
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dispatch Modal */}
      <AnimatePresence>
        {dispatchModalOpen && dispatchOrder && (
          <div style={styles.modalOverlay}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.25 }}
              style={{ ...styles.modal, maxWidth: 560 }}
            >
              <div style={styles.modalHeader}>
                <div>
                  <h2 style={{ ...styles.modalTitle, display: "flex", alignItems: "center", gap: 8 }}>
                    <IconBike size={18} /> Despachar domicilio
                  </h2>
                  <p style={styles.modalText}>
                    Pedido: <strong>{dispatchOrder.invoice_number}</strong> ·{" "}
                    <strong style={{ color: "var(--text-muted)" }}>{dispatchOrder.customer_name}</strong>
                    {dispatchOrder.delivery_address && (
                      <> · <IconMapPin size={12} style={{ verticalAlign: "-1px" }} /> {dispatchOrder.delivery_address}</>
                    )}
                  </p>
                </div>
                <button
                  style={styles.closeButton}
                  onClick={() => {
                    setDispatchModalOpen(false);
                    setDispatchOrder(null);
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Tab selector */}
              <div style={styles.dispatchTabs}>
                <button
                  style={{
                    ...styles.dispatchTab,
                    ...(dispatchTab === "interno" ? styles.dispatchTabActive : {}),
                  }}
                  onClick={() => setDispatchTab("interno")}
                >
                  <IconBike size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Domiciliario propio
                </button>
                <button
                  style={{
                    ...styles.dispatchTab,
                    ...(dispatchTab === "externo" ? styles.dispatchTabActive : {}),
                  }}
                  onClick={() => setDispatchTab("externo")}
                >
                  <IconPackage size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />Mensajería externa
                </button>
              </div>

              <div style={styles.modalBody}>
                {dispatchTab === "interno" ? (
                  drivers.length === 0 ? (
                    <div style={styles.noteBoxNeutral}>
                      No hay domiciliarios de planta registrados. Agrega personal con rol <strong>Domicilio</strong> en la sección de Staff.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>
                        Selecciona el domiciliario disponible. Al asignar un pedido en efectivo, el cobro se registrará automáticamente en caja.
                      </p>
                      {drivers.map((d) => (
                        <label
                          key={d.id}
                          style={{
                            ...styles.driverOption,
                            ...(selectedDriverId == d.id ? styles.driverOptionSelected : {}),
                            opacity: d.availability === "Ocupado" ? 0.55 : 1,
                          }}
                        >
                          <input
                            type="radio"
                            name="driver"
                            value={d.id}
                            disabled={d.availability === "Ocupado"}
                            checked={selectedDriverId == d.id}
                            onChange={(e) => setSelectedDriverId(e.target.value)}
                            style={{ accentColor: "var(--primary)" }}
                          />
                          <div style={{ flex: 1 }}>
                            <strong style={{ fontSize: 14, color: "var(--text)" }}>{d.name}</strong>
                            <p style={{ margin: 0, fontSize: 11, color: "var(--text-muted)" }}>{d.role}</p>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background:
                                d.availability === "Libre"
                                  ? "rgba(13,148,136,0.12)"
                                  : "rgba(220,38,38,0.12)",
                              color:
                                d.availability === "Libre" ? "#0F766E" : "#DC2626",
                              border:
                                d.availability === "Libre"
                                  ? "1px solid rgba(13,148,136,0.25)"
                                  : "1px solid rgba(220,38,38,0.25)",
                            }}
                          >
                            {d.availability || "—"}
                          </span>
                        </label>
                      ))}
                    </div>
                  )
                ) : (
                  externalServices.filter((s) => s.active).length === 0 ? (
                    <div style={styles.noteBoxNeutral}>
                      No hay empresas de mensajería registradas. Agrégalas en <strong>Configuración → Mensajerías Externas</strong>.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>
                        Al seleccionar una empresa, el bot de WhatsApp le enviará automáticamente la solicitud de domicilio. Recibirás una notificación cuando acepten o rechacen.
                      </p>
                      {externalServices.filter((s) => s.active).map((svc) => (
                        <label
                          key={svc.id}
                          style={{
                            ...styles.driverOption,
                            ...(selectedServiceId == svc.id ? styles.driverOptionSelected : {}),
                          }}
                        >
                          <input
                            type="radio"
                            name="service"
                            value={svc.id}
                            checked={selectedServiceId == svc.id}
                            onChange={(e) => setSelectedServiceId(e.target.value)}
                            style={{ accentColor: "var(--primary)" }}
                          />
                          <div style={{ flex: 1 }}>
                            <strong style={{ fontSize: 14, color: "var(--text)" }}>{svc.name}</strong>
                            <p style={{ margin: 0, fontSize: 11, color: "var(--text-muted)" }}>
                              <IconSmartphone size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />{svc.phone}
                            </p>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: "rgba(13,148,136,0.12)",
                              color: "#0F766E",
                              border: "1px solid rgba(13,148,136,0.25)",
                            }}
                          >
                            WhatsApp
                          </span>
                        </label>
                      ))}
                    </div>
                  )
                )}
              </div>

              <div style={styles.modalFooter}>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={styles.outlineBtn}
                  onClick={() => {
                    setDispatchModalOpen(false);
                    setDispatchOrder(null);
                  }}
                >
                  Cancelar
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={{
                    ...styles.savePaymentBtn,
                    opacity: dispatchLoading ? 0.7 : 1,
                    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
                  }}
                  onClick={handleDispatch}
                  disabled={dispatchLoading}
                >
                  {dispatchLoading ? "Despachando..." : "Confirmar Despacho"}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Payment registration Modal */}
      <AnimatePresence>
        {paymentModalOpen && (
          <div style={styles.modalOverlay}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.25 }}
              style={styles.modal}
            >
              <div style={styles.modalHeader}>
                <div>
                  <h2 style={styles.modalTitle}>Registrar Pago</h2>
                  <p style={styles.modalText}>
                    Factura: <strong>{selectedOrder?.invoice_number}</strong> · Saldo Pendiente:{" "}
                    <strong style={{ color: "var(--warning)" }}>{formatCOP(getPaymentInfo(selectedOrder).balance)}</strong>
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
                  ✕
                </button>
              </div>

              <div style={styles.modalBody}>
                {newPayments.map((p, idx) => (
                  <div key={idx} style={styles.paymentModalRow}>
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
                      <option value="card">Tarjeta de Crédito/Débito</option>
                      <option value="transfer">Transferencia Bancaria</option>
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

                    {newPayments.length > 1 && (
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        style={styles.removeSmallBtn}
                        onClick={() => {
                          const updated = [...newPayments];
                          updated.splice(idx, 1);
                          setNewPayments(updated);
                        }}
                      >
                        Quitar
                      </motion.button>
                    )}
                  </div>
                ))}
              </div>

              <div style={styles.modalFooter}>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={styles.outlineBtn}
                  onClick={() => {
                    setNewPayments([...newPayments, { ...emptyPaymentRow }]);
                  }}
                >
                  + Añadir Método de Pago
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={styles.savePaymentBtn}
                  onClick={handleRegisterPayment}
                >
                  Registrar Recaudo
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Proof Modal */}
      <AnimatePresence>
        {proofModalImage && (
          <div style={styles.modalOverlay} onClick={() => setProofModalImage(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={styles.proofModal}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>Comprobante de Pago</h3>
                <button style={styles.closeButton} onClick={() => setProofModalImage(null)}>✕</button>
              </div>
              <div style={styles.proofModalBody}>
                <img
                  src={proofModalImage.startsWith("http") ? proofModalImage : `http://localhost:8000${proofModalImage}`}
                  alt="Comprobante de pago"
                  style={styles.proofImage}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  ordersContainer: { display: "flex", flexDirection: "column", gap: 10, height: "100%" },
  headerActions: { display: "flex", gap: 12 },
  primaryHeaderBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  secondaryHeaderBtn: {
    padding: "10px 16px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: 14,
  },
  errorBox: {
    background: "rgba(220,38,38,0.12)",
    color: "#DC2626",
    border: "1px solid rgba(220,38,38,0.2)",
    padding: "12px 16px",
    borderRadius: 12,
    marginBottom: 10,
    fontSize: 14,
  },
  successBox: {
    background: "rgba(13,148,136,0.12)",
    color: "#0F766E",
    border: "1px solid rgba(13,148,136,0.2)",
    padding: "12px 16px",
    borderRadius: 12,
    marginBottom: 10,
    fontSize: 14,
  },
  dateSelectorRow: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
    boxShadow: "var(--shadow-sm)",
  },
  quickDateBtns: { display: "flex", gap: 10 },
  quickDateBtn: {
    padding: "8px 14px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
    transition: "background 0.2s, color 0.2s",
  },
  activeQuickDateBtn: {
    background: "var(--primary-soft)",
    color: "var(--primary)",
    borderColor: "var(--primary)",
  },
  datePickerInputGroup: {
    position: "relative",
    display: "flex",
    alignItems: "center",
  },
  calendarIcon: {
    position: "absolute",
    left: 12,
    color: "var(--text-muted)",
    pointerEvents: "none",
    display: "flex",
  },
  dateInput: {
    padding: "10px 12px 10px 34px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 13,
    outline: "none",
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: 16,
    marginBottom: 10,
  },
  filtersBlock: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 18,
    padding: 16,
    display: "grid",
    gridTemplateColumns: "1.5fr 2.5fr",
    gap: 16,
    marginBottom: 20,
    boxShadow: "var(--shadow-sm)",
  },
  searchWrapper: { position: "relative", display: "flex", alignItems: "center" },
  searchIcon: {
    position: "absolute",
    left: 12,
    color: "var(--text-muted)",
    display: "flex",
  },
  searchInput: {
    width: "100%",
    padding: "10px 12px 10px 36px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    outline: "none",
    fontSize: 13,
  },
  selectsWrapper: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 12,
  },
  select: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 13,
    outline: "none",
    boxSizing: "border-box",
  },
  qtyInput: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 13,
    outline: "none",
    boxSizing: "border-box",
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 13,
    outline: "none",
    boxSizing: "border-box",
  },
  loadingState: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    padding: 80,
    color: "var(--text-muted)",
    fontSize: 15,
  },
  spinner: {
    width: 24,
    height: 24,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  groupsWrapper: { display: "flex", flexDirection: "column", gap: 28 },
  groupSection: { display: "flex", flexDirection: "column", gap: 14 },
  groupHeader: { display: "flex", alignItems: "center", gap: 12 },
  groupTitle: {
    margin: 0,
    color: "var(--text)",
    fontSize: 16,
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  groupCount: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 24,
    height: 24,
    borderRadius: "50%",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    fontWeight: 800,
    fontSize: 12,
  },
  ordersList: { display: "flex", flexDirection: "column", gap: 16 },
  orderCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 20,
    padding: 20,
    boxShadow: "var(--shadow-sm)",
  },
  orderHeaderBox: {
    display: "flex",
    justifyContent: "space-between",
    gap: 20,
    alignItems: "flex-start",
  },
  invoiceRow: { display: "flex", alignItems: "center", gap: 10, marginBottom: 6 },
  invoiceTitle: { margin: 0, color: "var(--text)", fontSize: 18, fontWeight: 800 },
  badge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    padding: "3px 8px",
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.02em",
  },
  orderMeta: { margin: 0, color: "var(--text-muted)", fontSize: 12, lineHeight: 1.5 },
  orderSubMeta: { margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: 12 },
  addressText: { margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: 12 },
  orderAmounts: { display: "flex", gap: 12 },
  amountBox: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "10px 14px",
    minWidth: 100,
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  amountLabel: { color: "var(--text-muted)", fontSize: 11 },
  amountValue: { color: "var(--text)", fontSize: 14, fontWeight: 700 },
  dispatchBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 14px",
    borderRadius: 10,
    border: "1px solid rgba(168,85,247,0.3)",
    background: "rgba(168,85,247,0.1)",
    color: "#c084fc",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: 12,
  },
  dispatchTabs: {
    display: "flex",
    gap: 0,
    borderRadius: 12,
    overflow: "hidden",
    border: "1px solid var(--border)",
    marginBottom: 16,
  },
  dispatchTab: {
    flex: 1,
    padding: "10px 14px",
    border: "none",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
    transition: "background 0.2s, color 0.2s",
  },
  dispatchTabActive: {
    background: "var(--primary-soft)",
    color: "var(--primary)",
    fontWeight: 700,
  },
  driverOption: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    cursor: "pointer",
    transition: "border-color 0.2s, background 0.2s",
  },
  driverOptionSelected: {
    border: "1px solid var(--primary)",
    background: "var(--primary-soft)",
  },
  orderActionsTop: { display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" },
  outlineBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 14px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 12,
  },
  successBadgeBtn: {
    padding: "8px 14px",
    borderRadius: 10,
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid rgba(13,148,136,0.2)",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 12,
  },
  expandedSection: {
    marginTop: 18,
    borderTop: "1px solid var(--border)",
    paddingTop: 16,
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  expandedGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 16,
  },
  block: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 16,
    padding: 16,
  },
  blockTitle: {
    marginTop: 0,
    marginBottom: 12,
    color: "var(--text)",
    fontSize: 12,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  detailsList: { display: "flex", flexDirection: "column", gap: 8 },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "10px 12px",
  },
  detailMeta: { margin: "2px 0 0 0", color: "var(--text-muted)", fontSize: 12 },
  addProductCard: {
    marginTop: 14,
    borderTop: "1px dashed var(--border)",
    paddingTop: 14,
  },
  smallTitle: {
    marginTop: 0,
    marginBottom: 10,
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
  },
  addProductGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 80px auto",
    gap: 10,
    alignItems: "center",
  },
  addProductSubmitBtn: {
    padding: "10px 14px",
    borderRadius: 10,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  },
  statusSection: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 16,
    padding: 16,
  },
  statusHeader: { marginBottom: 12 },
  statusHelpText: { margin: 0, color: "var(--text-muted)", fontSize: 12 },
  statusButtons: { display: "flex", gap: 10, flexWrap: "wrap" },
  warningBox: {
    background: "rgba(217,119,6,0.08)",
    color: "#B45309",
    border: "1px solid rgba(217,119,6,0.2)",
    borderRadius: 12,
    padding: "10px 14px",
    fontSize: 13,
    lineHeight: 1.5,
  },
  noteBoxNeutral: {
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    border: "1px dashed var(--border)",
    borderRadius: 12,
    padding: "10px 14px",
    fontSize: 13,
    textAlign: "center",
  },
  primaryActionBtn: {
    padding: "10px 16px",
    borderRadius: 10,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
  },
  successActionBtn: {
    padding: "10px 16px",
    borderRadius: 10,
    border: "none",
    background: "var(--success)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
  },
  dangerActionBtn: {
    padding: "10px 16px",
    borderRadius: 10,
    border: "1px solid rgba(220,38,38,0.2)",
    background: "rgba(220,38,38,0.08)",
    color: "#DC2626",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
  },
  secondaryActionBtn: {
    padding: "10px 16px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13,
  },
  emptyActionBtn: {
    padding: "10px 16px",
    borderRadius: 10,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
  },
  lightEmpty: {
    padding: 16,
    borderRadius: 12,
    border: "1px dashed var(--border)",
    color: "var(--text-muted)",
    fontSize: 12,
    textAlign: "center",
  },

  // Modal styling
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.75)",
    backdropFilter: "blur(8px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  modal: {
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px solid var(--border)",
    padding: 24,
    width: "100%",
    maxWidth: 520,
    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
    backdropFilter: "blur(20px)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  modalTitle: { margin: 0, fontSize: 18, color: "var(--text)", fontWeight: 800 },
  modalText: { margin: "4px 0 0 0", fontSize: 12, color: "var(--text-muted)" },
  closeButton: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 18,
    cursor: "pointer",
    padding: 4,
  },
  modalBody: { display: "flex", flexDirection: "column", gap: 12 },
  paymentModalRow: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr auto",
    gap: 12,
    alignItems: "center",
  },
  removeSmallBtn: {
    background: "rgba(220,38,38,0.08)",
    border: "1px solid rgba(220,38,38,0.2)",
    color: "#DC2626",
    padding: "10px 14px",
    borderRadius: 10,
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 600,
  },
  modalFooter: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: 20,
    borderTop: "1px solid var(--border)",
    paddingTop: 16,
  },
  savePaymentBtn: {
    padding: "10px 20px",
    borderRadius: 10,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  },
  proofBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 14px",
    borderRadius: 10,
    border: "1px solid #38bdf8",
    background: "rgba(14,165,233,0.1)",
    color: "#38bdf8",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: 12,
  },
  proofModal: {
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px solid var(--border)",
    padding: 24,
    width: "90%",
    maxWidth: 600,
    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
    backdropFilter: "blur(20px)",
  },
  proofModalBody: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
    maxHeight: "70vh",
    overflow: "hidden",
  },
  proofImage: {
    maxWidth: "100%",
    maxHeight: "65vh",
    borderRadius: 12,
    objectFit: "contain",
  },
  supportAlertBanner: {
    background: "rgba(220, 38, 38, 0.08)",
    border: "1px solid rgba(220, 38, 38, 0.2)",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  supportAlertHeader: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 14,
  },
  supportAlertList: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  supportAlertItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "var(--bg-soft)",
    padding: "10px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    fontSize: 13,
    color: "var(--text)",
  },
  chatSupportBtn: {
    textDecoration: "none",
    background: "var(--primary)",
    color: "#fff",
    padding: "6px 12px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "700",
    display: "inline-flex",
    alignItems: "center",
  },
  reactivateBotBtn: {
    background: "rgba(255, 255, 255, 0.05)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    padding: "6px 12px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "600",
    cursor: "pointer",
  },
  cardReactivateBotBtn: {
    marginLeft: "8px",
    padding: "2px 6px",
    fontSize: "11px",
    background: "rgba(220,38,38,0.12)",
    color: "#DC2626",
    border: "1px solid rgba(220,38,38,0.25)",
    borderRadius: "4px",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    fontWeight: "600",
  },
};

export default Orders;