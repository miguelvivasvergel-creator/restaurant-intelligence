import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import useCustomerStore from "../store/useCustomerStore";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";

// ─── Sub-component: Create Modal ─────────────────────────────────────────────
const CreateCustomerModal = ({ onClose, onCreate }) => {
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setErr("El nombre es obligatorio");
    setSaving(true);
    setErr("");
    const result = await onCreate(form);
    if (result.success) {
      onClose();
    } else {
      setErr(result.message);
      setSaving(false);
    }
  };

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <motion.div
        style={styles.modal}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={styles.modalTitle}>Nuevo Cliente</h3>
        {err && <div style={styles.errorBanner}>{err}</div>}
        <form onSubmit={handleSubmit} style={styles.form}>
          <label style={styles.label}>Nombre *</label>
          <input
            style={styles.input}
            placeholder="Carlos Mendoza"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <label style={styles.label}>Correo</label>
          <input
            style={styles.input}
            type="email"
            placeholder="correo@ejemplo.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <label style={styles.label}>Teléfono</label>
          <input
            style={styles.input}
            placeholder="+57 300 000 0000"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <div style={styles.modalActions}>
            <button type="button" style={styles.cancelBtn} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" style={styles.saveBtn} disabled={saving}>
              {saving ? "Guardando…" : "Crear Cliente"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
const Customers = () => {
  const {
    customers,
    selectedCustomer,
    isLoading,
    error,
    fetchCustomers,
    selectCustomer,
    clearSelection,
    createCustomer,
    deleteCustomer,
  } = useCustomerStore();

  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    const loadHistory = async () => {
      if (!selectedCustomer?.phone) {
        setHistory([]);
        return;
      }
      setLoadingHistory(true);
      try {
        const restaurant = await restaurantService.getFirst();
        const orders = await salesService.getAll(restaurant.id, {
          customer_phone: selectedCustomer.phone,
        });
        setHistory(orders);
      } catch (err) {
        console.error("Error loading customer history:", err);
      } finally {
        setLoadingHistory(false);
      }
    };
    loadHistory();
  }, [selectedCustomer]);

  useEffect(() => {
    fetchCustomers();
  }, []);

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.phone ?? "").includes(searchTerm) ||
      (c.email ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
    }).format(amount ?? 0);

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("es-CO");
  };

  const getStatusStyle = (status) => {
    const map = {
      VIP: { bg: "var(--premium)", color: "#000" },
      Frecuente: { bg: "var(--info)", color: "#fff" },
      Nuevo: { bg: "var(--success)", color: "#fff" },
    };
    return map[status] ?? { bg: "var(--surface-soft)", color: "var(--text)" };
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Seguro que quieres eliminar este cliente?")) return;
    await deleteCustomer(id);
  };

  return (
    <Layout>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.title}>Directorio de Clientes</h2>
          <div style={styles.headerActions}>
            <div style={styles.searchWrapper}>
              <span style={styles.searchIcon}>🔍</span>
              <input
                type="text"
                placeholder="Buscar por nombre, correo o teléfono…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <button
              style={styles.addBtn}
              onClick={() => setShowCreateModal(true)}
            >
              + Nuevo Cliente
            </button>
          </div>
        </div>

        {/* Error global */}
        {error && <div style={styles.errorBanner}>{error}</div>}

        <div style={styles.grid}>
          {/* Tabla */}
          <div style={styles.tableContainer}>
            {isLoading ? (
              <div style={styles.loadingState}>
                <span style={styles.spinner} />
                Cargando clientes…
              </div>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    {["Cliente", "Contacto", "Pedidos", "Gastado", "Última Visita", "Estado", ""].map(
                      (h) => (
                        <th key={h} style={styles.th}>
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((customer) => {
                    const isSelected = selectedCustomer?.id === customer.id;
                    const statusStyle = getStatusStyle(customer.status);
                    return (
                      <tr
                        key={customer.id}
                        onClick={() => selectCustomer(customer)}
                        style={{
                          ...styles.tr,
                          ...(isSelected ? styles.trSelected : {}),
                        }}
                      >
                        <td style={styles.td}>
                          <div style={styles.customerProfile}>
                            <div style={styles.avatar}>
                              {customer.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={styles.customerName}>{customer.name}</div>
                              <div style={styles.customerId}>#{customer.id}</div>
                            </div>
                          </div>
                        </td>
                        <td style={styles.td}>
                          <div style={styles.contactInfo}>
                            {customer.phone && <span>📞 {customer.phone}</span>}
                            {customer.email && <span>✉️ {customer.email}</span>}
                            {!customer.phone && !customer.email && (
                              <span style={{ color: "var(--text-muted)" }}>—</span>
                            )}
                          </div>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.statPill}>{customer.total_orders}</span>
                        </td>
                        <td style={styles.td}>
                          <strong>{formatCurrency(customer.total_spent)}</strong>
                        </td>
                        <td style={styles.td}>{formatDate(customer.last_visit)}</td>
                        <td style={styles.td}>
                          <span
                            style={{
                              ...styles.statusBadge,
                              background: statusStyle.bg,
                              color: statusStyle.color,
                            }}
                          >
                            {customer.status}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <button
                            style={styles.deleteBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(customer.id);
                            }}
                            title="Eliminar cliente"
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {!isLoading && filtered.length === 0 && (
              <div style={styles.emptyState}>
                {customers.length === 0
                  ? "Aún no tienes clientes registrados. ¡Crea el primero!"
                  : "No se encontraron clientes con esa búsqueda."}
              </div>
            )}
          </div>

          {/* Panel lateral */}
          {selectedCustomer ? (
            <div style={styles.sidePanel}>
              <div style={styles.panelHeader}>
                <div style={styles.panelTitleBox}>
                  <div style={styles.panelAvatar}>
                    {selectedCustomer.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 style={styles.panelName}>{selectedCustomer.name}</h3>
                    <p style={styles.panelId}>#{selectedCustomer.id}</p>
                  </div>
                </div>
                <button style={styles.closeButton} onClick={clearSelection}>
                  ✕
                </button>
              </div>

              <div style={styles.panelContent}>
                <div style={styles.infoCards}>
                  <div style={styles.infoCard}>
                    <div style={styles.infoCardLabel}>Total Pedidos</div>
                    <div style={styles.infoCardValue}>
                      {selectedCustomer.total_orders}
                    </div>
                  </div>
                  <div style={styles.infoCard}>
                    <div style={styles.infoCardLabel}>Valor Total</div>
                    <div style={styles.infoCardValue}>
                      {formatCurrency(selectedCustomer.total_spent)}
                    </div>
                  </div>
                </div>

                <div style={styles.contactBox}>
                  <h4 style={{ margin: "0 0 12px 0", fontSize: 14 }}>
                    Información de Contacto
                  </h4>
                  <p style={styles.contactRow}>
                    <strong>Teléfono:</strong>{" "}
                    {selectedCustomer.phone ?? "—"}
                  </p>
                  <p style={styles.contactRow}>
                    <strong>Correo:</strong>{" "}
                    {selectedCustomer.email ?? "—"}
                  </p>
                  <p style={styles.contactRow}>
                    <strong>Registrado:</strong>{" "}
                    {formatDate(selectedCustomer.created_at)}
                  </p>
                  <p style={styles.contactRow}>
                    <strong>Última visita:</strong>{" "}
                    {formatDate(selectedCustomer.last_visit)}
                  </p>
                </div>

                <div style={{ marginTop: 16 }}>
                  <span
                    style={{
                      ...styles.statusBadge,
                      ...getStatusStyle(selectedCustomer.status),
                      fontSize: 14,
                      padding: "6px 14px",
                    }}
                  >
                    {selectedCustomer.status}
                  </span>
                </div>

                {/* Historial de Órdenes */}
                <div style={styles.historySection}>
                  <h4 style={styles.historyTitle}>Historial de Órdenes</h4>
                  {loadingHistory ? (
                    <p style={styles.historyLoading}>Cargando historial...</p>
                  ) : history.length > 0 ? (
                    <div style={styles.historyList}>
                      {history.map((order) => (
                        <div key={order.id} style={styles.historyItem}>
                          <div style={styles.historyItemHeader}>
                            <span style={styles.historyInvoice}>{order.invoice_number}</span>
                            <span style={{
                              ...styles.historyStatus,
                              ...getStatusStyle(order.status)
                            }}>{order.status}</span>
                          </div>
                          <div style={styles.historyItemFooter}>
                            <span>{formatDate(order.created_at)}</span>
                            <strong>{formatCurrency(order.total)}</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={styles.historyEmpty}>No hay órdenes previas.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div style={styles.sidePanelEmpty}>
              <div style={styles.emptyIcon}>👤</div>
              <p>Selecciona un cliente para ver su perfil</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal Crear Cliente */}
      <AnimatePresence>
        {showCreateModal && (
          <CreateCustomerModal
            onClose={() => setShowCreateModal(false)}
            onCreate={createCustomer}
          />
        )}
      </AnimatePresence>
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  container: { display: "flex", flexDirection: "column", gap: 20, height: "100%" },

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
  },

  title: { margin: 0, fontSize: 24, color: "var(--text)" },

  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },

  searchWrapper: { position: "relative", maxWidth: 360, width: "100%" },
  searchIcon: {
    position: "absolute",
    left: 14,
    top: "50%",
    transform: "translateY(-50%)",
    color: "var(--text-muted)",
  },
  searchInput: {
    width: "100%",
    padding: "10px 14px 10px 40px",
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    outline: "none",
    boxSizing: "border-box",
    fontSize: 14,
  },

  addBtn: {
    padding: "10px 18px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 14,
    whiteSpace: "nowrap",
  },

  errorBanner: {
    background: "rgba(239,68,68,0.15)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    borderRadius: 10,
    padding: "10px 16px",
    fontSize: 14,
  },

  loadingState: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    padding: 60,
    color: "var(--text-muted)",
    fontSize: 15,
  },

  spinner: {
    width: 20,
    height: 20,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    display: "inline-block",
    animation: "spin 0.8s linear infinite",
  },

  grid: {
    display: "grid",
    gridTemplateColumns: "1fr 380px",
    gap: 20,
    alignItems: "start",
  },

  tableContainer: {
    background: "var(--surface)",
    borderRadius: 16,
    border: "1px solid var(--border)",
    overflow: "hidden",
  },

  table: { width: "100%", borderCollapse: "collapse" },

  th: {
    textAlign: "left",
    padding: "14px 16px",
    background: "rgba(0,0,0,0.2)",
    color: "var(--text-muted)",
    fontWeight: 600,
    fontSize: 12,
    borderBottom: "1px solid var(--border)",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },

  tr: {
    borderBottom: "1px solid var(--border)",
    cursor: "pointer",
    transition: "background 0.15s ease",
  },
  trSelected: { background: "var(--primary-soft)" },
  td: { padding: "14px 16px", fontSize: 14, color: "var(--text)" },

  customerProfile: { display: "flex", alignItems: "center", gap: 12 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    background: "var(--primary)",
    color: "var(--bg)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    fontSize: 16,
    flexShrink: 0,
  },
  customerName: { fontWeight: 700 },
  customerId: { fontSize: 11, color: "var(--text-muted)", marginTop: 2 },

  contactInfo: {
    display: "flex",
    flexDirection: "column",
    gap: 3,
    fontSize: 12,
    color: "var(--text-muted)",
  },

  statPill: {
    background: "var(--bg)",
    padding: "3px 10px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    fontWeight: 600,
  },

  statusBadge: {
    padding: "3px 10px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 700,
  },

  deleteBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: 16,
    opacity: 0.5,
    transition: "opacity 0.2s",
    padding: 4,
  },

  emptyState: {
    padding: "48px 40px",
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 14,
  },

  // Side panel
  sidePanel: {
    background: "var(--surface)",
    borderRadius: 16,
    border: "1px solid var(--border)",
    display: "flex",
    flexDirection: "column",
    height: "calc(100vh - 180px)",
    position: "sticky",
    top: 100,
    overflow: "hidden",
  },

  sidePanelEmpty: {
    background: "var(--surface)",
    borderRadius: 16,
    border: "1px dashed var(--border-strong)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "calc(100vh - 180px)",
    position: "sticky",
    top: 100,
    color: "var(--text-muted)",
    textAlign: "center",
    padding: 20,
  },

  emptyIcon: { fontSize: 48, marginBottom: 16, opacity: 0.4 },

  panelHeader: {
    padding: "18px 20px",
    borderBottom: "1px solid var(--border)",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    background: "rgba(0,0,0,0.1)",
  },
  panelTitleBox: { display: "flex", alignItems: "center", gap: 14 },
  panelAvatar: {
    width: 48,
    height: 48,
    borderRadius: 12,
    background: "var(--primary)",
    color: "var(--bg)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    fontSize: 22,
  },
  panelName: { margin: 0, fontSize: 18, color: "var(--text)" },
  panelId: { margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" },

  closeButton: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 20,
    cursor: "pointer",
  },

  panelContent: { padding: 20, overflowY: "auto", flex: 1 },

  infoCards: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 12,
    marginBottom: 20,
  },
  infoCard: {
    background: "var(--bg)",
    padding: 16,
    borderRadius: 12,
    border: "1px solid var(--border)",
  },
  infoCardLabel: { fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" },
  infoCardValue: { fontSize: 20, fontWeight: 700, color: "var(--text)" },

  contactBox: {
    background: "rgba(255,255,255,0.02)",
    padding: 16,
    borderRadius: 12,
    border: "1px solid var(--border)",
    marginBottom: 16,
  },
  contactRow: { margin: "6px 0", fontSize: 13 },

  // Modal
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.6)",
    backdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  modal: {
    background: "var(--surface)",
    borderRadius: 20,
    border: "1px solid var(--border)",
    padding: 32,
    width: "100%",
    maxWidth: 440,
    boxShadow: "0 24px 80px rgba(0,0,0,0.5)",
  },
  modalTitle: { margin: "0 0 20px 0", fontSize: 20, color: "var(--text)" },
  form: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 12, color: "var(--text-muted)", marginTop: 10, textTransform: "uppercase", letterSpacing: "0.05em" },
  input: {
    padding: "11px 14px",
    borderRadius: 10,
    border: "1px solid var(--border-strong)",
    background: "var(--bg)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
  },
  modalActions: {
    display: "flex",
    gap: 12,
    justifyContent: "flex-end",
    marginTop: 24,
  },
  cancelBtn: {
    padding: "10px 20px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
  },
  saveBtn: {
    padding: "10px 24px",
    borderRadius: 10,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
  },
  // History Styles
  historySection: {
    marginTop: 24,
    borderTop: "1px solid var(--border)",
    paddingTop: 20,
  },
  historyTitle: {
    margin: "0 0 16px 0",
    fontSize: 14,
    color: "var(--text)",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  historyLoading: { fontSize: 13, color: "var(--text-muted)" },
  historyEmpty: { fontSize: 13, color: "var(--text-muted)", fontStyle: "italic" },
  historyList: { display: "flex", flexDirection: "column", gap: 10 },
  historyItem: {
    padding: 12,
    borderRadius: 10,
    background: "rgba(255,255,255,0.03)",
    border: "1px solid var(--border)",
  },
  historyItemHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  historyInvoice: { fontSize: 12, fontWeight: 700, color: "var(--primary)" },
  historyStatus: {
    fontSize: 10,
    padding: "2px 6px",
    borderRadius: 4,
    fontWeight: 700,
  },
  historyItemFooter: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: 12,
    color: "var(--text-muted)",
  },
};

export default Customers;
