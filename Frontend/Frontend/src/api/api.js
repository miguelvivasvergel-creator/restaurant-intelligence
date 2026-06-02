import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
  withCredentials: true,
});

// ─── Public API (no auth token) ──────────────────────────────────────────────
export const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
  withCredentials: true,
});

publicApi.interceptors.request.use((config) => {
  return config;
});

api.interceptors.request.use((config) => {
  const staffToken = sessionStorage.getItem("staff_token");
  const token = localStorage.getItem("token");
  const activeToken = staffToken || token;
  if (activeToken) {
    config.headers.Authorization = `Bearer ${activeToken}`;
  }
  return config;
});

// ─── Refresh Token Logic ─────────────────────────────────────────────────────
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest) {
      const isWaiterPortal = window.location.pathname.includes("/waiter-portal");
      const isLoginRequest = originalRequest.url?.includes("login");
      const isRefreshRequest = originalRequest.url?.includes("refresh");

      if (!isLoginRequest && !isRefreshRequest && !originalRequest._retry) {
        if (isRefreshing) {
          try {
            const token = await new Promise((resolve, reject) => {
              failedQueue.push({ resolve, reject });
            });
            originalRequest.headers.Authorization = "Bearer " + token;
            return api(originalRequest);
          } catch (err) {
            return Promise.reject(err);
          }
        }

        originalRequest._retry = true;
        isRefreshing = true;

        return new Promise(function (resolve, reject) {
          publicApi.post("/auth/refresh", {})
            .then(({ data }) => {
              const newToken = data.access_token;
              if (sessionStorage.getItem("staff_token")) {
                sessionStorage.setItem("staff_token", newToken);
              } else {
                localStorage.setItem("token", newToken);
              }
              api.defaults.headers.common["Authorization"] = "Bearer " + newToken;
              originalRequest.headers.Authorization = "Bearer " + newToken;
              processQueue(null, newToken);
              resolve(api(originalRequest));
            })
            .catch((err) => {
              processQueue(err, null);
              localStorage.removeItem("token");
              sessionStorage.removeItem("staff_token");
              localStorage.removeItem("current_staff"); // Prevenir bucle infinito en portales
              // Redireccionar según de donde venga
              const isDeliveryPortal = window.location.pathname.includes("/delivery-portal");
              if (isWaiterPortal || isDeliveryPortal) {
                console.log("401 en Portal Público tras intentar refresh. No redirigimos al admin.");
                window.location.href = window.location.pathname; // Limpiar la ruta en lugar de reload() que puede atraparse en bucles
              } else if (window.location.pathname !== "/login") {
                window.location.href = "/login";
              }
              reject(err);
            })
            .finally(() => {
              isRefreshing = false;
            });
        });
      }
    }

    return Promise.reject(error);
  }
);

export default api;