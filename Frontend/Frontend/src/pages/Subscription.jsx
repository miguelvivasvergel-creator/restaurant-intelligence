import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import SectionCard from "../components/ui/SectionCard";
import { restaurantService } from "../services/restaurantService";
import { subscriptionService } from "../services/subscriptionService";
import { invalidateSubscriptionCache } from "../hooks/useSubscription";
import { decodeToken } from "../utils/authUtils";
import { toast } from "../store/useToastStore";

const formatCOP = (val) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val || 0);

const FEATURE_LABELS = {
  pos: "Punto de venta y caja",
  kitchen: "Monitor de cocina en tiempo real",
  public_menu: "Menú público digital",
  qr_tables: "QR por mesa",
  online_orders: "Pedidos online desde el menú",
  inventory: "Inventario por ingredientes y recetas",
  purchases: "Compras y proveedores",
  whatsapp_bot: "Bot de pedidos por WhatsApp (IA)",
  crm: "Base de clientes (CRM)",
  loyalty: "Fidelización de clientes",
  audit: "Auditoría anti-fraude",
  alerts: "Alertas proactivas al dueño",
  multi_location: "Dashboard multi-sede",
  dian: "Facturación electrónica",
};

const STATUS_LABELS = {
  active: { text: "Activa", color: "#0F766E", bg: "rgba(13,148,136,0.12)" },
  trial: { text: "Prueba gratuita", color: "#B45309", bg: "rgba(217,119,6,0.12)" },
  past_due: { text: "Pago pendiente", color: "#B45309", bg: "rgba(217,119,6,0.12)" },
  suspended: { text: "Suspendida", color: "#DC2626", bg: "rgba(220,38,38,0.12)" },
  cancelled: { text: "Cancelada", color: "#DC2626", bg: "rgba(220,38,38,0.12)" },
};

