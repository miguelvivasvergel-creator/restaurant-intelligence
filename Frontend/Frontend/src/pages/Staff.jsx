import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import { staffService } from "../services/staffService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import { IconShuffle } from "../components/ui/Icons";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconEdit = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4z"/>
  </svg>
);
const IconDelete = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
  </svg>
);
const IconPay = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
  </svg>
);

const Staff = ({ isComponent = false }) => {
  const [staff, setStaff] = useState([]);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  const [form, setForm] = useState({
    id: null,
    name: "",
    role: "Mesero",
    pin: "",
    salary: 0,
    salary_type: "diario",
    active: true
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await restaurantService.getFirst();
      setRestaurant(res);
      if (res) {
        const staffList = await staffService.getAll(res.id);
        setStaff(staffList);
      }
    } catch (err) {
      toast.error("Error al cargar personal");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const generatePin = () => {
    const newPin = Math.floor(1000 + Math.random() * 9000).toString();
    setForm({ ...form, pin: newPin });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name || !form.pin) {
      toast.error("Nombre y PIN son obligatorios");
      return;
    }

    try {
      if (isEditing) {
        await staffService.update(form.id, form);
        toast.success("Personal actualizado");
      } else {
        await staffService.create(restaurant.id, form);
        toast.success("Nuevo personal registrado");
      }
      setShowModal(false);
      loadData();
    } catch (err) {
      toast.error("Error al guardar");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Estás seguro de eliminar a este empleado?")) return;
    try {
      await staffService.delete(id);
      toast.success("Eliminado correctamente");
      loadData();
    } catch (err) {
      toast.error("Error al eliminar");
    }
  };

  const handlePaySalary = async (id, name) => {
    if (!window.confirm(`¿Confirmar pago de nómina para ${name}? Esto generará un gasto.`)) return;
    try {
      await staffService.paySalary(id);
      toast.success(`Pago registrado para ${name}`);
    } catch (err) {
      toast.error("Error al registrar pago");
    }
  };

  const openAdd = () => {
    setIsEditing(false);
    setForm({ id: null, name: "", role: "Mesero", pin: "", salary: 0, salary_type: "diario", active: true });
    setShowModal(true);
    generatePin();
  };

  const openEdit = (member) => {
    setIsEditing(true);
    setForm(member);
    setShowModal(true);
  };

  if (loading) return isComponent ? <div>Cargando equipo...</div> : <Layout><div>Cargando equipo...</div></Layout>;

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0 }
  };

  const content = (
      <motion.div initial="hidden" animate="show" variants={containerVariants} style={styles.container}>
        <PageHeader
          title="Nómina y Personal"
          description="Administra tu equipo, roles, PINs de seguridad y pagos de nómina desde un solo panel."
          actions={
            <motion.button 
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              style={styles.addBtn} 
              onClick={openAdd}
            >
              + Agregar Personal
            </motion.button>
          }
        />

        <div style={styles.grid}>
          {staff.map((member) => (
            <motion.div 
              variants={itemVariants}
              key={member.id} 
              layout 
              style={styles.card}
            >
              <div style={styles.cardHeader}>
                    <span style={{
                      ...styles.roleBadge, 
                      background: getRoleColors(member.role).bg,
                      color: getRoleColors(member.role).color
                    }}>
                      {member.role}
                    </span>
                <div style={styles.actions}>
                  <button style={styles.iconBtn} onClick={() => openEdit(member)}><IconEdit /></button>
                  <button style={styles.iconBtn} onClick={() => handleDelete(member.id)}><IconDelete /></button>
                </div>
              </div>
              
              <h3 style={styles.memberName}>{member.name}</h3>
              
              <div style={styles.infoRow}>
                <span style={styles.infoLabel}>PIN de Acceso:</span>
                <span style={styles.pinText}>••••</span>
              </div>

              <div style={styles.infoRow}>
                <span style={styles.infoLabel}>Sueldo:</span>
                <span style={styles.salaryText}>
                  {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(member.salary)}
                  <small style={styles.salaryType}> /{member.salary_type}</small>
                </span>
              </div>

              <div style={styles.cardFooter}>
                <button 
                  style={styles.payBtn} 
                  onClick={() => handlePaySalary(member.id, member.name)}
                >
                  <IconPay /> Pagar Nómina
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        <AnimatePresence>
          {showModal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={styles.modalOverlay} 
              onClick={() => setShowModal(false)}
            >
              <motion.div 
                initial={{ scale: 0.95, y: 15 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 15 }}
                style={styles.modal}
                onClick={e => e.stopPropagation()}
              >
                <h2 style={styles.modalTitle}>{isEditing ? "Editar Empleado" : "Nuevo Empleado"}</h2>
                <form onSubmit={handleSave} style={styles.form}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Nombre Completo</label>
                    <input 
                      style={styles.input}
                      value={form.name}
                      onChange={e => setForm({...form, name: e.target.value})}
                      placeholder="Ej: Juan Pérez"
                    />
                  </div>

                  <div style={styles.row}>
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>Rol / Cargo</label>
                      <select 
                        style={styles.input}
                        value={form.role}
                        onChange={e => setForm({...form, role: e.target.value})}
                      >
                        <option>Mesero</option>
                        <option>Cajero</option>
                        <option>Cocina</option>
                        <option>Domicilio</option>
                        <option>Admin</option>
                      </select>
                    </div>
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>PIN (4 dígitos)</label>
                      <div style={styles.pinRow}>
                        <input 
                          style={{...styles.input, flex: 1}}
                          value={form.pin}
                          onChange={e => setForm({...form, pin: e.target.value.replace(/\D/g, "").slice(0,6)})}
                        />
                        <button type="button" onClick={generatePin} style={styles.genBtn} title="Generar PIN al azar" aria-label="Generar PIN al azar"><IconShuffle size={15} /></button>
                      </div>
                    </div>
                  </div>

                  <div style={styles.row}>
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>Sueldo</label>
                      <input 
                        type="number"
                        style={styles.input}
                        value={form.salary}
                        onChange={e => setForm({...form, salary: parseFloat(e.target.value) || 0})}
                      />
                    </div>
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>Frecuencia</label>
                      <select 
                        style={styles.input}
                        value={form.salary_type}
                        onChange={e => setForm({...form, salary_type: e.target.value})}
                      >
                        <option value="diario">Diario</option>
                        <option value="semanal">Semanal</option>
                        <option value="quincenal">Quincenal</option>
                        <option value="mensual">Mensual</option>
                      </select>
                    </div>
                  </div>

                  <div style={styles.modalFooter}>
                    <button type="button" style={styles.cancelBtn} onClick={() => setShowModal(false)}>Cancelar</button>
                    <button type="submit" style={styles.saveBtn}>Guardar Empleado</button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
  );

  return isComponent ? content : <Layout>{content}</Layout>;
};

const getRoleColors = (role) => {
  switch (role) {
    case "Mesero": return { bg: "#DBEAFE", color: "#1E40AF" }; // blue
    case "Cajero": return { bg: "#CCFBF1", color: "#0F766E" }; // teal
    case "Cocina": return { bg: "#FEF3C7", color: "#B45309" }; // amber
    case "Domicilio": return { bg: "#EDE9FE", color: "#6D28D9" }; // purple
    case "Admin": return { bg: "#F1F5F9", color: "#334155" };
    default: return { bg: "#F1F5F9", color: "#475569" };
  }
};

const styles = {
  container: { padding: 0 },
  addBtn: { 
    background: "var(--primary)", 
    color: "var(--bg)", 
    border: "none", 
    padding: "10px 18px", 
    borderRadius: "12px", 
    fontWeight: "700", 
    cursor: "pointer", 
    fontSize: "13px",
    fontFamily: "inherit",
  },
  grid: { 
    display: "grid", 
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", 
    gap: "20px" 
  },
  card: { 
    background: "var(--surface)", 
    border: "1px solid var(--border)", 
    borderRadius: "20px", 
    padding: "20px", 
    position: "relative",
    boxShadow: "var(--shadow-sm)",
  },
  cardHeader: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    marginBottom: "16px" 
  },
  roleBadge: { 
    padding: "4px 10px", 
    borderRadius: "8px", 
    fontSize: "11px", 
    fontWeight: "700", 
    textTransform: "uppercase" 
  },
  actions: { 
    display: "flex", 
    gap: "6px" 
  },
  iconBtn: { 
    background: "rgba(255,255,255,0.02)", 
    border: "1px solid var(--border)", 
    padding: "6px", 
    borderRadius: "8px", 
    cursor: "pointer", 
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "color 0.2s ease, border-color 0.2s ease",
  },
  memberName: { 
    margin: "0 0 16px 0", 
    fontSize: "18px", 
    fontWeight: "800",
    color: "var(--text)" 
  },
  infoRow: { 
    display: "flex", 
    justifyContent: "space-between", 
    marginBottom: "8px", 
    fontSize: "13px" 
  },
  infoLabel: { 
    color: "var(--text-muted)" 
  },
  pinText: { 
    fontFamily: "monospace", 
    fontSize: "15px", 
    fontWeight: "700", 
    color: "var(--primary)" 
  },
  salaryText: { 
    fontWeight: "700",
    color: "var(--text)" 
  },
  salaryType: { 
    fontSize: "11.5px", 
    color: "var(--text-muted)" 
  },
  cardFooter: { 
    marginTop: "20px", 
    paddingTop: "16px", 
    borderTop: "1px solid var(--border)" 
  },
  payBtn: { 
    width: "100%", 
    background: "rgba(13, 148, 136, 0.08)", 
    color: "var(--primary)", 
    border: "1px solid rgba(13, 148, 136, 0.2)", 
    padding: "10px", 
    borderRadius: "10px", 
    fontWeight: "700", 
    cursor: "pointer", 
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  modalOverlay: { 
    position: "fixed", 
    inset: 0, 
    background: "rgba(0,0,0,0.6)", 
    backdropFilter: "blur(6px)", 
    zIndex: 10000, 
    display: "flex", 
    alignItems: "center", 
    justifyContent: "center", 
    padding: "20px" 
  },
  modal: { 
    background: "var(--surface)", 
    border: "1px solid var(--border)", 
    borderRadius: "24px", 
    padding: "32px", 
    width: "100%", 
    maxWidth: "460px",
    boxShadow: "var(--shadow-lg)" 
  },
  modalTitle: { 
    margin: "0 0 24px 0", 
    fontSize: "22px",
    fontWeight: "800" 
  },
  form: { 
    display: "flex", 
    flexDirection: "column", 
    gap: "16px" 
  },
  row: { 
    display: "flex", 
    gap: "16px" 
  },
  inputGroup: { 
    display: "flex", 
    flexDirection: "column", 
    gap: "6px", 
    flex: 1 
  },
  label: { 
    fontSize: "12.5px", 
    color: "var(--text-muted)", 
    fontWeight: "600" 
  },
  input: { 
    background: "var(--bg-soft)", 
    border: "1px solid var(--border-strong)", 
    padding: "12px", 
    borderRadius: "12px", 
    color: "var(--text)", 
    outline: "none", 
    fontSize: "14px",
    boxSizing: "border-box",
  },
  pinRow: { 
    display: "flex", 
    gap: "8px" 
  },
  genBtn: { 
    background: "var(--surface-soft)", 
    border: "1px solid var(--border-strong)", 
    width: "44px", 
    borderRadius: "12px", 
    cursor: "pointer",
    fontSize: "15px" 
  },
  modalFooter: { 
    display: "flex", 
    gap: "12px", 
    marginTop: "12px" 
  },
  cancelBtn: { 
    flex: 1, 
    background: "transparent", 
    border: "1px solid var(--border-strong)", 
    color: "var(--text)", 
    padding: "12px", 
    borderRadius: "12px", 
    cursor: "pointer",
    fontWeight: "600",
    fontSize: "13px",
  },
  saveBtn: { 
    flex: 2, 
    background: "var(--primary)", 
    color: "var(--bg)", 
    border: "none", 
    padding: "12px", 
    borderRadius: "12px", 
    fontWeight: "700", 
    cursor: "pointer",
    fontSize: "13px",
    fontFamily: "inherit",
  }
};

export default Staff;

