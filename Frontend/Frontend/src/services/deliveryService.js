import api from "../api/api";

export const deliveryService = {
  /** Lista todas las empresas de mensajería del restaurante */
  getAll: () => api.get("/delivery-services").then((r) => r.data),

  /** Registra una nueva empresa de mensajería */
  create: (data) => api.post("/delivery-services", data).then((r) => r.data),

  /** Actualiza una empresa de mensajería */
  update: (id, data) =>
    api.put(`/delivery-services/${id}`, data).then((r) => r.data),

  /** Elimina una empresa de mensajería */
  delete: (id) => api.delete(`/delivery-services/${id}`),
};
