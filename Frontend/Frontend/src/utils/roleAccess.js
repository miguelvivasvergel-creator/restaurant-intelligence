/**
 * roleAccess.js
 * Fuente única de verdad del control de acceso por rol en el frontend.
 *
 * Espeja la jerarquía del backend (core/tenant_policy.py). El backend es la
 * barrera real; esto evita que una sesión navegue a pantallas que no le tocan
 * y la manda a su pantalla principal.
 */

// Normaliza el rol (español/inglés, mayúsculas, espacios) a una clave interna.
const ROLE_MAP = {
  cajero: "cashier",
  mesero: "waiter",
  cocina: "kitchen",
  cocinero: "kitchen",
  domicilio: "delivery",
  domiciliario: "delivery",
  gerente: "manager",
  administrador: "admin",
  propietario: "admin",
  owner: "admin",
  admin: "admin",
  manager: "manager",
  cashier: "cashier",
  waiter: "waiter",
  kitchen: "kitchen",
  delivery: "delivery",
};

export function normalizeRole(rawRole) {
  if (!rawRole) return "";
  return ROLE_MAP[String(rawRole).toLowerCase().trim()] || String(rawRole).toLowerCase().trim();
}

/**
 * Pantalla principal de cada rol: a dónde se le envía si intenta una vista que
 * no le corresponde. Los roles de piso (mesero, domicilio, cocina) viven en sus
 * propios portales; los de oficina (admin, gerente, cajero) usan el panel.
 */
export function roleHome(role, restaurantId) {
  const r = normalizeRole(role);
  if (r === "kitchen") return "/kitchen";
  if (r === "waiter") return restaurantId ? `/waiter-portal/${restaurantId}` : "/login";
  if (r === "delivery") return restaurantId ? `/delivery-portal/${restaurantId}` : "/login";
  if (["admin", "manager", "cashier"].includes(r)) return "/dashboard";
  return "/login";
}

/**
 * ¿Puede `role` acceder a una ruta cuya lista de roles permitidos es `allow`?
 * El admin siempre puede. `allow` NO incluye "admin" (es implícito).
 */
export function canAccess(role, allow) {
  const r = normalizeRole(role);
  if (r === "admin") return true;
  if (!allow || allow.length === 0) return false; // solo admin
  return allow.includes(r);
}
