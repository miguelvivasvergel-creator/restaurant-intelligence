import { create } from "zustand";

let _nextId = 1;

const useToastStore = create((set) => ({
  toasts: [],

  /** Agrega un toast. type: "success" | "error" | "info" | "warning" */
  addToast: (message, type = "info", duration = 3500) => {
    const id = _nextId++;
    set((state) => ({
      toasts: [...state.toasts, { id, message, type }],
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, duration);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

// ─── Helpers de acceso rápido (usables fuera de componentes React) ────────────
export const toast = {
  success: (msg) => useToastStore.getState().addToast(msg, "success"),
  error: (msg) => useToastStore.getState().addToast(msg, "error", 5000),
  info: (msg) => useToastStore.getState().addToast(msg, "info"),
  warning: (msg) => useToastStore.getState().addToast(msg, "warning", 4500),
};

export default useToastStore;
