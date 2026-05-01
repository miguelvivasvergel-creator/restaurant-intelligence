import { useEffect, useState } from "react";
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

const formatCurrency = (val) => `$${Number(val || 0).toFixed(2)}`;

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

  const content = (
    <div>
      <PageHeader
        title="Gestión de Gastos"
        description="Registra y controla los egresos de tu restaurante para conocer tu utilidad real."
        actions={
          <button style={styles.addBtn} onClick={() => setShowModal(true)}>
            + Nuevo Gasto
          </button>
        }
      />

      <div style={styles.statsRow}>
        <MetricCard 
          title="Total Egresos" 
          value={formatCurrency(totalMonth)} 
          icon="💸"
          color="#ef4444"
        />
        <MetricCard 
          title="Registros" 
          value={expenses.length} 
          icon="📄"
          color="#3b82f6"
        />
      </div>

      <SectionCard title="Historial de Gastos">
        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Fecha</th>
                <th style={styles.th}>Categoría</th>
                <th style={styles.th}>Descripción</th>
                <th style={styles.th}>Monto</th>
                <th style={styles.th}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan="5" style={styles.emptyTd}>No hay gastos registrados.</td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.id} style={styles.tr}>
                    <td style={styles.td}>{new Date(exp.date).toLocaleDateString()}</td>
                    <td style={styles.td}>
                      <span style={styles.catBadge}>{exp.category}</span>
                    </td>
                    <td style={styles.td}>{exp.description || "—"}</td>
                    <td style={{ ...styles.td, fontWeight: "700", color: "#ef4444" }}>
                      {formatCurrency(exp.amount)}
                    </td>
                    <td style={styles.td}>
                      <button style={styles.deleteBtn} onClick={() => handleDelete(exp.id)}>
                        🗑️
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {showModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <h2 style={styles.modalTitle}>Registrar Gasto</h2>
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
                <label style={styles.label}>Monto ($)</label>
                <input 
                  type="number"
                  step="0.01"
                  style={styles.input}
                  value={form.amount}
                  onChange={e => setForm({...form, amount: e.target.value})}
                  placeholder="0.00"
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Fecha</label>
                <input 
                  type="date"
                  style={styles.input}
                  value={form.date}
                  onChange={e => setForm({...form, date: e.target.value})}
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Descripción (Opcional)</label>
                <textarea 
                  style={styles.textarea}
                  value={form.description}
                  onChange={e => setForm({...form, description: e.target.value})}
                  placeholder="Ej: Pago de luz mes de Mayo"
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" style={styles.cancelBtn} onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" style={styles.saveBtn}>
                  Guardar Gasto
                </button>
              </div>
            </form>
          </div>
        </div>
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
  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: 20,
    marginBottom: 24,
  },
  addBtn: {
    background: "var(--primary)",
    color: "#fff",
    border: "none",
    padding: "10px 20px",
    borderRadius: 10,
    fontWeight: "700",
    cursor: "pointer",
  },
  tableWrapper: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", padding: "12px 16px", borderBottom: "1px solid var(--border)", color: "var(--text-muted)", fontSize: 13, textTransform: "uppercase" },
  td: { padding: "16px", borderBottom: "1px solid var(--border)", fontSize: 14 },
  tr: { transition: "background 0.2s", ":hover": { background: "rgba(255,255,255,0.02)" } },
  emptyTd: { padding: "40px", textAlign: "center", color: "var(--text-muted)" },
  catBadge: { background: "rgba(255,255,255,0.05)", padding: "4px 10px", borderRadius: 6, fontSize: 12 },
  deleteBtn: { background: "none", border: "none", cursor: "pointer", fontSize: 16 },
  modalOverlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 },
  modal: { background: "var(--surface)", padding: 32, borderRadius: 20, width: "100%", maxWidth: 450, border: "1px solid var(--border)" },
  modalTitle: { margin: "0 0 24px 0", fontSize: 20 },
  form: { display: "grid", gap: 20 },
  formGroup: { display: "grid", gap: 8 },
  label: { fontSize: 14, fontWeight: "600" },
  input: { background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, color: "#fff" },
  select: { background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, color: "#fff" },
  textarea: { background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, color: "#fff", minHeight: 80, resize: "vertical" },
  modalActions: { display: "flex", gap: 12, marginTop: 10 },
  cancelBtn: { flex: 1, padding: 12, borderRadius: 10, border: "1px solid var(--border)", background: "none", color: "#fff", cursor: "pointer" },
  saveBtn: { flex: 1, padding: 12, borderRadius: 10, border: "none", background: "var(--primary)", color: "#fff", fontWeight: "700", cursor: "pointer" },
};

export default Expenses;
