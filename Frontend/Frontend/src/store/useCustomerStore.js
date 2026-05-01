import { create } from "zustand";
import { customersService } from "../services/customersService";

const useCustomerStore = create((set, get) => ({
  // ─── State ───────────────────────────────────────────────
  customers: [],
  selectedCustomer: null,
  isLoading: false,
  error: null,

  // ─── Actions ─────────────────────────────────────────────

  /** Carga todos los clientes desde el backend */
  fetchCustomers: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await customersService.getAll();
      set({ customers: data, isLoading: false });
    } catch (err) {
      const message = err.response?.data?.detail ?? "Error al cargar clientes";
      set({ error: message, isLoading: false });
    }
  },

  /** Selecciona un cliente para ver su detalle */
  selectCustomer: (customer) => set({ selectedCustomer: customer }),

  /** Limpia la selección */
  clearSelection: () => set({ selectedCustomer: null }),

  /** Crea un nuevo cliente y lo agrega al estado local */
  createCustomer: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const newCustomer = await customersService.create(data);
      set((state) => ({
        customers: [...state.customers, newCustomer].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
        isLoading: false,
      }));
      return { success: true, customer: newCustomer };
    } catch (err) {
      const message = err.response?.data?.detail ?? "Error al crear el cliente";
      set({ error: message, isLoading: false });
      return { success: false, message };
    }
  },

  /** Actualiza un cliente existente */
  updateCustomer: async (id, data) => {
    set({ isLoading: true, error: null });
    try {
      const updated = await customersService.update(id, data);
      set((state) => ({
        customers: state.customers.map((c) => (c.id === id ? updated : c)),
        selectedCustomer:
          state.selectedCustomer?.id === id ? updated : state.selectedCustomer,
        isLoading: false,
      }));
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.detail ?? "Error al actualizar";
      set({ error: message, isLoading: false });
      return { success: false, message };
    }
  },

  /** Elimina un cliente */
  deleteCustomer: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await customersService.delete(id);
      set((state) => ({
        customers: state.customers.filter((c) => c.id !== id),
        selectedCustomer:
          state.selectedCustomer?.id === id ? null : state.selectedCustomer,
        isLoading: false,
      }));
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.detail ?? "Error al eliminar";
      set({ error: message, isLoading: false });
      return { success: false, message };
    }
  },
}));

export default useCustomerStore;
