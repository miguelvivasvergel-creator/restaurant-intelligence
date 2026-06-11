import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import SectionCard from "../components/ui/SectionCard";
import { restaurantService } from "../services/restaurantService";
import { auditService } from "../services/auditService";
import { toast } from "../store/useToastStore";

/**
 * AuditLog — Visor de auditoría anti-fraude.
 * Quién canceló ventas, abrió/cerró caja, cambió precios o el plan.
 * Solo visible para dueño/gerente.
 */

const ACTION_OPTIONS = [
  { value: "", label: "Todas las acciones" },
  { value: "venta_cancelada", label: "Ventas canceladas" },
  { value: "caja_abierta", label: "Aperturas de caja" },
  { value: "caja_cerrada", label: "Cierres de caja" },
  { value: "precio_modificado", label: "Cambios de precio" },
  { value: "producto_eliminado", label: "Productos eliminados" },
  { value: "plan_cambiado", label: "Cambios de plan" },
];

const ACTION_BADGES = {
  venta_cancelada: { label: "Venta cancelada", color: "#DC2626", bg: "rgba(220,38,38,0.10)" },
  caja_abierta: { label: "Caja abierta", color: "#0F766E", bg: "rgba(13,148,136,0.10)" },
  caja_cerrada: { label: "Caja cerrada", color: "#1D4ED8", bg: "rgba(29,78,216,0.10)" },
  precio_modificado: { label: "Cambio de precio", color: "#B45309", bg: "rgba(217,119,6,0.10)" },
  producto_eliminado: { label: "Producto eliminado", color: "#B45309", bg: "rgba(217,119,6,0.10)" },
  plan_cambiado: { label: "Cambio de plan", color: "#6D28D9", bg: "rgba(109,40,217,0.10)" },
};

const ACTOR_LABELS = { user: "Usuario", staff: "Personal", system: "Sistema", public: "Cliente" };

const AuditLog = () => {
  const [restaurantId, setRestaurantId] = useState(null);
  const [events, setEvents] = useState([]);
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  const loadEvents = async (restId, actionFilter) => {
    try {
      setLoading(true);
      const data = await auditService.getEvents(restId, {
        action: actionFilter || undefined,
        limit: 200,
      });
      setEvents(data);
      setBlocked(false);
    } catch (err) {
      if (err?.response?.status === 403 || err?.response?.status === 402) {
        setBlocked(true);
      } else {
        toast.error("No se pudo cargar la auditoría");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    restaurantService
      .getFirst()
      .then((rest) => {
        setRestaurantId(rest.id);
        return loadEvents(rest.id, "");
      })
      .catch(() => setLoading(false));
  }, []);

  const handleFilterChange = (value) => {
    setAction(value);
    if (restaurantId) loadEvents(restaurantId, value);
  };

  return (
    <Layout>
      <PageHeader
        title="Auditoría"
        subtitle="Registro de operaciones sensibles: quién canceló ventas, manejó la caja o cambió precios."
      />

      <SectionCard
        title="Eventos registrados"
        description="Bitácora de solo-lectura. Los eventos no se pueden editar ni borrar."
      >
        <div style={styles.filterRow}>
          <select
            style={styles.select}
            value={action}
            onChange={(e) => handleFilterChange(e.target.value)}
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {blocked ? (
          <div style={styles.emptyBox}>
            Tu plan actual no incluye el módulo de auditoría. Actualízalo desde la
            página de Suscripción para activarlo.
          </div>
        ) : loading ? (
          <p style={{ color: "var(--text-muted)" }}>Cargando eventos…</p>
        ) : events.length === 0 ? (
          <div style={styles.emptyBox}>
            Aún no hay eventos registrados. Aquí aparecerán las cancelaciones de
            ventas, los movimientos de caja y los cambios de precios.
          </div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Acción</th>
                  <th style={styles.th}>Detalle</th>
                  <th style={styles.th}>Responsable</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const badge = ACTION_BADGES[e.action] || {
                    label: e.action,
                    color: "var(--text-muted)",
                    bg: "var(--border)",
                  };
                  return (
                    <tr key={e.id} style={styles.tr}>
                      <td style={styles.td}>
                        {e.created_at
                          ? new Date(e.created_at).toLocaleString("es-CO", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : "—"}
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.badge,
                            color: badge.color,
                            background: badge.bg,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ ...styles.td, maxWidth: 420 }}>{e.detail || "—"}</td>
                      <td style={styles.td}>
                        <strong>{e.actor_name || "—"}</strong>
                        <span style={styles.actorMeta}>
                          {" "}
                          {ACTOR_LABELS[e.actor_type] || e.actor_type}
                          {e.actor_role ? ` · ${e.actor_role}` : ""}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </Layout>
  );
};

const styles = {
  filterRow: { marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap" },
  select: {
    padding: "9px 12px",
    borderRadius: "var(--radius-sm, 8px)",
    border: "1px solid var(--border)",
    background: "var(--surface)",
    color: "var(--text)",
    fontSize: 13,
  },
  emptyBox: {
    padding: "28px 20px",
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 14,
    border: "1px dashed var(--border)",
    borderRadius: "var(--radius, 12px)",
  },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: {
    textAlign: "left",
    padding: "10px 12px",
    color: "var(--text-muted)",
    fontWeight: 700,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    borderBottom: "1px solid var(--border)",
    whiteSpace: "nowrap",
  },
  tr: { borderBottom: "1px solid var(--border)" },
  td: { padding: "10px 12px", color: "var(--text)", verticalAlign: "top" },
  badge: {
    display: "inline-block",
    padding: "4px 10px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  actorMeta: { color: "var(--text-muted)", fontSize: 12 },
};

export default AuditLog;
