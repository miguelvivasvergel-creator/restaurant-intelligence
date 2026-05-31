import { AnimatePresence, motion } from "framer-motion";
import useToastStore from "../../store/useToastStore";

const ICONS = {
  success: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
      <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  ),
  error: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="15" y1="9" x2="9" y2="15"/>
      <line x1="9" y1="9" x2="15" y2="15"/>
    </svg>
  ),
  warning: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
      <line x1="12" y1="9" x2="12" y2="13"/>
      <line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  ),
  info: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" y1="16" x2="12" y2="12"/>
      <line x1="12" y1="8" x2="12.01" y2="8"/>
    </svg>
  ),
};

const COLORS = {
  success: { bg: "rgba(34,197,94,0.08)", border: "rgba(34,197,94,0.25)", text: "var(--primary)", glow: "rgba(34,197,94,0.15)" },
  error: { bg: "rgba(239,68,68,0.08)", border: "rgba(239,68,68,0.25)", text: "#f87171", glow: "rgba(239,68,68,0.15)" },
  warning: { bg: "rgba(245,158,11,0.08)", border: "rgba(245,158,11,0.25)", text: "#fbbf24", glow: "rgba(245,158,11,0.15)" },
  info: { bg: "rgba(59,130,246,0.08)", border: "rgba(59,130,246,0.25)", text: "#60a5fa", glow: "rgba(59,130,246,0.15)" },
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
              initial={{ opacity: 0, y: 20, scale: 0.95, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, scale: 0.95, filter: "blur(4px)" }}
              transition={{ type: "spring", stiffness: 450, damping: 30 }}
              style={{
                ...styles.toast,
                background: color.bg,
                border: `1px solid ${color.border}`,
                boxShadow: `0 12px 32px rgba(0,0,0,0.35), 0 0 24px ${color.glow}`,
              }}
            >
              <span style={{ ...styles.icon, color: color.text }}>{ICONS[t.type]}</span>
              <span style={styles.message}>{t.message}</span>
              <button
                style={{ ...styles.closeBtn, color: color.text }}
                onClick={() => removeToast(t.id)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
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
    bottom: 28,
    right: 28,
    zIndex: 99999,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    alignItems: "flex-end",
    pointerEvents: "none",
  },
  toast: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "14px 18px",
    borderRadius: 16,
    backdropFilter: "blur(20px)",
    minWidth: 280,
    maxWidth: 440,
    pointerEvents: "all",
    fontSize: 13.5,
    fontWeight: 600,
    color: "var(--text)",
  },
  icon: { display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  message: { flex: 1, lineHeight: 1.45 },
  closeBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    opacity: 0.6,
    flexShrink: 0,
    padding: 4,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "opacity 0.2s ease, transform 0.2s ease",
  },
};

export default ToastContainer;

