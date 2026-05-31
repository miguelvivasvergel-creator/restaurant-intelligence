import api from "../api/api";

export const ingredientsService = {
  /** Lista el inventario de ingredientes con semáforo de estado */
  getAll: (restaurantId) =>
    api.get(`/ingredients`, { params: { restaurant_id: restaurantId } }).then((r) => r.data),

  /** Obtiene un ingrediente por ID */
  getById: (id) => api.get(`/ingredients/${id}`).then((r) => r.data),

  /** Crea un nuevo ingrediente */
  create: (data) => api.post("/ingredients", data).then((r) => r.data),

  /** Actualiza un ingrediente */
  update: (id, data) => api.put(`/ingredients/${id}`, data).then((r) => r.data),

  /** Elimina un ingrediente logicamente */
  delete: (id) => api.delete(`/ingredients/${id}`),

  /** Recarga el stock de un ingrediente (Restock) */
  restock: (id, data) => api.post(`/ingredients/${id}/restock`, data).then((r) => r.data),

  /** Historial de movimientos de un ingrediente */
  getMovements: (id, limit = 50) =>
    api.get(`/ingredients/${id}/movements`, { params: { limit } }).then((r) => r.data),

  /** Lista alertas de stock activas (no resueltas) */
  getActiveAlerts: (restaurantId) =>
    api.get(`/ingredients/alerts/active`, { params: { restaurant_id: restaurantId } }).then((r) => r.data),

  /** Marca una alerta como resuelta manualmente */
  resolveAlert: (alertId) => api.put(`/ingredients/alerts/${alertId}/resolve`).then((r) => r.data),

  /** Obtiene la receta de un plato */
  getRecipe: (productId) => api.get(`/ingredients/recipe/${productId}`).then((r) => r.data),

  /** Añade un ingrediente a la receta de un plato */
  addRecipeItem: (productId, data) =>
    api.post(`/ingredients/recipe/${productId}`, data).then((r) => r.data),

  /** Elimina un ingrediente de la receta de un plato */
  removeRecipeItem: (productId, ingredientId) =>
    api.delete(`/ingredients/recipe/${productId}/${ingredientId}`),
};
