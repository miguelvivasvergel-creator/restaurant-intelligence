import { Navigate, useLocation } from "react-router-dom";
import { decodeToken } from "../utils/authUtils";
import { normalizeRole, roleHome, canAccess } from "../utils/roleAccess";

/**
 * RoleProtectedRoute
 * Protege una ruta por sesión Y por rol. Si no hay sesión, va al login.
 * Si la sesión no tiene el rol requerido, se le redirige a su pantalla principal
 * (no se le deja ver una vista que no le corresponde).
 *
 * Props:
 *   allow    – lista de roles permitidos (sin "admin"; el admin siempre pasa)
 *   children – la vista a renderizar
 */
const RoleProtectedRoute = ({ allow, children }) => {
  const token =
    sessionStorage.getItem("staff_token") || localStorage.getItem("token");
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const decoded = decodeToken(token);
  const role = normalizeRole(decoded?.role);
  const restaurantId =
    decoded?.restaurant_id || decoded?.restaurantId || decoded?.res_id;

  if (!canAccess(role, allow)) {
    return <Navigate to={roleHome(role, restaurantId)} replace />;
  }

  return children;
};

export default RoleProtectedRoute;
