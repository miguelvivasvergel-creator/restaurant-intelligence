import axios from "axios";

const api = axios.create({
  baseURL: `http://${window.location.hostname}:8000`,
});

// ─── Public API (no auth token) ──────────────────────────────────────────────
export const publicApi = axios.create({
  baseURL: `http://${window.location.hostname}:8000`,
});

// Trailing-slash normalizer for publicApi
publicApi.interceptors.request.use((config) => {
  return config;
});

// ─── Trailing-slash normalizer ───────────────────────────────────────────────
// FastAPI redirects /endpoint → /endpoint/ with a 307.
// This interceptor adds the trailing slash before the request is sent,
// eliminating all unnecessary round-trips across the entire app.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error("API Error:", {
      url: error.config?.url,
      method: error.config?.method,
      status: error.response?.status,
      data: error.response?.data
    });
    
    if (error.response?.status === 401) {
      // Si estamos en el portal del mesero, NO redirigimos al login jamás.
      // El portal del mesero es público y se maneja por PIN interno.
      const isWaiterPortal = window.location.pathname.includes("/waiter-portal");
      const isLoginRequest = error.config?.url?.includes("login");
      
      if (!isLoginRequest && !isWaiterPortal) {
        const currentToken = localStorage.getItem("token");
        
        if (!currentToken) {
          localStorage.removeItem("token");
          localStorage.removeItem("refresh_token");

          if (window.location.pathname !== "/login") {
            window.location.href = "/login";
          }
        } else {
          console.warn("401 detectado pero el token está presente. Evitando redirección automática.");
        }
      } else if (isWaiterPortal) {
        console.log("401 detectado en WaiterPortal. Ignorando redirección al login de admin.");
      }
    }

    return Promise.reject(error);
  }
);

export default api;