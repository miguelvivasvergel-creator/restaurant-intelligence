import { Navigate, useLocation } from "react-router-dom";

const PublicRoute = ({ children }) => {
  const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
  const location = useLocation();

  if (token) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default PublicRoute;