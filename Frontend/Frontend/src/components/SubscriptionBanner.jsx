import { useNavigate } from "react-router-dom";
import { useSubscription } from "../hooks/useSubscription";

/**
 * SubscriptionBanner — aviso global del estado de la suscripción.
 *
 * No renderiza NADA para suscripciones activas normales (plan fundador o
 * pagas al día): cero impacto visual para el caso común. Solo aparece en:
 * - trial: días restantes de prueba.
 * - read_only (vencida/suspendida): aviso de modo solo-lectura.
 */
const SubscriptionBanner = () => {
  const navigate = useNavigate();
  const { subscription } = useSubscription();

  if (!subscription) return null;

  const isTrial = subscription.status === "trial" && subscription.active;
  const isReadOnly = subscription.read_only;

  if (!isTrial && !isReadOnly) return null;

  const palette = isReadOnly
    ? { color: "#DC2626", bg: "rgba(220,38,38,0.08)", border: "rgba(220,38,38,0.3)" }
    : { color: "#B45309", bg: "rgba(217,119,6,0.08)", border: "rgba(217,119,6,0.3)" };

  const message = isReadOnly
    ? "Tu suscripción está vencida o suspendida: el sistema quedó en modo solo-lectura (no se pueden registrar ventas)."
    : `Estás en prueba gratuita del plan ${subscription.plan_name}${
        subscription.days_left != null ? ` — quedan ${subscription.days_left} día(s)` : ""
      }.`;

  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        margin: "0 0 16px 0",
        padding: "10px 16px",
        borderRadius: "var(--radius, 12px)",
        fontSize: 13,
        fontWeight: 600,
        color: palette.color,
        background: palette.bg,
        border: `1px solid ${palette.border}`,
      }}
    >
      <span>{message}</span>
      <button
        onClick={() => navigate("/subscription")}
        style={{
          border: "none",
          borderRadius: 8,
          padding: "6px 14px",
          cursor: "pointer",
          fontSize: 12,
          fontWeight: 700,
          color: "#fff",
          background: palette.color,
          whiteSpace: "nowrap",
        }}
      >
        {isReadOnly ? "Regularizar plan" : "Ver planes"}
      </button>
    </div>
  );
};

export default SubscriptionBanner;
