import api from "../api/api";
import { publicApi } from "../api/api";

export const restaurantService = {
  /** Obtiene todos los restaurantes del usuario */
  getAll: () => api.get("/restaurants/").then((r) => r.data),

  /** Obtiene el primer restaurante activo (el más usado en la app) */
  getFirst: () =>
    api.get("/restaurants/").then((r) => {
      if (!r.data || r.data.length === 0) throw new Error("NO_RESTAURANT");
      return r.data[0];
    }),

  /** Crea un nuevo restaurante */
  create: (data) => api.post("/restaurants/", data).then((r) => r.data),

  /** Actualiza datos de un restaurante */
  update: (id, data) =>
    api.put(`/restaurants/${id}/`, data).then((r) => r.data),

  /** Info pública del restaurante (sin auth) */
  getByIdPublic: (id) =>
    publicApi.get(`/restaurants/public/${id}/`).then((r) => r.data),
};

