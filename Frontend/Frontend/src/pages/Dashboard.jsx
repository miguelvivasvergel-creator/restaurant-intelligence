import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { salesService } from "../services/salesService";
import { productsService } from "../services/productsService";
import { toast } from "../store/useToastStore";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const CHART_COLORS = ["#22C55E", "#16A34A", "#3B82F6", "#D4AF37", "#F59E0B"];

const formatCurrency = (value) => {
  return `$${Number(value || 0).toFixed(2)}`;
};

const Dashboard = () => {
  const navigate = useNavigate();

  const [restaurantName, setRestaurantName] = useState("Cargando...");
  const [summary, setSummary] = useState({
    total_sales: 0,
    total_revenue: 0,
    average_ticket: 0,
    total_collected: 0,
    pending_balance: 0,
  });
  const [topProducts, setTopProducts] = useState([]);
  const [dailySales, setDailySales] = useState([]);
  const [salesByPaymentMethod, setSalesByPaymentMethod] = useState([]);
  const [ordersByStatus, setOrdersByStatus] = useState([]);
  const [lowStock, setLowStock] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantName(restaurant.name);

      const [dashboardData, lowStockProducts] = await Promise.all([
        salesService.getDashboard(restaurant.id),
        productsService.getLowStock(),
      ]);

      setSummary(
        dashboardData.summary || {
          total_sales: 0,
          total_revenue: 0,
          average_ticket: 0,
          total_collected: 0,
          pending_balance: 0,
        }
      );

      setTopProducts(dashboardData.top_products || []);
      setDailySales(dashboardData.daily_sales || []);
      setSalesByPaymentMethod(dashboardData.sales_by_payment_method || []);
      setOrdersByStatus(dashboardData.orders_by_status || []);
      setLowStock(lowStockProducts || []);
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      } else {
        toast.error("No se pudo cargar el dashboard");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const topProductsDistribution = useMemo(() => {
    return topProducts.map((product) => ({
      name: product.product_name,
      value: Number(product.total_quantity_sold || 0),
    }));
  }, [topProducts]);

  const paymentMethodChartData = useMemo(() => {
    return salesByPaymentMethod.map((item) => ({
      name: item.payment_method,
      value: Number(item.total_amount || 0),
    }));
  }, [salesByPaymentMethod]);

  const statusChartData = useMemo(() => {
    return ordersByStatus.map((item) => ({
      name: item.status,
      value: Number(item.total_orders || 0),
    }));
  }, [ordersByStatus]);

  return (
    <Layout>
      <div>
        <PageHeader
          title="Resumen general"
          description="Visualiza el rendimiento operativo y financiero de tu restaurante desde un solo panel."
          actions={
            <>
              <button style={styles.primaryButton} onClick={() => navigate("/pos")}>
                Ir al POS
              </button>
              <button style={styles.secondaryButton} onClick={() => navigate("/orders")}>
                Ver órdenes
              </button>
            </>
          }
        />

        {error && <div style={styles.errorBox}>{error}</div>}

        <div style={styles.metricsGrid}>
          <MetricCard
            label="Restaurante"
            value={restaurantName}
            helper="Negocio asociado a tu cuenta"
          />
          <MetricCard
            label="Órdenes activas"
            value={summary.total_sales || 0}
            tone="primary"
            helper="Órdenes no canceladas en el período"
          />
          <MetricCard
            label="Facturación"
            value={formatCurrency(summary.total_revenue)}
            tone="primary"
            helper="Valor total de órdenes registradas"
          />
          <MetricCard
            label="Ticket promedio"
            value={formatCurrency(summary.average_ticket)}
            helper="Promedio por orden"
          />
          <MetricCard
            label="Cobrado"
            value={formatCurrency(summary.total_collected)}
            tone="success"
            helper="Pagos efectivamente registrados"
          />
          <MetricCard
            label="Egresos Totales"
            value={formatCurrency(summary.total_expenses)}
            tone="danger"
            helper="Gastos operativos registrados"
          />
          <MetricCard
            label="Utilidad Neta"
            value={formatCurrency(summary.net_profit)}
            tone="info"
            helper="Facturación menos Egresos"
          />
          <MetricCard
            label="Pendiente por cobrar"
            value={formatCurrency(summary.pending_balance)}
            tone={Number(summary.pending_balance || 0) > 0 ? "warning" : "default"}
            helper="Saldo aún no cubierto por pagos"
          />
        </div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Ingresos por día</h3>

            {loading ? (
              <p>Cargando gráfica...</p>
            ) : dailySales.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>
                  Aún no hay suficientes órdenes para generar la gráfica.
                </p>
              </div>
            ) : (
              <div style={styles.chartContainer}>
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart data={dailySales}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#22C55E" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                    <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
                    <Area
                      type="monotone"
                      dataKey="total_revenue"
                      stroke="#22C55E"
                      strokeWidth={3}
                      fill="url(#colorRevenue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Alertas de bajo stock</h3>

            {loading ? (
              <p>Cargando alertas...</p>
            ) : lowStock.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>No hay productos con bajo stock.</p>
              </div>
            ) : (
              <div style={styles.alertList}>
                {lowStock.map((product) => (
                  <div key={product.id} style={styles.alertItem}>
                    <div>
                      <h4 style={styles.alertName}>{product.name}</h4>
                      <p style={styles.alertMeta}>
                        Stock actual: {product.stock} · Mínimo: {product.min_stock}
                      </p>
                    </div>
                    <span style={styles.alertBadge}>Atención</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Top productos</h3>

            {loading ? (
              <p>Cargando top productos...</p>
            ) : topProducts.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>
                  Todavía no hay órdenes registradas para generar estadísticas.
                </p>
              </div>
            ) : (
              <>
                <div style={styles.topList}>
                  {topProducts.map((product) => (
                    <div key={product.product_id} style={styles.topItem}>
                      <div>
                        <h4 style={styles.topName}>{product.product_name}</h4>
                        <p style={styles.topMeta}>
                          Unidades vendidas: {product.total_quantity_sold}
                        </p>
                      </div>
                      <span style={styles.topRevenue}>
                        {formatCurrency(product.total_revenue)}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: "18px" }}>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={topProducts}>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis
                        dataKey="product_name"
                        tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                      />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
                      <Bar dataKey="total_quantity_sold" radius={[8, 8, 0, 0]}>
                        {topProducts.map((_, index) => (
                          <Cell
                            key={index}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>

          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Distribución de productos vendidos</h3>

            {loading ? (
              <p>Cargando distribución...</p>
            ) : topProductsDistribution.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>
                  No hay datos suficientes para mostrar la distribución.
                </p>
              </div>
            ) : (
              <div style={styles.chartContainer}>
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie
                      data={topProductsDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={110}
                      innerRadius={55}
                      paddingAngle={3}
                    >
                      {topProductsDistribution.map((_, index) => (
                        <Cell
                          key={index}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Cobros por método de pago</h3>

            {loading ? (
              <p>Cargando métodos de pago...</p>
            ) : paymentMethodChartData.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>
                  Aún no hay pagos registrados para mostrar esta gráfica.
                </p>
              </div>
            ) : (
              <div style={styles.chartContainer}>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={paymentMethodChartData}>
                    <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {paymentMethodChartData.map((_, index) => (
                        <Cell
                          key={index}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>Órdenes por estado</h3>

            {loading ? (
              <p>Cargando estados...</p>
            ) : statusChartData.length === 0 ? (
              <div style={styles.emptyState}>
                <p style={{ margin: 0 }}>
                  No hay datos suficientes para mostrar el estado de las órdenes.
                </p>
              </div>
            ) : (
              <>
                <div style={styles.statusGrid}>
                  {statusChartData.map((item) => (
                    <div key={item.name} style={styles.statusCard}>
                      <span style={styles.statusLabel}>{item.name}</span>
                      <strong style={styles.statusValue}>{item.value}</strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: "18px" }}>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={statusChartData}>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                        {statusChartData.map((_, index) => (
                          <Cell
                            key={index}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        </div>

        <div style={styles.actionsPanel}>
          <button style={styles.primaryButton} onClick={() => navigate("/pos")}>
            Registrar orden
          </button>

          <button style={styles.secondaryButton} onClick={() => navigate("/products")}>
            Gestionar productos
          </button>

          <button style={styles.secondaryButton} onClick={() => navigate("/restaurant")}>
            Ver restaurante
          </button>

          <button style={styles.secondaryButton} onClick={() => navigate("/analytics")}>
            Ver analítica
          </button>
        </div>
      </div>
    </Layout>
  );
};

const styles = {
  headerBlock: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  headerActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  pageTitle: {
    marginTop: 0,
    marginBottom: "8px",
    fontSize: "28px",
    color: "#111827",
  },
  pageText: {
    marginTop: 0,
    marginBottom: 0,
    color: "#6b7280",
    maxWidth: "720px",
    lineHeight: 1.6,
  },
  errorBox: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "20px",
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "18px",
    marginBottom: "24px",
  },
  twoColumns: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "20px",
    marginBottom: "24px",
  },
  panel: {
    background: "var(--surface)",
    borderRadius: "20px",
    padding: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  panelTitle: {
    marginTop: 0,
    marginBottom: "16px",
    fontSize: "20px",
    color: "var(--text)",
  },
  chartContainer: {
    width: "100%",
    minHeight: "320px",
  },
  emptyState: {
    padding: "24px",
    borderRadius: "16px",
    background: "var(--bg-soft)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
  },
  alertList: {
    display: "grid",
    gap: "12px",
  },
  alertItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
  },
  alertName: {
    margin: 0,
    color: "var(--text)",
    fontSize: "16px",
  },
  alertMeta: {
    margin: "6px 0 0 0",
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  alertBadge: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    padding: "8px 12px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
    whiteSpace: "nowrap",
  },
  topList: {
    display: "grid",
    gap: "12px",
  },
  topItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
  },
  topName: {
    margin: 0,
    color: "var(--text)",
    fontSize: "16px",
  },
  topMeta: {
    margin: "6px 0 0 0",
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  topRevenue: {
    color: "var(--primary)",
    fontWeight: "700",
    whiteSpace: "nowrap",
  },
  statusGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "12px",
  },
  statusCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
    display: "grid",
    gap: "8px",
  },
  statusLabel: {
    color: "var(--text-muted)",
    textTransform: "capitalize",
  },
  statusValue: {
    color: "var(--text)",
    fontSize: "22px",
  },
  actionsPanel: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
    marginTop: "8px",
  },
  primaryButton: {
    background: "var(--primary)",
    color: "var(--bg)",
    border: "none",
    borderRadius: "12px",
    padding: "12px 18px",
    fontWeight: "700",
    cursor: "pointer",
  },
  secondaryButton: {
    background: "transparent",
    color: "var(--text)",
    border: "1px solid var(--border-strong)",
    borderRadius: "12px",
    padding: "12px 18px",
    fontWeight: "600",
    cursor: "pointer",
  },
};

export default Dashboard;