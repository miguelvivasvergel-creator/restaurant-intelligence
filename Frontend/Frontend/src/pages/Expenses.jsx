import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import SectionCard from "../components/ui/SectionCard";
import MetricCard from "../components/ui/MetricCard";
import { expensesService } from "../services/expensesService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";

const CATEGORIES = [
  "Insumos / Compras",
  "Nómina / Sueldos",
  "Servicios (Luz, Agua, Gas)",
  "Renta / Local",
  "Publicidad / Marketing",
  "Mantenimiento",
  "Otros",
];

const formatCOP = (val) => {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val ?? 0);
};

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconPlus = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
  </svg>
);

const IconCalendar = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const Expenses = ({ isComponent = false }) => {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    category: CATEGORIES[0],
    amount: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
  });

  const loadData = async () => {
    try {
      const rest = await restaurantService.getFirst();
      setRestaurantId(rest.id);
      const data = await expensesService.getAll(rest.id);
      setExpenses(data);
    } catch (err) {
      console.error(err);
      toast.error("Error al cargar gastos");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      toast.error("El monto debe ser mayor a 0");
      return;
    }

    try {
      await expensesService.create({
        ...form,
        restaurant_id: restaurantId,
        amount: Number(form.amount),
        date: new Date(form.date).toISOString(),
      });
      toast.success("Gasto registrado con éxito");
      setShowModal(false);
      setForm({
        category: CATEGORIES[0],
        amount: "",
        description: "",
        date: new Date().toISOString().split("T")[0],
      });
      loadData();
    } catch (err) {
      toast.error("Error al registrar gasto");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Estás seguro de eliminar este registro?")) return;
    try {
      await expensesService.delete(id);
      toast.success("Gasto eliminado");
      loadData();
    } catch (err) {
      toast.error("No se pudo eliminar");
    }
  };

  const totalMonth = expenses.reduce((acc, exp) => acc + exp.amount, 0);

  const formatRowDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const pageHeaderActions = (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      style={styles.addBtn}
      onClick={() => setShowModal(true)}
    >
      <IconPlus /> Nuevo Gasto
    </motion.button>
  );

  const content = (
    <div style={styles.expensesContainer}>
      <PageHeader
        title="Gestión de Gastos"
        description="Registra egresos de caja, costos de insumos, nóminas y servicios operativos para calcular la rentabilidad real del negocio."
        actions={pageHeaderActions}
      />

      <div style={styles.statsRow}>
        <MetricCard 
          title="Total Egresos Registrados" 
          value={formatCOP(totalMonth)} 
          color="var(--danger)"
        />
        <MetricCard 
          title="Transacciones Totales" 
          value={expenses.length} 
          color="var(--info)"
        />
      </div>

      <SectionCard padding={0}>
        <div style={styles.tableWrapper}>
          {loading ? (
            <div style={styles.loadingState}>
              <span style={styles.spinner} />
              Cargando historial de egresos...
            </div>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Categoría</th>
                  <th style={styles.th}>Descripción</th>
                  <th style={styles.th}>Monto</th>
                  <th style={styles.th}></th>
                </tr>
              </thead>
              <tbody>
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={styles.emptyTd}>No se registran transacciones de egreso en el sistema.</td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} style={styles.tr}>
                      <td style={styles.td}>
                        <div style={styles.dateCell}>
                          <span style={{ marginRight: 6, display: "inline-flex", verticalAlign: "middle" }}><IconCalendar /></span>
                          {formatRowDate(exp.date)}
                        </div>
                      </td>
                      <td style={styles.td}>
                        <span style={styles.catBadge}>{exp.category}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={styles.descText}>{exp.description || "Sin descripción"}</span>
                      </td>
                      <td style={{ ...styles.td, fontWeight: "700", color: "var(--danger)" }}>
                        {formatCOP(exp.amount)}
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <motion.button 
                            whileHover={{ scale: 1.15, color: "var(--danger)" }}
                            whileTap={{ scale: 0.9 }}
                            style={styles.deleteBtn} 
                            onClick={() => handleDelete(exp.id)}
                            title="Eliminar gasto"
                          >
                            <IconTrash />
                          </motion.button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>

      <AnimatePresence>
        {showModal && (
          <div style={styles.modalOverlay} onClick={() => setShowModal(false)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ duration: 0.25 }}
              style={styles.modal}
              onClick={e => e.stopPropagation()}
            >
              <div style={styles.modalHeader}>
                <h2 style={styles.modalTitle}>Registrar Gasto</h2>
                <button style={styles.closeBtn} onClick={() => setShowModal(false)}>
                  <IconClose />
                </button>
              </div>

              <form onSubmit={handleSubmit} style={styles.form}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Categoría</label>
                  <select 
                    style={styles.select}
                    value={form.category}
                    onChange={e => setForm({...form, category: e.target.value})}
                  >
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Monto del Gasto (COP) *</label>
                  <input 
                    type="number"
                    step="0.01"
                    style={styles.input}
                    value={form.amount}
                    onChange={e => setForm({...form, amount: e.target.value})}
                    placeholder="Monto en pesos"
                    required
                    autoFocus
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Fecha de Transacción *</label>
                  <input 
                    type="date"
                    style={styles.input}
                    value={form.date}
                    onChange={e => setForm({...form, date: e.target.value})}
                    required
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Descripción o Concepto (Opcional)</label>
                  <textarea 
                    style={styles.textarea}
                    value={form.description}
                    onChange={e => setForm({...form, description: e.target.value})}
                    placeholder="Ej. Pago de servicio de energía mes de Mayo"
                  />
                </div>

                <div style={styles.modalActions}>
                  <button type="button" style={styles.cancelBtn} onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                  <motion.button 
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit" 
                    style={styles.saveBtn}
                  >
                    Guardar Gasto
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
  expensesContainer: { display: "flex", flexDirection: "column", gap: 10, height: "100%" },
  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 20,
    marginBottom: 10,
  },
  addBtn: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    border: "none",
    padding: "10px 18px",
    borderRadius: 12,
    fontWeight: "700",
    cursor: "pointer",
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  tableWrapper: { overflowX: "auto" },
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
  td: { padding: "16px 20px", borderBottom: "1px solid var(--border)", fontSize: 14, color: "var(--text)" },
  tr: {
    borderBottom: "1px solid var(--border)",
    transition: "background 0.2s",
  },
  dateCell: {
    fontSize: 13,
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
  },
  descText: {
    color: "var(--text-muted)",
    fontSize: 13.5,
  },
  emptyTd: { padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: 14 },
  catBadge: {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid var(--border)",
    color: "var(--text)",
    padding: "4px 10px",
    borderRadius: 8,
    fontSize: 11,
    fontWeight: 600,
  },
  deleteBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    color: "var(--text-muted)",
    padding: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingState: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    padding: 60,
    color: "var(--text-muted)",
    fontSize: 14,
  },
  spinner: {
    width: 22,
    height: 22,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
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
    padding: 26,
    borderRadius: 24,
    width: "100%",
    maxWidth: 440,
    border: "1px solid var(--border)",
    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
    backdropFilter: "blur(20px)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: { margin: 0, fontSize: 18, color: "var(--text)", fontWeight: 800 },
  closeBtn: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 18,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  form: { display: "flex", flexDirection: "column", gap: 16 },
  formGroup: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 11, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s",
  },
  select: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    cursor: "pointer",
  },
  textarea: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    minHeight: 80,
    resize: "vertical",
    fontFamily: "inherit",
  },
  modalActions: { display: "flex", gap: 12, marginTop: 10 },
  cancelBtn: {
    flex: 1,
    padding: "11px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    padding: "11px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: "700",
    cursor: "pointer",
    fontSize: 14,
  },
};

export default Expenses;
