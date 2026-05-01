import { AnimatePresence, motion } from "framer-motion";
import useToastStore from "../../store/useToastStore";

const ICONS = {
  success: "✅",
  error: "❌",
  warning: "⚠️",
  info: "ℹ️",
};

const COLORS = {
  success: { bg: "rgba(34,197,94,0.12)", border: "#22c55e", text: "#16a34a" },
  error: { bg: "rgba(239,68,68,0.12)", border: "#ef4444", text: "#dc2626" },
  warning: { bg: "rgba(245,158,11,0.12)", border: "#f59e0b", text: "#d97706" },
  info: { bg: "rgba(59,130,246,0.12)", border: "#3b82f6", text: "#2563eb" },
};

const ToastContainer = () => {
  const { toasts, removeToast } = useToastStore();

  return (
    <div style={styles.container}>
      <AnimatePresence>
        {toasts.map((t) => {
          const color = COLORS[t.type] ?? COLORS.info;
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 30, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.92 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              style={{
                ...styles.toast,
                background: color.bg,
                border: `1px solid ${color.border}`,
                color: "var(--text)",
              }}
            >
              <span style={styles.icon}>{ICONS[t.type]}</span>
              <span style={styles.message}>{t.message}</span>
              <button
                style={{ ...styles.closeBtn, color: color.text }}
                onClick={() => removeToast(t.id)}
              >
                ✕
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

const styles = {
  container: {
    position: "fixed",
    bottom: 24,
    right: 24,
    zIndex: 99999,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    alignItems: "flex-end",
    pointerEvents: "none",
  },
  toast: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "12px 16px",
    borderRadius: 14,
    backdropFilter: "blur(10px)",
    boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
    minWidth: 260,
    maxWidth: 420,
    pointerEvents: "all",
    fontSize: 14,
    fontWeight: 500,
  },
  icon: { fontSize: 16, flexShrink: 0 },
  message: { flex: 1, lineHeight: 1.4 },
  closeBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: 14,
    opacity: 0.7,
    flexShrink: 0,
    padding: "2px 4px",
  },
};

export default ToastContainer;
