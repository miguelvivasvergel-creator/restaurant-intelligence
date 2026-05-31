import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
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
      (p) => !p.has_recipe || Number(p.stock_disponible) === 0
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

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0 }
  };

  const content = (
    <motion.div initial="hidden" animate="show" variants={containerVariants}>
      {!isComponent && (
        <PageHeader
          title="Analítica avanzada"
          description="Analiza facturación, cobros, comportamiento de órdenes, top productos y tendencias del negocio."
          actions={
            <div style={styles.headerActions}>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.secondaryButton}
                onClick={() => navigate("/dashboard")}
              >
                Volver al dashboard
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.primaryButton}
                onClick={() => navigate("/finances-hub")}
              >
                Ver finanzas
              </motion.button>
            </div>
          }
        />
      )}

      {error && <div style={styles.errorBox}>{error}</div>}

      <motion.div variants={itemVariants} style={styles.metricsGrid}>
        <MetricCard
          label="Órdenes"
          value={dashboardData.summary?.total_sales || 0}
          tone="default"
          helper="Total histórico registrado"
        />
        <MetricCard
          label="Facturación"
          value={formatCurrency(dashboardData.summary?.total_revenue)}
          tone="primary"
          helper="Total facturado acumulado"
        />
        <MetricCard
          label="Cobrado real"
          value={formatCurrency(dashboardData.summary?.total_collected)}
          tone="success"
          helper="Efectivo u otros métodos recibidos"
        />
        <MetricCard
          label="Pendiente"
          value={formatCurrency(dashboardData.summary?.pending_balance)}
          tone={Number(dashboardData.summary?.pending_balance || 0) > 0 ? "warning" : "default"}
          helper="Saldo pendiente por liquidar"
        />
        <MetricCard
          label="Ticket promedio"
          value={formatCurrency(dashboardData.summary?.average_ticket)}
          tone="default"
          helper="Valor promedio de orden"
        />
        <MetricCard
          label="Críticos de Inventario"
          value={lowStockCount}
          tone={lowStockCount > 0 ? "danger" : "default"}
          helper="Productos sin stock o sin receta"
        />
      </motion.div>

      {loading ? (
        <EmptyState title="Cargando analítica..." description="Espere un momento mientras procesamos los datos." compact />
      ) : (
        <>
          <div style={styles.gridTwo}>
            <motion.div variants={itemVariants}>
              <SectionCard title="Facturación por día" description="Desglose temporal de ingresos">
                {dailySalesChart.length === 0 ? (
                  <EmptyState title="Sin datos" description="No hay datos suficientes para esta gráfica." compact />
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <AreaChart data={dailySalesChart}>
                      <defs>
                        <linearGradient id="analyticsRevenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }}
                        itemStyle={{ color: "var(--text)" }}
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
              </SectionCard>
            </motion.div>

            <motion.div variants={itemVariants}>
              <SectionCard title="Órdenes por día" description="Desglose temporal de volumen de ventas">
                {dailySalesChart.length === 0 ? (
                  <EmptyState title="Sin datos" description="No hay datos suficientes para esta gráfica." compact />
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={dailySalesChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }}
                        itemStyle={{ color: "var(--text)" }}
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
              </SectionCard>
            </motion.div>
          </div>

          <div style={styles.gridTwo}>
            <motion.div variants={itemVariants}>
              <SectionCard title="Cobros por método de pago" description="Proporción por tipo de recaudo">
                {salesByPaymentChart.length === 0 ? (
                  <EmptyState title="Sin cobros" description="Aún no hay pagos registrados para mostrar." compact />
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <PieChart>
                      <Pie
                        data={salesByPaymentChart}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
                        innerRadius={50}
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
                        contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }}
                      />
                      <Legend wrapperStyle={{ color: "var(--text-muted)" }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </SectionCard>
            </motion.div>

            <motion.div variants={itemVariants}>
              <SectionCard title="Órdenes por estado" description="Distribución operativa del flujo de trabajo">
                {ordersByStatusChart.length === 0 ? (
                  <EmptyState title="Sin datos" description="No hay estados de órdenes para mostrar." compact />
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={ordersByStatusChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }}
                        itemStyle={{ color: "var(--text)" }}
                        cursor={{fill: 'rgba(255, 255, 255, 0.05)'}}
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
              </SectionCard>
            </motion.div>
          </div>

          <motion.div variants={itemVariants}>
            <SectionCard title="Top productos destacados" description="Listado de artículos más rentables">
              {topProductsChart.length === 0 ? (
                <EmptyState title="Sin ventas" description="No hay suficientes datos para mostrar productos destacados." compact />
              ) : (
                <>
                  <div style={styles.topList}>
                    {topProductsChart.map((product) => (
                      <motion.div 
                        whileHover={{ scale: 1.01, x: 2 }}
                        key={product.name} 
                        style={styles.topItem}
                      >
                        <div>
                          <h4 style={styles.topName}>{product.name}</h4>
                          <p style={styles.topMeta}>
                            Unidades vendidas: {product.value}
                          </p>
                        </div>
                        <strong style={styles.topRevenue}>
                          {formatCurrency(product.revenue)}
                        </strong>
                      </motion.div>
                    ))}
                  </div>

                  <div style={{ marginTop: 24 }}>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={topProductsChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                        <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }}
                          itemStyle={{ color: "var(--text)" }}
                          cursor={{fill: 'rgba(255, 255, 255, 0.05)'}}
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
            </SectionCard>
          </motion.div>
        </>
      )}
    </motion.div>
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
    marginBottom: "28px",
    flexWrap: "wrap",
  },
  headerActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    alignItems: "center",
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
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "18px",
    marginBottom: "28px",
  },
  gridTwo: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
    gap: "24px",
    marginBottom: "24px",
  },
  topList: {
    display: "grid",
    gap: "12px",
    marginBottom: "16px",
  },
  topItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "14px 16px",
  },
  topName: {
    margin: 0,
    color: "var(--text)",
    fontSize: "14.5px",
    fontWeight: "700",
  },
  topMeta: {
    margin: "4px 0 0 0",
    color: "var(--text-muted)",
    fontSize: "12px",
  },
  topRevenue: {
    color: "var(--primary)",
    whiteSpace: "nowrap",
    fontWeight: "700",
    fontSize: "14px",
  },
  primaryButton: {
    padding: "10px 18px",
    borderRadius: "12px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  secondaryButton: {
    padding: "10px 18px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: "13px",
    fontFamily: "inherit",
  },
};

export default Analytics;