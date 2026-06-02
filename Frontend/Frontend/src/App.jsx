import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";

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

import WaiterPortal from "./pages/WaiterPortal";
import DeliveryPortal from "./pages/DeliveryPortal";
import Staff from "./pages/Staff";

import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";

function App() {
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
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/restaurant"
          element={
            <ProtectedRoute>
              <Restaurant />
            </ProtectedRoute>
          }
        />

        <Route
          path="/products"
          element={
            <ProtectedRoute>
              <Products />
            </ProtectedRoute>
          }
        />

        <Route
          path="/ingredients"
          element={
            <ProtectedRoute>
              <Ingredients />
            </ProtectedRoute>
          }
        />

        <Route
          path="/pos"
          element={
            <ProtectedRoute>
              <Sales />
            </ProtectedRoute>
          }
        />

        <Route
          path="/operations-hub"
          element={
            <ProtectedRoute>
              <OperationsHub />
            </ProtectedRoute>
          }
        />

        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <Orders />
            </ProtectedRoute>
          }
        />

        <Route
          path="/finances"
          element={
            <ProtectedRoute>
              <Finances />
            </ProtectedRoute>
          }
        />

        <Route
          path="/analytics"
          element={
            <ProtectedRoute>
              <Analytics />
            </ProtectedRoute>
          }
        />

        <Route
          path="/clientes"
          element={
            <ProtectedRoute>
              <Customers />
            </ProtectedRoute>
          }
        />
 
        <Route
          path="/kitchen"
          element={
            <ProtectedRoute>
              <Kitchen />
            </ProtectedRoute>
          }
        />

        <Route
          path="/expenses"
          element={
            <ProtectedRoute>
              <Expenses />
            </ProtectedRoute>
          }
        />

        <Route
          path="/staff"
          element={
            <ProtectedRoute>
              <Staff />
            </ProtectedRoute>
          }
        />

        <Route
          path="/finances-hub"
          element={
            <ProtectedRoute>
              <FinancesHub />
            </ProtectedRoute>
          }
        />

        <Route
          path="/waiter"
          element={
            <ProtectedRoute>
              <WaiterPOS />
            </ProtectedRoute>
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