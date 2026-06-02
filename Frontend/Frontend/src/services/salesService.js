import api from "../api/api";
import { publicApi } from "../api/api";

export const salesService = {
  // ── Caja ──────────────────────────────────────────────────────────────────

  /** Obtiene la sesión de caja activa del restaurante */
  getCurrentCashSession: (restaurantId) =>
    api
      .get(`/sales/cash/current?restaurant_id=${restaurantId}`)
      .then((r) => r.data)
      .catch(() => null),

  /** Abre una nueva sesión de caja */
  openCashSession: (restaurantId, openingAmount, notes = null) =>
    api
      .post("/sales/cash/open", {
        restaurant_id: restaurantId,
        opening_amount: openingAmount,
        notes,
      })
      .then((r) => r.data),

  /** Cierra la sesión de caja actual */
  closeCashSession: (sessionId, closingAmount, notes = null) =>
    api
      .post(`/sales/cash/${sessionId}/close`, {
        closing_amount: closingAmount,
        notes,
      })
      .then((r) => r.data),

  // ── Ventas / Órdenes ───────────────────────────────────────────────────────

  /** Lista ventas con filtros opcionales */
  getAll: (restaurantId, params = {}) => {
    const qs = new URLSearchParams({ restaurant_id: restaurantId, ...params });
    return api.get(`/sales?${qs.toString()}`).then((r) => r.data);
  },

  /** Crea una nueva orden desde el POS */
  create: (data) => api.post("/sales", data).then((r) => r.data),

  /** Crea una orden desde el menú digital público (sin auth) */
  createPublic: (data) => publicApi.post("/sales/public", data).then((r) => r.data),

  /** Obtiene el estado público de una orden por su número de factura */
  getPublicStatus: (invoiceNumber) =>
    publicApi.get(`/sales/public/status/${invoiceNumber}`).then((r) => r.data),

  /** Actualiza el estado de una orden */
  updateStatus: (orderId, status) =>
    api
      .put(`/sales/${orderId}/status?status=${status}`)
      .then((r) => r.data),

  /** Agrega uno o varios pagos a una orden existente */
  addPayment: (orderId, payments) => {
    const payload = Array.isArray(payments) ? payments : [payments];
    return api
      .post(`/sales/${orderId}/add-payment`, {
        payments: payload.map((p) => ({
          payment_method: p.payment_method || p.method,
          amount: Number(p.amount),
        })),
      })
      .then((r) => r.data);
  },

  /** Agrega un producto a una orden existente */
  addProduct: (orderId, productId, quantity) =>
    api
      .post(
        `/sales/${orderId}/add-product?product_id=${productId}&quantity=${quantity}`
      )
      .then((r) => r.data),

  /** Despacha un pedido a un domiciliario interno o una empresa externa */
  dispatchOrder: (orderId, { staffId = null, deliveryServiceId = null }) => {
    const params = new URLSearchParams();
    if (staffId) params.append("staff_id", staffId);
    if (deliveryServiceId) params.append("delivery_service_id", deliveryServiceId);
    return api
      .post(`/sales/${orderId}/dispatch?${params.toString()}`)
      .then((r) => r.data);
  },

  /** Reactiva el bot de WhatsApp para un número eliminando su sesión bloqueada */
  resetBotSession: (phone) =>
    api.post(`/whatsapp/session/${phone}/reset`).then((r) => r.data),

  /** Obtiene la lista de teléfonos con el bot pausado */
  getPausedSessions: () =>
    api.get("/whatsapp/sessions/paused").then((r) => r.data),

  // ── Dashboard / Reportes ────────────────────────────────────────────────────

  /** Obtiene el resumen del dashboard */
  getDashboard: (restaurantId, startDate = null, endDate = null) => {
    const params = new URLSearchParams({ restaurant_id: restaurantId });
    if (startDate) params.append("start_date", startDate);
    if (endDate) params.append("end_date", endDate);
    
    return api
      .get(`/sales/dashboard?${params.toString()}`)
      .then((r) => r.data);
  },
};

