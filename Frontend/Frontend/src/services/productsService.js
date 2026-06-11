import api from "../api/api";
import { publicApi } from "../api/api";

export const productsService = {
  /** Lista todos los productos del restaurante */
  getAll: () => api.get("/products/?limit=1000").then((r) => r.data.items ?? r.data),

  /** Productos con bajo stock */
  getLowStock: () =>
    api.get("/products/low-stock/").then((r) => r.data.products ?? []),

  /** Crea un nuevo producto */
  create: (data) => api.post("/products/", data).then((r) => r.data),

  /** Actualiza un producto */
  update: (id, data) =>
    api.put(`/products/${id}/`, data).then((r) => r.data),

  /** Elimina un producto */
  delete: (id) => api.delete(`/products/${id}/`),

  /** Lista productos públicos por restaurante (sin auth) */
  getAllPublic: (restaurantId) =>
    publicApi.get(`/products/public/${restaurantId}`).then((r) => r.data),

  /**
   * Sabores de una pizza resueltos a sus productos reales: id, foto, descripción,
   * stock y disponibilidad. Lo consume el constructor de pizzas (menú público /
   * WaiterPortal) para mostrar todos los sabores con foto y agotar los sin stock.
   */
  getPizzaOptionsPublic: (restaurantId, productId) =>
    publicApi
      .get(`/products/public/${restaurantId}/pizza-options/${productId}`)
      .then((r) => r.data),
};

