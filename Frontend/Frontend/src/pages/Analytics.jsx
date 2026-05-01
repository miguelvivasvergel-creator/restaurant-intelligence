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
import { useWebSocket } from "../hooks/useWebSocket";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  AreaChart,
  Area,
} from "recharts";

const COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444", "#14B8A6"];

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

const Analytics = ({ isComponent = false }) => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [dashboardData, setDashboardData] = useState({
    summary: {
      total_sales: 0,
      total_revenue: 0,
      average_ticket: 0,
      total_collected: 0,
      pending_balance: 0,
    },
    top_products: [],
    daily_sales: [],
    sales_by_payment_method: [],
    orders_by_status: [],
  });
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);

      const [dashboardData, productsData] = await Promise.all([
        salesService.getDashboard(restaurant.id),
        productsService.getAll(),
      ]);

      setDashboardData(
        dashboardData || {
          summary: {
            total_sales: 0,
            total_revenue: 0,
            average_ticket: 0,
            total_collected: 0,
            pending_balance: 0,
          },
          top_products: [],
          daily_sales: [],
          sales_by_payment_method: [],
          orders_by_status: [],
        }
      );

      setProducts(productsData || []);
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      } else {
        toast.error("No se pudo cargar la analítica");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Sincronización en tiempo real
  useWebSocket(restaurantId, (message) => {
    if (message.type === "SALE_CREATED" || message.type === "SALE_UPDATED") {
      loadAll();
    }
  });

  const lowStockCount = useMemo(() => {
    return products.filter(
      (product) => Number(product.stock) <= Number(product.min_stock)
    ).length;
  }, [products]);

  const salesByPaymentChart = useMemo(() => {
    return (dashboardData.sales_by_payment_method || []).map((item) => ({
      name: item.payment_method,
      value: Number(item.total_amount || 0),
    }));
  }, [dashboardData]);

  const ordersByStatusChart = useMemo(() => {
    return (dashboardData.orders_by_status || []).map((item) => ({
      name: item.status,
      value: Number(item.total_orders || 0),
    }));
  }, [dashboardData]);

  const topProductsChart = useMemo(() => {
    return (dashboardData.top_products || []).map((item) => ({
      name: item.product_name,
      value: Number(item.total_quantity_sold || 0),
      revenue: Number(item.total_revenue || 0),
    }));
  }, [dashboardData]);

  const dailySalesChart = useMemo(() => {
    return (dashboardData.daily_sales || []).map((item) => ({
      date: item.date,
      total_revenue: Number(item.total_revenue || 0),
      total_sales: Number(item.total_sales || 0),
    }));
  }, [dashboardData]);

  const content = (
    <div>
      <div style={styles.headerBlock}>
        <div>
          <h2 style={styles.pageTitle}>Analítica avanzada</h2>
          <p style={styles.pageText}>
            Analiza facturación, cobros, comportamiento de órdenes, top productos y tendencias del negocio.
          </p>
        </div>

        <div style={styles.headerActions}>
          <button
            style={styles.secondaryButton}
            onClick={() => navigate("/dashboard")}
          >
            Volver al dashboard
          </button>

          <button
            style={styles.primaryButton}
            onClick={() => navigate("/finances")}
          >
            Ver finanzas
          </button>
        </div>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}

      <div style={styles.metricsGrid}>
        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Órdenes</span>
          <strong style={styles.metricValue}>
            {dashboardData.summary?.total_sales || 0}
          </strong>
        </div>

        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Facturación</span>
          <strong style={styles.metricValue}>
            {formatCurrency(dashboardData.summary?.total_revenue)}
          </strong>
        </div>

        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Cobrado real</span>
          <strong style={styles.metricValue}>
            {formatCurrency(dashboardData.summary?.total_collected)}
          </strong>
        </div>

        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Pendiente</span>
          <strong
            style={{
              ...styles.metricValue,
              color:
                Number(dashboardData.summary?.pending_balance || 0) > 0
                  ? "#b45309"
                  : "#111827",
            }}
          >
            {formatCurrency(dashboardData.summary?.pending_balance)}
          </strong>
        </div>

        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Ticket promedio</span>
          <strong style={styles.metricValue}>
            {formatCurrency(dashboardData.summary?.average_ticket)}
          </strong>
        </div>

        <div style={styles.metricCard}>
          <span style={styles.metricLabel}>Productos en bajo stock</span>
          <strong
            style={{
              ...styles.metricValue,
              color: lowStockCount > 0 ? "#b91c1c" : "#111827",
            }}
          >
            {lowStockCount}
          </strong>
        </div>
      </div>

      {loading ? (
        <div style={styles.emptyState}>Cargando analítica...</div>
      ) : (
        <>
          <div style={styles.gridTwo}>
            <div style={styles.chartCard}>
              <h3 style={styles.sectionTitle}>Facturación por día</h3>
              {dailySalesChart.length === 0 ? (
                <div style={styles.emptyState}>
                  No hay datos suficientes para esta gráfica.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart data={dailySalesChart}>
                    <defs>
                      <linearGradient id="analyticsRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#1e293b", borderColor: "#334155", color: "#f8fafc" }}
                      itemStyle={{ color: "#f8fafc" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="total_revenue"
                      stroke="#10B981"
                      strokeWidth={3}
                      fill="url(#analyticsRevenue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            <div style={styles.chartCard}>
              <h3 style={styles.sectionTitle}>Órdenes por día</h3>
              {dailySalesChart.length === 0 ? (
                <div style={styles.emptyState}>
                  No hay datos suficientes para esta gráfica.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={dailySalesChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#1e293b", borderColor: "#334155", color: "#f8fafc" }}
                      itemStyle={{ color: "#f8fafc" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="total_sales"
                      stroke="#3B82F6"
                      strokeWidth={3}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div style={styles.gridTwo}>
            <div style={styles.chartCard}>
              <h3 style={styles.sectionTitle}>Cobros por método de pago</h3>
              {salesByPaymentChart.length === 0 ? (
                <div style={styles.emptyState}>
                  Aún no hay pagos registrados para mostrar.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie
                      data={salesByPaymentChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={110}
                      innerRadius={55}
                      paddingAngle={3}
                    >
                      {salesByPaymentChart.map((_, index) => (
                        <Cell
                          key={index}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#1e293b", borderColor: "#334155", color: "#f8fafc" }}
                      itemStyle={{ color: "#f8fafc" }}
                    />
                    <Legend wrapperStyle={{ color: "#f8fafc" }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div style={styles.chartCard}>
              <h3 style={styles.sectionTitle}>Órdenes por estado</h3>
              {ordersByStatusChart.length === 0 ? (
                <div style={styles.emptyState}>
                  No hay estados de órdenes para mostrar.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={ordersByStatusChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#1e293b", borderColor: "#334155", color: "#f8fafc" }}
                      itemStyle={{ color: "#f8fafc" }}
                      cursor={{fill: 'rgba(255, 255, 255, 0.1)'}}
                    />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {ordersByStatusChart.map((_, index) => (
                        <Cell
                          key={index}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div style={styles.chartCard}>
            <h3 style={styles.sectionTitle}>Top productos</h3>

            {topProductsChart.length === 0 ? (
              <div style={styles.emptyState}>
                No hay suficientes datos para mostrar productos destacados.
              </div>
            ) : (
              <>
                <div style={styles.topList}>
                  {topProductsChart.map((product) => (
                    <div key={product.name} style={styles.topItem}>
                      <div>
                        <h4 style={styles.topName}>{product.name}</h4>
                        <p style={styles.topMeta}>
                          Unidades vendidas: {product.value}
                        </p>
                      </div>

                      <strong style={styles.topRevenue}>
                        {formatCurrency(product.revenue)}
                      </strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 20 }}>
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={topProductsChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "#1e293b", borderColor: "#334155", color: "#f8fafc" }}
                        itemStyle={{ color: "#f8fafc" }}
                        cursor={{fill: 'rgba(255, 255, 255, 0.1)'}}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                        {topProductsChart.map((_, index) => (
                          <Cell
                            key={index}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (isComponent) return content;

  return (
    <Layout>
      {content}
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
    fontSize: "30px",
    color: "var(--text)",
  },
  pageText: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: "760px",
  },
  errorBox: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "18px",
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "14px",
    marginBottom: "20px",
  },
  metricCard: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: "8px",
  },
  metricLabel: {
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  metricValue: {
    color: "var(--text)",
    fontSize: "24px",
  },
  gridTwo: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "20px",
    marginBottom: "20px",
  },
  chartCard: {
    background: "var(--surface)",
    borderRadius: "22px",
    padding: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  sectionTitle: {
    marginTop: 0,
    marginBottom: "18px",
    color: "var(--text)",
    fontSize: "22px",
  },
  emptyState: {
    padding: "20px",
    borderRadius: "16px",
    background: "var(--surface)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    textAlign: "center",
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
    whiteSpace: "nowrap",
  },
  primaryButton: {
    padding: "12px 16px",
    borderRadius: "14px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
  },
  secondaryButton: {
    padding: "12px 16px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
  },
};

export default Analytics;