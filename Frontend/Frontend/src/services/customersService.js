import api from "../api/api";

const BASE = "/customers/";

export const customersService = {
  /** Lista todos los clientes del restaurante activo */
  getAll: () => api.get(BASE).then((r) => r.data),

  /** Obtiene un cliente por ID */
  getById: (id) => api.get(`${BASE}/${id}`).then((r) => r.data),

  /** Crea un nuevo cliente */
  create: (data) => api.post(BASE, data).then((r) => r.data),

  /** Actualiza datos de un cliente */
  update: (id, data) => api.put(`${BASE}/${id}`, data).then((r) => r.data),

  /** Elimina un cliente */
  delete: (id) => api.delete(`${BASE}/${id}`),
};
