import api from "../api/api";

export const auditService = {
  /** Eventos de auditoría del restaurante (solo admin/gerente). */
  getEvents: (restaurantId, { action, startDate, endDate, limit } = {}) => {
    const params = {};
    if (action) params.action = action;
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    if (limit) params.limit = limit;
    return api.get(`/audit/${restaurantId}`, { params }).then((r) => r.data);
  },
};
