import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import useCustomerStore from "../store/useCustomerStore";
import { salesService } from "../services/salesService";
import { restaurantService } from "../services/restaurantService";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconSearch = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const IconPlus = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);

const IconPhone = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
  </svg>
);

const IconMail = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
  </svg>
);

const IconUser = () => (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
  </svg>
);

const IconCalendar = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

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
        initial={{ scale: 0.95, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 15 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.modalHeader}>
          <h3 style={styles.modalTitle}>Nuevo Cliente</h3>
          <button style={styles.modalCloseBtn} onClick={onClose}>✕</button>
        </div>
        {err && <div style={styles.errorBanner}>{err}</div>}
        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Nombre *</label>
            <input
              style={styles.input}
              placeholder="Ej. Carlos Mendoza"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Correo Electrónico</label>
            <input
              style={styles.input}
              type="email"
              placeholder="Ej. correo@ejemplo.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Teléfono</label>
            <input
              style={styles.input}
              placeholder="Ej. +57 300 000 0000"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div style={styles.modalActions}>
            <button type="button" style={styles.cancelBtn} onClick={onClose}>
              Cancelar
            </button>
            <motion.button 
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit" 
              style={styles.saveBtn} 
              disabled={saving}
            >
              {saving ? "Guardando…" : "Crear Cliente"}
            </motion.button>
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
    maximumFractionDigits: 0,
    }).format(amount ?? 0);

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("es-CO", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusStyle = (status) => {
    const map = {
      VIP: { bg: "rgba(168,85,247,0.15)", color: "#c084fc", border: "1px solid rgba(168,85,247,0.3)" },
      Frecuente: { bg: "rgba(37,99,235,0.15)", color: "#2563EB", border: "1px solid rgba(37,99,235,0.3)" },
      Nuevo: { bg: "rgba(13,148,136,0.15)", color: "#0F766E", border: "1px solid rgba(13,148,136,0.3)" },
    };
    return map[status] ?? { bg: "rgba(255,255,255,0.05)", color: "var(--text-muted)", border: "1px solid var(--border)" };
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Seguro que quieres eliminar este cliente?")) return;
    await deleteCustomer(id);
  };

  const pageHeaderActions = (
    <div style={styles.headerActions}>
      <div style={styles.searchWrapper}>
        <span style={styles.searchIcon}><IconSearch /></span>
        <input
          type="text"
          placeholder="Buscar cliente..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={styles.searchInput}
        />
      </div>
      <motion.button
        whileHover={{ scale: 1.02, filter: "brightness(1.1)" }}
        whileTap={{ scale: 0.98 }}
        style={styles.addBtn}
        onClick={() => setShowCreateModal(true)}
      >
        <IconPlus /> Nuevo Cliente
      </motion.button>
    </div>
  );

  return (
    <Layout>
      <div style={styles.container}>
        <PageHeader
          title="Directorio de Clientes"
          description="Controla la base de datos de tus clientes habituales, su historial de consumo, frecuencia de pedidos y nivel de fidelidad."
          actions={pageHeaderActions}
        />

        {error && <div style={styles.errorBanner}>{error}</div>}

        <div style={styles.grid}>
          {/* Tabla de Clientes */}
          <SectionCard padding={0}>
            {isLoading ? (
              <div style={styles.loadingState}>
                <span style={styles.spinner} />
                Cargando clientes registrados…
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ padding: "60px 24px" }}>
                <EmptyState
                  title={customers.length === 0 ? "Sin clientes aún" : "No hay resultados"}
                  description={
                    customers.length === 0
                      ? "Aún no tienes clientes registrados. Los clientes te permiten analizar hábitos de consumo."
                      : "No encontramos ningún cliente que coincida con tu búsqueda."
                  }
                  action={
                    customers.length === 0 && (
                      <button style={styles.emptyAddBtn} onClick={() => setShowCreateModal(true)}>
                        Registrar Primer Cliente
                      </button>
                    )
                  }
                />
              </div>
            ) : (
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Cliente</th>
                      <th style={styles.th}>Contacto</th>
                      <th style={styles.th}>Pedidos</th>
                      <th style={styles.th}>Gastado</th>
                      <th style={styles.th}>Última Visita</th>
                      <th style={styles.th}>Estado</th>
                      <th style={styles.th}></th>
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
                                <div style={styles.customerId}>ID: #{customer.id}</div>
                              </div>
                            </div>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.contactInfo}>
                              {customer.phone && (
                                <span style={styles.contactIconText}>
                                  <span style={styles.iconSpan}><IconPhone /></span> {customer.phone}
                                </span>
                              )}
                              {customer.email && (
                                <span style={styles.contactIconText}>
                                  <span style={styles.iconSpan}><IconMail /></span> {customer.email}
                                </span>
                              )}
                              {!customer.phone && !customer.email && (
                                <span style={{ color: "var(--text-muted)" }}>—</span>
                              )}
                            </div>
                          </td>
                          <td style={styles.td}>
                            <span style={styles.statPill}>{customer.total_orders}</span>
                          </td>
                          <td style={styles.td}>
                            <strong style={styles.spentAmount}>{formatCurrency(customer.total_spent)}</strong>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.dateCell}>{formatDate(customer.last_visit)}</div>
                          </td>
                          <td style={styles.td}>
                            <span
                              style={{
                                ...styles.statusBadge,
                                background: statusStyle.bg,
                                color: statusStyle.color,
                                border: statusStyle.border,
                              }}
                            >
                              {customer.status}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <motion.button
                              whileHover={{ scale: 1.15, color: "var(--danger)" }}
                              whileTap={{ scale: 0.9 }}
                              style={styles.deleteBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(customer.id);
                              }}
                              title="Eliminar cliente"
                            >
                              <IconTrash />
                            </motion.button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Panel Lateral de Detalle */}
          <AnimatePresence mode="wait">
            {selectedCustomer ? (
              <motion.div
                key={selectedCustomer.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.25 }}
                style={styles.sidePanel}
              >
                <div style={styles.panelHeader}>
                  <div style={styles.panelTitleBox}>
                    <div style={styles.panelAvatar}>
                      {selectedCustomer.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 style={styles.panelName}>{selectedCustomer.name}</h3>
                      <p style={styles.panelId}>Cliente ID: #{selectedCustomer.id}</p>
                    </div>
                  </div>
                  <button style={styles.closeButton} onClick={clearSelection}>✕</button>
                </div>

                <div style={styles.panelContent}>
                  <div style={styles.infoCards}>
                    <MetricCard
                      title="Pedidos Realizados"
                      value={selectedCustomer.total_orders}
                      color="var(--primary)"
                    />
                    <MetricCard
                      title="Total Consumido"
                      value={formatCurrency(selectedCustomer.total_spent)}
                      color="var(--success)"
                    />
                  </div>

                  <div style={styles.contactBox}>
                    <h4 style={styles.sectionSubtitle}>Detalles de Contacto</h4>
                    
                    <div style={styles.contactRow}>
                      <span style={styles.contactLabel}>Teléfono</span>
                      <span style={styles.contactVal}>{selectedCustomer.phone ?? "No registrado"}</span>
                    </div>
                    
                    <div style={styles.contactRow}>
                      <span style={styles.contactLabel}>Correo</span>
                      <span style={styles.contactVal}>{selectedCustomer.email ?? "No registrado"}</span>
                    </div>

                    <div style={styles.contactRow}>
                      <span style={styles.contactLabel}>Fidelización</span>
                      <span>
                        <span
                          style={{
                            ...styles.statusBadge,
                            ...getStatusStyle(selectedCustomer.status),
                            fontSize: "11px",
                            padding: "3px 8px",
                          }}
                        >
                          {selectedCustomer.status}
                        </span>
                      </span>
                    </div>

                    <div style={styles.contactRow}>
                      <span style={styles.contactLabel}>Miembro desde</span>
                      <span style={styles.contactVal}>{formatDate(selectedCustomer.created_at)}</span>
                    </div>

                    <div style={styles.contactRow}>
                      <span style={styles.contactLabel}>Última visita</span>
                      <span style={styles.contactVal}>{formatDate(selectedCustomer.last_visit)}</span>
                    </div>
                  </div>

                  {/* Historial de Órdenes */}
                  <div style={styles.historySection}>
                    <h4 style={styles.sectionSubtitle}>Historial de Compras</h4>
                    {loadingHistory ? (
                      <div style={styles.historyLoading}>
                        <span style={styles.spinnerSmall} /> Cargando pedidos...
                      </div>
                    ) : history.length > 0 ? (
                      <div style={styles.historyList}>
                        {history.map((order) => (
                          <div key={order.id} style={styles.historyItem}>
                            <div style={styles.historyItemHeader}>
                              <span style={styles.historyInvoice}>{order.invoice_number}</span>
                              <span style={{
                                ...styles.historyStatus,
                                background: order.status === "Pagado" ? "rgba(13,148,136,0.15)" : "rgba(217,119,6,0.15)",
                                color: order.status === "Pagado" ? "#0F766E" : "#B45309",
                                border: order.status === "Pagado" ? "1px solid rgba(13,148,136,0.3)" : "1px solid rgba(217,119,6,0.3)",
                              }}>{order.status}</span>
                            </div>
                            <div style={styles.historyItemFooter}>
                              <span style={styles.historyDateIcon}>
                                <span style={{ marginRight: 4, display: "inline-flex", verticalAlign: "middle" }}><IconCalendar /></span>
                                {formatDate(order.created_at)}
                              </span>
                              <strong style={{ color: "var(--text)" }}>{formatCurrency(order.total)}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={styles.historyEmpty}>Este cliente no registra pedidos de venta cerrados.</div>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              <div style={styles.sidePanelEmpty}>
                <div style={styles.emptyIcon}><IconUser /></div>
                <h4 style={{ margin: "0 0 8px 0", color: "var(--text)", fontWeight: 600 }}>Vista de Detalle</h4>
                <p style={{ margin: 0, fontSize: "13px" }}>Selecciona un cliente del directorio para ver su actividad, nivel y compras detalladas.</p>
              </div>
            )}
          </AnimatePresence>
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
  container: { display: "flex", flexDirection: "column", gap: 10, height: "100%" },
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  searchWrapper: { position: "relative", minWidth: 260 },
  searchIcon: {
    position: "absolute",
    left: 14,
    top: "50%",
    transform: "translateY(-50%)",
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
  },
  searchInput: {
    width: "100%",
    padding: "10px 14px 10px 38px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    outline: "none",
    boxSizing: "border-box",
    fontSize: 14,
    transition: "border-color 0.2s, box-shadow 0.2s",
  },
  addBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 14,
    whiteSpace: "nowrap",
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  errorBanner: {
    background: "rgba(220,38,38,0.12)",
    color: "#DC2626",
    border: "1px solid rgba(220,38,38,0.2)",
    borderRadius: 12,
    padding: "12px 16px",
    fontSize: 14,
    marginBottom: 10,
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
    width: 22,
    height: 22,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    display: "inline-block",
    animation: "spin 0.8s linear infinite",
  },
  spinnerSmall: {
    width: 14,
    height: 14,
    border: "2px solid var(--border)",
    borderTop: "2px solid var(--primary)",
    borderRadius: "50%",
    display: "inline-block",
    animation: "spin 0.8s linear infinite",
    marginRight: 6,
    verticalAlign: "middle",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "1fr 390px",
    gap: 24,
    alignItems: "start",
  },
  tableWrapper: {
    width: "100%",
    overflowX: "auto",
  },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left",
    padding: "16px 20px",
    background: "rgba(255,255,255,0.01)",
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
    transition: "background 0.2s, transform 0.15s",
  },
  trSelected: {
    background: "rgba(13,148,136,0.06)",
    borderLeft: "3px solid var(--primary)",
  },
  td: { padding: "16px 20px", fontSize: 14, color: "var(--text)" },
  customerProfile: { display: "flex", alignItems: "center", gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    background: "linear-gradient(135deg, var(--primary) 0%, #0B7D72 100%)",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    fontSize: 16,
    flexShrink: 0,
    boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
  },
  customerName: { fontWeight: 700, color: "var(--text)" },
  customerId: { fontSize: 11, color: "var(--text-muted)", marginTop: 2 },
  contactInfo: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    fontSize: 12,
    color: "var(--text-muted)",
  },
  contactIconText: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  iconSpan: {
    display: "inline-flex",
    color: "var(--text-muted)",
  },
  statPill: {
    background: "rgba(255,255,255,0.03)",
    padding: "4px 10px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    fontWeight: 600,
    fontSize: 13,
  },
  spentAmount: {
    color: "var(--success)",
    fontWeight: 700,
  },
  dateCell: {
    fontSize: 13,
    color: "var(--text-muted)",
  },
  statusBadge: {
    padding: "4px 10px",
    borderRadius: 8,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.02em",
    display: "inline-block",
  },
  deleteBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    color: "var(--text-muted)",
    transition: "color 0.2s",
    padding: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyAddBtn: {
    padding: "10px 20px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 14,
  },

  // Side panel
  sidePanel: {
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-lg)",
    backdropFilter: "blur(20px)",
    display: "flex",
    flexDirection: "column",
    maxHeight: "calc(100vh - 160px)",
    position: "sticky",
    top: 100,
    overflow: "hidden",
  },
  sidePanelEmpty: {
    background: "var(--surface)",
    borderRadius: 24,
    border: "1px dashed var(--border)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "380px",
    color: "var(--text-muted)",
    textAlign: "center",
    padding: 30,
    boxSizing: "border-box",
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: "50%",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid var(--border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 32,
    marginBottom: 16,
    color: "var(--text-muted)",
    opacity: 0.8,
  },
  panelHeader: {
    padding: "20px 24px",
    borderBottom: "1px solid var(--border)",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "rgba(255,255,255,0.01)",
  },
  panelTitleBox: { display: "flex", alignItems: "center", gap: 14 },
  panelAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: "linear-gradient(135deg, var(--primary) 0%, #0B7D72 100%)",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    fontSize: 20,
    boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
  },
  panelName: { margin: 0, fontSize: 16, color: "var(--text)", fontWeight: 800 },
  panelId: { margin: "2px 0 0", fontSize: 11, color: "var(--text-muted)" },
  closeButton: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 18,
    cursor: "pointer",
    padding: 6,
  },
  panelContent: { padding: 24, overflowY: "auto", flex: 1 },
  infoCards: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
    marginBottom: 24,
  },
  sectionSubtitle: {
    margin: "0 0 16px 0",
    fontSize: 13,
    fontWeight: 700,
    color: "var(--text)",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  contactBox: {
    background: "rgba(255,255,255,0.02)",
    padding: 20,
    borderRadius: 16,
    border: "1px solid var(--border)",
    marginBottom: 24,
  },
  contactRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 0",
    borderBottom: "1px solid rgba(255,255,255,0.03)",
    fontSize: 13,
  },
  contactLabel: {
    color: "var(--text-muted)",
  },
  contactVal: {
    color: "var(--text)",
    fontWeight: 600,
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
    padding: 30,
    width: "100%",
    maxWidth: 440,
    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
    backdropFilter: "blur(20px)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: { margin: 0, fontSize: 20, color: "var(--text)", fontWeight: 800 },
  modalCloseBtn: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 18,
    cursor: "pointer",
  },
  form: { display: "flex", flexDirection: "column", gap: 16 },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  label: { fontSize: 11, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" },
  input: {
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s, box-shadow 0.2s",
  },
  modalActions: {
    display: "flex",
    gap: 12,
    justifyContent: "flex-end",
    marginTop: 10,
  },
  cancelBtn: {
    padding: "11px 20px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 14,
  },
  saveBtn: {
    padding: "11px 24px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
  },

  // History section inside lateral panel
  historySection: {
    marginTop: 24,
    borderTop: "1px solid var(--border)",
    paddingTop: 20,
  },
  historyLoading: { fontSize: 13, color: "var(--text-muted)" },
  historyEmpty: { fontSize: 13, color: "var(--text-muted)", fontStyle: "italic" },
  historyList: { display: "flex", flexDirection: "column", gap: 12, maxHeight: 240, overflowY: "auto", paddingRight: 4 },
  historyItem: {
    padding: 14,
    borderRadius: 14,
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    transition: "border-color 0.2s",
  },
  historyItemHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  historyInvoice: { fontSize: 12, fontWeight: 700, color: "var(--primary)" },
  historyStatus: {
    fontSize: 10,
    padding: "2px 6px",
    borderRadius: 6,
    fontWeight: 700,
  },
  historyItemFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 12,
    color: "var(--text-muted)",
  },
  historyDateIcon: {
    display: "flex",
    alignItems: "center",
    fontSize: 11,
  },
};

export default Customers;
