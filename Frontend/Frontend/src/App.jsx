import { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";

import { applyTheme, cacheTheme } from "./theme/applyTheme";
import { restaurantService } from "./services/restaurantService";

import Welcome from "./pages/Welcome";
import StaffPortalLogin from "./pages/StaffPortalLogin";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Ingredients from "./pages/Ingredients";
import Restaurant from "./pages/Restaurant";
import Sales from "./pages/Sales";
import Orders from "./pages/Orders";
import Finances from "./pages/Finances";
import Analytics from "./pages/Analytics";
import Customers from "./pages/Customers";
import Kitchen from "./pages/Kitchen";
import Expenses from "./pages/Expenses";
import WaiterPOS from "./pages/WaiterPOS";
import PublicMenu from "./pages/PublicMenu";
import FinancesHub from "./pages/FinancesHub";
import OperationsHub from "./pages/OperationsHub";
import Subscription from "./pages/Subscription";
import AuditLog from "./pages/AuditLog";
import MensajeriasExternas from "./pages/MensajeriasExternas";

import WaiterPortal from "./pages/WaiterPortal";
import DeliveryPortal from "./pages/DeliveryPortal";
import Staff from "./pages/Staff";

import RoleProtectedRoute from "./components/RoleProtectedRoute";
import PublicRoute from "./components/PublicRoute";

// Matriz de acceso por rol (espeja el backend). "admin" siempre pasa, por eso
// no se lista. Los roles de piso (mesero, domicilio, cocina) usan sus portales.
const OFFICE = ["manager", "cashier"]; // panel de gestión: gerente + cajero

function App() {
  // Carga el tema personalizado del restaurante (si hay sesión) y lo aplica en vivo.
  // Las páginas públicas (menú QR) aplican su propio tema por su cuenta.
  useEffect(() => {
    const token =
      sessionStorage.getItem("staff_token") || localStorage.getItem("token");
    if (!token) return;
    restaurantService
      .getFirst()
      .then((rest) => {
        if (rest?.theme_config) {
          applyTheme(rest.theme_config);
          cacheTheme(rest.theme_config);
        }
      })
      .catch(() => {
        /* sin restaurante o sin permiso: se mantienen los valores por defecto */
      });
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<Welcome />} />

        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Dashboard />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/restaurant"
          element={
            <RoleProtectedRoute allow={[]}>
              <Restaurant />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/products"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Products />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/ingredients"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Ingredients />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/pos"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Sales />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/operations-hub"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <OperationsHub />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/orders"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Orders />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/finances"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Finances />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/analytics"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Analytics />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/clientes"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <Customers />
            </RoleProtectedRoute>
          }
        />
 
        <Route
          path="/kitchen"
          element={
            <RoleProtectedRoute allow={["kitchen"]}>
              <Kitchen />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/expenses"
          element={
            <RoleProtectedRoute allow={["manager"]}>
              <Expenses />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/staff"
          element={
            <RoleProtectedRoute allow={[]}>
              <Staff />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/finances-hub"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <FinancesHub />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/subscription"
          element={
            <RoleProtectedRoute allow={[]}>
              <Subscription />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/audit"
          element={
            <RoleProtectedRoute allow={["manager"]}>
              <AuditLog />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/mensajerias"
          element={
            <RoleProtectedRoute allow={["manager"]}>
              <MensajeriasExternas />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/waiter"
          element={
            <RoleProtectedRoute allow={OFFICE}>
              <WaiterPOS />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="/menu/:restaurantId"
          element={<PublicMenu />}
        />
        
        <Route
          path="/waiter-portal/:restaurantId"
          element={<WaiterPortal />}
        />

        <Route
          path="/portal/:restaurantId"
          element={<StaffPortalLogin />}
        />

        <Route
          path="/delivery-portal/:restaurantId"
          element={<DeliveryPortal />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;