const Subscription = () => {
  const [restaurant, setRestaurant] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState(null);

  const token = localStorage.getItem("token");
  const role = (decodeToken(token)?.role || "").toLowerCase();
  const isAdmin = role === "admin" || role === "administrador";

  const loadData = async () => {
    try {
      setLoading(true);
      const rest = await restaurantService.getFirst();
      const [sub, catalog] = await Promise.all([
        subscriptionService.getSubscription(rest.id),
        subscriptionService.getPlans(),
      ]);
      setRestaurant(rest);
      setSubscription(sub);
      setPlans(catalog);
    } catch {
      toast.error("No se pudo cargar la información de suscripción");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChangePlan = async (planCode) => {
    if (!restaurant) return;
    if (!window.confirm(`¿Cambiar el plan del restaurante a "${planCode}"?`)) return;
    try {
      setChanging(planCode);
      const sub = await subscriptionService.changePlan(restaurant.id, planCode);
      setSubscription(sub);
      invalidateSubscriptionCache();
      toast.success("Plan actualizado correctamente");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "No se pudo cambiar el plan");
    } finally {
      setChanging(null);
    }
  };

  const statusInfo = STATUS_LABELS[subscription?.status] || STATUS_LABELS.active;

  return (
    <Layout>
      <PageHeader
        title="Suscripción"
        subtitle="Plan actual de tu restaurante y opciones de mejora."
      />

      {loading ? (
        <p style={{ color: "var(--text-muted)" }}>Cargando suscripción…</p>
      ) : (
        <div style={styles.container}>
          {subscription && (
            <SectionCard
              title="Plan actual"
              description="Estado de la suscripción de este restaurante."
            >
              <div style={styles.currentRow}>
                <div>
                  <div style={styles.currentPlanName}>{subscription.plan_name}</div>
                  <div style={styles.currentPrice}>
                    {subscription.price_cop_month > 0
                      ? `${formatCOP(subscription.price_cop_month)} / mes`
                      : "Sin costo (acceso completo)"}
                  </div>
                </div>
                <span
                  style={{
                    ...styles.statusBadge,
                    color: statusInfo.color,
                    background: statusInfo.bg,
                  }}
                >
                  {statusInfo.text}
                  {subscription.days_left != null && subscription.status === "trial"
                    ? ` — ${subscription.days_left} días restantes`
                    : ""}
                </span>
              </div>

              {subscription.read_only && (
                <div style={styles.warningBox}>
                  La suscripción está vencida o suspendida: el sistema queda en modo
                  solo-lectura (puedes consultar y exportar, no registrar ventas).
                </div>
              )}

              <div style={styles.featureGrid}>
                {(subscription.features || []).map((f) => (
                  <div key={f} style={styles.featureItem}>
                    <span style={styles.check}>✓</span>
                    {FEATURE_LABELS[f] || f}
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <div style={styles.plansGrid}>
            {plans.map((plan) => {
              const isCurrent = subscription?.plan === plan.code;
              return (
                <motion.div
                  key={plan.code}
                  whileHover={{ y: -3 }}
                  style={{
                    ...styles.planCard,
                    ...(plan.code === "pro" ? styles.planCardHighlight : {}),
                  }}
                >
                  {plan.code === "pro" && <span style={styles.popularTag}>Recomendado</span>}
                  <h3 style={styles.planName}>{plan.name}</h3>
                  <div style={styles.planPrice}>
                    {formatCOP(plan.price_cop_month)}
                    <span style={styles.planPriceSuffix}> / mes</span>
                  </div>
                  <p style={styles.planDescription}>{plan.description}</p>

                  <ul style={styles.planFeatures}>
                    {plan.features.map((f) => (
                      <li key={f} style={styles.planFeatureItem}>
                        <span style={styles.check}>✓</span> {FEATURE_LABELS[f] || f}
                      </li>
                    ))}
                    {plan.max_staff_users && (
                      <li style={styles.planFeatureItem}>
                        <span style={styles.check}>✓</span> Hasta {plan.max_staff_users} usuarios
                      </li>
                    )}
                  </ul>

                  {isAdmin && (
                    <button
                      style={{
                        ...styles.planBtn,
                        ...(isCurrent ? styles.planBtnCurrent : {}),
                      }}
                      disabled={isCurrent || changing === plan.code}
                      onClick={() => handleChangePlan(plan.code)}
                    >
                      {isCurrent
                        ? "Plan actual"
                        : changing === plan.code
                        ? "Cambiando…"
                        : "Cambiar a este plan"}
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>

          <p style={styles.footnote}>
            El cobro automático con pasarela de pagos (Wompi / MercadoPago) estará
            disponible próximamente; por ahora los cambios de plan los gestiona el
            administrador.
          </p>
        </div>
      )}
    </Layout>
  );
};

const styles = {
  container: { display: "flex", flexDirection: "column", gap: 24 },
  currentRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },
  currentPlanName: { fontSize: 22, fontWeight: 800, color: "var(--text)" },
  currentPrice: { fontSize: 14, color: "var(--text-muted)", marginTop: 2 },
  statusBadge: {
    padding: "6px 14px",
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 700,
  },
  warningBox: {
    padding: "12px 16px",
    borderRadius: "var(--radius, 12px)",
    background: "rgba(220,38,38,0.08)",
    border: "1px solid rgba(220,38,38,0.25)",
    color: "#DC2626",
    fontSize: 13,
    marginBottom: 16,
  },
  featureGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
    gap: 8,
  },
  featureItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13,
    color: "var(--text)",
  },
  check: { color: "var(--primary)", fontWeight: 800 },
  plansGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: 16,
  },
  planCard: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: 10,
    padding: 24,
    borderRadius: "var(--radius, 14px)",
    border: "1px solid var(--border)",
    background: "var(--surface)",
  },
  planCardHighlight: {
    border: "2px solid var(--primary)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.06)",
  },
  popularTag: {
    position: "absolute",
    top: -12,
    right: 16,
    padding: "4px 12px",
    borderRadius: 999,
    background: "var(--primary)",
    color: "#fff",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 0.4,
  },
  planName: { margin: 0, fontSize: 18, fontWeight: 800, color: "var(--text)" },
  planPrice: { fontSize: 26, fontWeight: 800, color: "var(--text)" },
  planPriceSuffix: { fontSize: 13, fontWeight: 500, color: "var(--text-muted)" },
  planDescription: { margin: 0, fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5 },
  planFeatures: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: 6,
    flex: 1,
  },
  planFeatureItem: {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    fontSize: 13,
    color: "var(--text)",
  },
  planBtn: {
    marginTop: 12,
    padding: "12px 16px",
    borderRadius: "var(--radius-sm, 10px)",
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
  },
  planBtnCurrent: {
    background: "var(--border)",
    color: "var(--text-muted)",
    cursor: "default",
  },
  footnote: { fontSize: 12, color: "var(--text-muted)", margin: 0 },
};

export default Subscription;
