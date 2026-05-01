import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { staffService } from "../services/staffService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";
import { motion, AnimatePresence } from "framer-motion";

const Staff = () => {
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
      toast.success(`Pago registrado para ${name} 💸`);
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

  if (loading) return <Layout><div>Cargando equipo...</div></Layout>;

  return (
    <Layout>
      <div style={styles.container}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Gestión de Personal</h1>
            <p style={styles.subtitle}>Administra tu equipo, roles y pagos de nómina</p>
          </div>
          <button style={styles.addBtn} onClick={openAdd}>
            + Agregar Personal
          </button>
        </div>

        <div style={styles.grid}>
          {staff.map((member) => (
            <motion.div 
              key={member.id} 
              layout 
              initial={{ opacity: 0, y: 20 }} 
              animate={{ opacity: 1, y: 0 }}
              style={styles.card}
            >
              <div style={styles.cardHeader}>
                <div style={{...styles.roleBadge, backgroundColor: getRoleColor(member.role)}}>
                  {member.role}
                </div>
                <div style={styles.actions}>
                  <button style={styles.iconBtn} onClick={() => openEdit(member)}>✏️</button>
                  <button style={styles.iconBtn} onClick={() => handleDelete(member.id)}>🗑️</button>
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
                  {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(member.salary)}
                  <small style={styles.salaryType}> /{member.salary_type}</small>
                </span>
              </div>

              <div style={styles.cardFooter}>
                <button 
                  style={styles.payBtn} 
                  onClick={() => handlePaySalary(member.id, member.name)}
                >
                  💸 Pagar Nómina
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        <AnimatePresence>
          {showModal && (
            <div style={styles.modalOverlay} onClick={() => setShowModal(false)}>
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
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
                        <button type="button" onClick={generatePin} style={styles.genBtn}>🎲</button>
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
            </div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
};

const getRoleColor = (role) => {
  switch (role) {
    case "Mesero": return "#3b82f6";
    case "Cajero": return "#10b981";
    case "Cocina": return "#f59e0b";
    case "Domicilio": return "#8b5cf6";
    default: return "#64748b";
  }
};

const styles = {
  container: { padding: "20px" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "32px" },
  title: { margin: 0, fontSize: "28px", fontWeight: "800", color: "var(--text)" },
  subtitle: { margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: "14px" },
  addBtn: { background: "#22C55E", color: "#000", border: "none", padding: "12px 24px", borderRadius: "12px", fontWeight: "700", cursor: "pointer", fontSize: "14px" },
  
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "20px" },
  card: { background: "var(--bg-soft)", border: "1px solid var(--border)", borderRadius: "20px", padding: "20px", position: "relative" },
  cardHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" },
  roleBadge: { color: "#fff", padding: "4px 12px", borderRadius: "8px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" },
  actions: { display: "flex", gap: "8px" },
  iconBtn: { background: "rgba(255,255,255,0.05)", border: "none", padding: "6px", borderRadius: "8px", cursor: "pointer", fontSize: "14px" },
  
  memberName: { margin: "0 0 16px 0", fontSize: "20px", fontWeight: "700" },
  infoRow: { display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "14px" },
  infoLabel: { color: "var(--text-muted)" },
  pinText: { fontFamily: "monospace", fontSize: "16px", fontWeight: "700", color: "#22C55E" },
  salaryText: { fontWeight: "600" },
  salaryType: { fontSize: "12px", color: "var(--text-muted)" },
  
  cardFooter: { marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--border)" },
  payBtn: { width: "100%", background: "rgba(34, 197, 94, 0.1)", color: "#22C55E", border: "1px solid rgba(34, 197, 94, 0.2)", padding: "10px", borderRadius: "10px", fontWeight: "600", cursor: "pointer", transition: "0.2s" },

  modalOverlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" },
  modal: { background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "24px", padding: "32px", width: "100%", maxWidth: "500px" },
  modalTitle: { margin: "0 0 24px 0", fontSize: "24px" },
  form: { display: "flex", flexDirection: "column", gap: "20px" },
  row: { display: "flex", gap: "16px" },
  inputGroup: { display: "flex", flexDirection: "column", gap: "8px", flex: 1 },
  label: { fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" },
  input: { background: "var(--bg-soft)", border: "1px solid var(--border)", padding: "12px", borderRadius: "12px", color: "var(--text)", outline: "none", fontSize: "15px" },
  pinRow: { display: "flex", gap: "8px" },
  genBtn: { background: "var(--border)", border: "none", width: "44px", borderRadius: "12px", cursor: "pointer" },
  modalFooter: { display: "flex", gap: "12px", marginTop: "12px" },
  cancelBtn: { flex: 1, background: "transparent", border: "1px solid var(--border)", color: "var(--text)", padding: "14px", borderRadius: "12px", cursor: "pointer" },
  saveBtn: { flex: 2, background: "#22C55E", color: "#000", border: "none", padding: "14px", borderRadius: "12px", fontWeight: "700", cursor: "pointer" }
};

export default Staff;
