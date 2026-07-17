import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { deliveryService } from "../services/deliveryService";
import { toast } from "../store/useToastStore";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS — Lucide-style, 2px stroke
   ═══════════════════════════════════════════════════════════════════ */
const IconPlus = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);
const IconTruck = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
    <path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
    <circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" />
  </svg>
);
const IconPhone = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);
const IconEdit = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z" />
  </svg>
);
const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);
const IconX = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

/* ═══════════════════════════════════════════════════════════════════
   CREATE / EDIT MODAL
   ═══════════════════════════════════════════════════════════════════ */
const ServiceModal = ({ initial, onClose, onSave }) => {
  const isEdit = Boolean(initial);
  const [form, setForm] = useState({
    name: initial?.name || "",
    phone: initial?.phone || "",
    active: initial?.active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const phone = form.phone.trim();
    if (!name) return setErr("El nombre de la mensajería es obligatorio.");
    if (phone.replace(/\D/g, "").length < 7) return setErr("Ingresa un teléfono válido (al menos 7 dígitos).");

    setSaving(true);
    setErr("");
    const ok = await onSave({ name, phone, active: form.active });
    if (!ok) setSaving(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={styles.overlay}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        style={styles.modal}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.modalHeader}>
          <h3 style={styles.modalTitle}>
            {isEdit ? "Editar mensajería" : "Nueva mensajería externa"}
          </h3>
          <button onClick={onClose} style={styles.iconBtn} aria-label="Cerrar">
            <IconX />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Nombre de la empresa</label>
            <input
              style={styles.input}
              placeholder="Ej. Rappi, Mensajeros del Sur"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Número de WhatsApp</label>
            <input
              style={styles.input}
              type="tel"
              placeholder="300 123 4567"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <p style={styles.hint}>
              Es el número desde el que la mensajería responde "sí, va el repartidor" o
              "no tengo cupo". El bot lo usa para asignar el domicilio automáticamente.
            </p>
          </div>

          <label style={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <span>Activa (el bot puede asignarle pedidos)</span>
          </label>

          {err ? <p style={styles.error}>{err}</p> : null}

          <div style={styles.modalActions}>
            <button type="button" onClick={onClose} style={styles.btnGhost} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" style={styles.btnPrimary} disabled={saving}>
              {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Agregar mensajería"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════════════════ */
const MensajeriasExternas = () => {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, editing: null });
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await deliveryService.getAll();
      setServices(Array.isArray(data) ? data : []);
    } catch {
      toast.error("No se pudieron cargar las mensajerías.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (payload) => {
    try {
      if (modal.editing) {
        await deliveryService.update(modal.editing.id, payload);
        toast.success("Mensajería actualizada.");
      } else {
        await deliveryService.create(payload);
        toast.success("Mensajería agregada.");
      }
      setModal({ open: false, editing: null });
      await load();
      return true;
    } catch (e) {
      const msg = e?.response?.data?.detail || "No se pudo guardar la mensajería.";
      toast.error(msg);
      return false;
    }
  };

  const toggleActive = async (svc) => {
    setBusyId(svc.id);
    try {
      await deliveryService.update(svc.id, { active: !svc.active });
      await load();
    } catch {
      toast.error("No se pudo cambiar el estado.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (svc) => {
    if (!window.confirm(`¿Eliminar la mensajería "${svc.name}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    setBusyId(svc.id);
    try {
      await deliveryService.delete(svc.id);
      toast.success("Mensajería eliminada.");
      await load();
    } catch {
      toast.error("No se pudo eliminar la mensajería.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Layout>
      <PageHeader
        title="Mensajerías Externas"
        description="Empresas de domicilio a las que el bot puede ofrecer un pedido por WhatsApp. Cuando responden aceptando, el pedido se asigna y la cocina se entera al instante."
        actions={
          <button style={styles.btnPrimary} onClick={() => setModal({ open: true, editing: null })}>
            <IconPlus /> Agregar mensajería
          </button>
        }
      />

      <SectionCard
        title="Empresas registradas"
        description="El número debe ser el de WhatsApp desde el que la empresa confirma o rechaza los domicilios."
      >
        {loading ? (
          <p style={styles.muted}>Cargando…</p>
        ) : services.length === 0 ? (
          <EmptyState
            title="Aún no hay mensajerías"
            description="Agrega tu primera empresa de domicilios para que el bot pueda despachar pedidos a domicilio automáticamente."
          />
        ) : (
          <div style={styles.list}>
            {services.map((svc) => (
              <motion.div
                key={svc.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={styles.row}
              >
                <div style={styles.rowIcon}>
                  <IconTruck />
                </div>

                <div style={styles.rowInfo}>
                  <p style={styles.rowName}>{svc.name}</p>
                  <p style={styles.rowPhone}>
                    <IconPhone /> {svc.phone || "Sin número"}
                  </p>
                </div>

                <button
                  onClick={() => toggleActive(svc)}
                  disabled={busyId === svc.id}
                  style={{
                    ...styles.statusChip,
                    ...(svc.active ? styles.statusActive : styles.statusInactive),
                  }}
                  title="Cambiar estado"
                >
                  {svc.active ? "Activa" : "Inactiva"}
                </button>

                <div style={styles.rowActions}>
                  <button
                    style={styles.iconBtn}
                    onClick={() => setModal({ open: true, editing: svc })}
                    disabled={busyId === svc.id}
                    aria-label="Editar"
                  >
                    <IconEdit />
                  </button>
                  <button
                    style={{ ...styles.iconBtn, ...styles.iconBtnDanger }}
                    onClick={() => handleDelete(svc)}
                    disabled={busyId === svc.id}
                    aria-label="Eliminar"
                  >
                    <IconTrash />
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </SectionCard>

      <AnimatePresence>
        {modal.open && (
          <ServiceModal
            initial={modal.editing}
            onClose={() => setModal({ open: false, editing: null })}
            onSave={handleSave}
          />
        )}
      </AnimatePresence>
    </Layout>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   STYLES — tokens del tema (consistentes con el resto del panel)
   ═══════════════════════════════════════════════════════════════════ */
const styles = {
  muted: { color: "var(--text-muted)", fontSize: 14, margin: 0 },

  list: { display: "flex", flexDirection: "column", gap: 10 },

  row: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "14px 16px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "var(--surface)",
    flexWrap: "wrap",
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    background: "var(--primary-soft)",
    border: "1px solid rgba(13,148,136,0.20)",
    color: "var(--primary)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowInfo: { flex: 1, minWidth: 140 },
  rowName: { margin: 0, color: "var(--text)", fontSize: 14.5, fontWeight: 700 },
  rowPhone: {
    margin: "4px 0 0",
    color: "var(--text-muted)",
    fontSize: 12.5,
    display: "flex",
    alignItems: "center",
    gap: 6,
  },

  statusChip: {
    border: "none",
    borderRadius: 999,
    padding: "6px 14px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  statusActive: {
    background: "var(--primary-soft)",
    color: "var(--primary-strong)",
    border: "1px solid rgba(13,148,136,0.25)",
  },
  statusInactive: {
    background: "var(--surface-muted)",
    color: "var(--text-muted)",
    border: "1px solid var(--border)",
  },

  rowActions: { display: "flex", gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text-muted)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
    transition: "all 0.2s ease",
  },
  iconBtnDanger: {
    borderColor: "rgba(220,38,38,0.25)",
    background: "rgba(220,38,38,0.08)",
    color: "#dc2626",
  },

  btnPrimary: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 13.5,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  btnGhost: {
    padding: "10px 18px",
    borderRadius: 12,
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    fontWeight: 600,
    fontSize: 13.5,
    cursor: "pointer",
    fontFamily: "inherit",
  },

  /* Modal */
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 9000,
    background: "rgba(15, 23, 42, 0.45)",
    backdropFilter: "blur(4px)",
    WebkitBackdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: 440,
    background: "var(--surface)",
    borderRadius: 16,
    border: "1px solid var(--border)",
    boxShadow: "0 24px 60px rgba(0,0,0,0.25)",
    padding: 24,
    boxSizing: "border-box",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    margin: 0,
    fontFamily: "var(--font-display)",
    fontSize: 19,
    fontWeight: 700,
    color: "var(--text)",
  },
  form: { display: "flex", flexDirection: "column", gap: 16 },
  field: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 13, fontWeight: 600, color: "var(--text)" },
  input: {
    padding: "11px 14px",
    borderRadius: 10,
    border: "1px solid var(--border-strong)",
    background: "var(--bg)",
    color: "var(--text)",
    fontSize: 14,
    fontFamily: "inherit",
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
  },
  hint: { margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 },
  checkboxRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13.5,
    color: "var(--text)",
    cursor: "pointer",
  },
  error: {
    margin: 0,
    color: "#dc2626",
    fontSize: 13,
    background: "rgba(220,38,38,0.08)",
    border: "1px solid rgba(220,38,38,0.2)",
    borderRadius: 8,
    padding: "8px 12px",
  },
  modalActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
};

export default MensajeriasExternas;
