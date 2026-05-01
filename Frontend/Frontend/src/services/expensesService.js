import api from "../api/api";

export const expensesService = {
  /** Lista gastos con filtros opcionales */
  getAll: (restaurantId, params = {}) => {
    const qs = new URLSearchParams({ restaurant_id: restaurantId, ...params });
    return api.get(`/expenses/?${qs.toString()}`).then((r) => r.data);
  },

  /** Crea un nuevo gasto */
  create: (data) => api.post("/expenses/", data).then((r) => r.data),

  /** Elimina un gasto */
  delete: (id) => api.delete(`/expenses/${id}`).then((r) => r.data),
};
