import api, { publicApi } from "../api/api";

export const staffService = {
  /** Obtiene todo el personal de un restaurante */
  getAll: (restaurantId) => api.get(`/staff/list/${restaurantId}`).then(r => r.data),

  /** Crea un nuevo empleado */
  create: (restaurantId, data) => api.post(`/staff/?restaurant_id=${restaurantId}`, data).then(r => r.data),

  /** Actualiza un empleado */
  update: (staffId, data) => api.put(`/staff/${staffId}/`, data).then(r => r.data),

  /** Elimina un empleado */
  delete: (staffId) => api.delete(`/staff/${staffId}/`).then(r => r.data),

  /** Paga nómina (genera gasto) */
  paySalary: (staffId) => api.post(`/staff/${staffId}/pay-salary`).then(r => r.data),

  /** Validación pública de PIN (para portal mesero) - Ahora POST para seguridad */
  validatePin: (restaurantId, pin) => publicApi.post(`/staff/public/validate/${restaurantId}`, { pin }).then(r => r.data)
};
