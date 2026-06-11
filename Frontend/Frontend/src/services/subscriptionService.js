import api from "../api/api";
import { publicApi } from "../api/api";

export const subscriptionService = {
  /** Catálogo público de planes (página de precios) */
  getPlans: () => publicApi.get("/subscription/plans").then((r) => r.data),

  /** Estado de la suscripción del restaurante (plan, vigencia, features) */
  getSubscription: (restaurantId) =>
    api.get(`/subscription/${restaurantId}`).then((r) => r.data),

  /** Cambia el plan (solo dueño/admin). Manual hasta integrar pasarela. */
  changePlan: (restaurantId, plan) =>
    api.post(`/subscription/${restaurantId}/change-plan`, { plan }).then((r) => r.data),
};
