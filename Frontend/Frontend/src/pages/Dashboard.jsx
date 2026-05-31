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
import { ingredientsService } from "../services/ingredientsService";
import { toast } from "../store/useToastStore";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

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

const CHART_COLORS = ["#22C55E", "#3b82f6", "#f59e0b", "#10b981", "#ef4444"];

const formatCurrency = (value) => {
  return `$${Number(value || 0).toFixed(2)}`;
};

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconPDF = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);
const IconPOS = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
  </svg>
);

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
  const [ingredientAlerts, setIngredientAlerts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dateFilter, setDateFilter] = useState("today");

  const getDateRange = () => {
    const end = new Date();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    if (dateFilter === "all") return { start: null, end: null };
    if (dateFilter === "today") {
      // default
    } else if (dateFilter === "week") {
      start.setDate(start.getDate() - start.getDay() + (start.getDay() === 0 ? -6 : 1));
    } else if (dateFilter === "month") {
      start.setDate(1);
    } else if (dateFilter === "year") {
      start.setMonth(0, 1);
    }
    return { start: start.toISOString(), end: end.toISOString() };
  };

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantName(restaurant.name);

      const [dashboardData, lowStockProducts, alertsData] = await Promise.all([
        salesService.getDashboard(restaurant.id, getDateRange().start, getDateRange().end),
        productsService.getLowStock(),
        ingredientsService.getActiveAlerts(restaurant.id).catch(() => []),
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
      setLowStock(lowStockProducts?.products || lowStockProducts || []);
      setIngredientAlerts(alertsData || []);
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
  }, [dateFilter]);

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

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text(`Reporte Financiero - ${restaurantName}`, 14, 22);
    
    doc.setFontSize(12);
    doc.setTextColor(100);
    const filterNames = { today: "Hoy", week: "Esta Semana", month: "Este Mes", year: "Este Año", all: "Histórico" };
    doc.text(`Período: ${filterNames[dateFilter]}`, 14, 30);
    doc.text(`Fecha de generación: ${new Date().toLocaleString()}`, 14, 36);

    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("Resumen Financiero", 14, 48);
    
    autoTable(doc, {
      startY: 52,
      theme: 'grid',
      headStyles: { fillColor: [34, 197, 94] },
      head: [['Métrica', 'Valor']],
      body: [
        ['Total Ventas (Ingresos)', formatCurrency(summary.total_sales)],
        ['Costo de Mercancía Vendida (COGS)', formatCurrency(summary.total_cogs)],
        ['Gastos Operativos', formatCurrency(summary.total_expenses)],
        ['Ganancia Neta', formatCurrency(summary.net_profit)],
        ['Ticket Promedio', formatCurrency(summary.average_ticket)],
      ],
    });

    doc.text("Top Productos Más Vendidos", 14, doc.lastAutoTable.finalY + 14);
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 18,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] },
      head: [['Producto', 'Cantidad Vendida', 'Ingresos Generados']],
      body: topProducts.map(p => [
        p.product_name,
        p.total_quantity_sold.toString(),
        formatCurrency(p.total_revenue)
      ]),
    });

    doc.text("Ventas por Método de Pago", 14, doc.lastAutoTable.finalY + 14);
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 18,
      theme: 'striped',
      headStyles: { fillColor: [245, 158, 11] },
      head: [['Método', 'Monto Recaudado']],
      body: salesByPaymentMethod.map(p => [
        p.payment_method.toUpperCase(),
        formatCurrency(p.total_amount)
      ]),
    });

    doc.save(`Reporte_Financiero_${filterNames[dateFilter].replace(' ', '_')}.pdf`);
    toast.success("Reporte descargado correctamente");
  };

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

  return (
    <Layout>
      <motion.div initial="hidden" animate="show" variants={containerVariants}>
        <PageHeader
          title="Resumen general"
          description="Visualiza el rendimiento operativo y financiero de tu restaurante desde un solo panel."
          actions={
            <div style={styles.headerActionsWrapper}>
              <div style={styles.filterPillsContainer}>
                {['today', 'week', 'month', 'year', 'all'].map(f => {
                  const active = dateFilter === f;
                  return (
                    <button 
                      key={f}
                      onClick={() => setDateFilter(f)}
                      style={{
                        ...styles.filterTabBtn,
                        color: active ? "var(--primary)" : "var(--text-muted)",
                      }}
                    >
                      {active && (
                        <motion.div
                          layoutId="dashboard-date-filter"
                          transition={{ type: "spring", stiffness: 400, damping: 28 }}
                          style={styles.activeFilterBackground}
                        />
                      )}
                      {f === 'today' ? 'Hoy' : f === 'week' ? 'Semana' : f === 'month' ? 'Mes' : f === 'year' ? 'Año' : 'Histórico'}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }} 
                  style={styles.downloadPdfButton} 
                  onClick={handleDownloadPDF}
                >
                  <IconPDF />
                  <span>Reporte PDF</span>
                </motion.button>
                <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }} 
                  style={styles.primaryButton} 
                  onClick={() => navigate("/pos")}
                >
                  <IconPOS />
                  <span>Ir al POS</span>
                </motion.button>
              </div>
            </div>
          }
        />
        {error && <div style={styles.errorBox}>{error}</div>}

        <motion.div variants={itemVariants} style={styles.metricsGrid}>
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
            label="Costo Materia Prima"
            value={formatCurrency(summary.total_cogs)}
            tone="danger"
            helper="Costo de recetas vendidas (COGS)"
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
        </motion.div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <motion.div variants={itemVariants}>
            <SectionCard title="Ingresos por día" description="Desempeño diario de la facturación">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando gráfica...</p>
              ) : dailySales.length === 0 ? (
                <EmptyState title="Sin datos" description="Aún no hay suficientes órdenes para generar la gráfica." compact />
              ) : (
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height={320}>
                    <AreaChart data={dailySales}>
                      <defs>
                        <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#22C55E" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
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
            </SectionCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <SectionCard title="Alertas de productos" description="Materia prima y recetas críticas">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando alertas...</p>
              ) : lowStock.length === 0 ? (
                <EmptyState title="Inventario óptimo" description="Todos los productos tienen materia prima disponible." compact />
              ) : (
                <div style={styles.alertList}>
                  {lowStock.map((product) => (
                    <motion.div 
                      whileHover={{ scale: 1.01, x: 2 }}
                      key={product.id} 
                      style={{...styles.alertItem, borderLeft: !product.has_recipe ? "4px solid var(--danger)" : "4px solid var(--warning)"}}
                    >
                      <div>
                        <h4 style={styles.alertName}>{product.name}</h4>
                        <p style={styles.alertMeta}>
                          {!product.has_recipe 
                            ? "Sin receta configurada" 
                            : `Porciones disponibles: ${product.stock_disponible}`}
                        </p>
                      </div>
                      <span style={{...styles.alertBadge, background: !product.has_recipe ? "var(--danger-soft)" : "rgba(245, 158, 11, 0.1)", color: !product.has_recipe ? "var(--danger)" : "var(--warning)"}}>
                        {!product.has_recipe ? "Sin receta" : "Sin stock"}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </SectionCard>
          </motion.div>
        </div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <motion.div variants={itemVariants}>
            <SectionCard title="Alertas de Materia Prima" description="Ingredientes próximos a agotarse">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando alertas...</p>
              ) : ingredientAlerts.length === 0 ? (
                <EmptyState title="Sin alertas" description="No hay alertas de inventario activas en este momento." compact />
              ) : (
                <div style={styles.alertList}>
                  {ingredientAlerts.map((alert) => (
                    <motion.div 
                      whileHover={{ scale: 1.01, x: 2 }}
                      key={alert.id} 
                      style={{...styles.alertItem, borderLeft: alert.alert_type === 'OUT_OF_STOCK' ? "4px solid var(--danger)" : "4px solid var(--warning)"}}
                    >
                      <div>
                        <h4 style={styles.alertName}>{alert.ingredient_name}</h4>
                        <p style={styles.alertMeta}>
                          {alert.message}
                        </p>
                      </div>
                      <span style={{...styles.alertBadge, background: alert.alert_type === 'OUT_OF_STOCK' ? "var(--danger-soft)" : "rgba(245, 158, 11, 0.1)", color: alert.alert_type === 'OUT_OF_STOCK' ? "var(--danger)" : "var(--warning)"}}>
                        {alert.alert_type === 'OUT_OF_STOCK' ? 'Agotado' : 'Bajo Stock'}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </SectionCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <SectionCard title="Top productos" description="Artículos de mayor facturación y volumen">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando top productos...</p>
              ) : topProducts.length === 0 ? (
                <EmptyState title="Sin ventas" description="Todavía no hay órdenes registradas para generar estadísticas." compact />
              ) : (
                <>
                  <div style={styles.topList}>
                    {topProducts.map((product) => (
                      <motion.div 
                        whileHover={{ scale: 1.01, x: 2 }}
                        key={product.product_id} 
                        style={styles.topItem}
                      >
                        <div>
                          <h4 style={styles.topName}>{product.product_name}</h4>
                          <p style={styles.topMeta}>
                            Unidades vendidas: {product.total_quantity_sold}
                          </p>
                        </div>
                        <span style={styles.topRevenue}>
                          {formatCurrency(product.total_revenue)}
                        </span>
                      </motion.div>
                    ))}
                  </div>

                  <div style={{ marginTop: "24px" }}>
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={topProducts}>
                        <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                        <XAxis
                          dataKey="product_name"
                          tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                        />
                        <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                        <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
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
            </SectionCard>
          </motion.div>
        </div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <motion.div variants={itemVariants}>
            <SectionCard title="Distribución de productos" description="Porcentaje de volumen de venta">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando distribución...</p>
              ) : topProductsDistribution.length === 0 ? (
                <EmptyState title="Sin datos" description="No hay datos suficientes para mostrar la distribución." compact />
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
                        outerRadius={100}
                        innerRadius={50}
                        paddingAngle={3}
                      >
                        {topProductsDistribution.map((_, index) => (
                          <Cell
                            key={index}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} />
                      <Legend wrapperStyle={{ color: "var(--text-muted)" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <SectionCard title="Cobros por método de pago" description="Flujo monetario recibido">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando métodos de pago...</p>
              ) : paymentMethodChartData.length === 0 ? (
                <EmptyState title="Sin cobros" description="Aún no hay cobros completados en el período." compact />
              ) : (
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={paymentMethodChartData}>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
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
            </SectionCard>
          </motion.div>
        </div>

        <motion.div variants={itemVariants} style={styles.twoColumns} className="dashboard-two-columns">
          <SectionCard title="Órdenes por estado" description="Desglose operativo de flujos">
            {loading ? (
              <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando estados...</p>
            ) : statusChartData.length === 0 ? (
              <EmptyState title="Sin datos" description="No hay datos suficientes para mostrar el estado de las órdenes." compact />
            ) : (
              <>
                <div style={styles.statusGrid}>
                  {statusChartData.map((item) => (
                    <motion.div 
                      whileHover={{ y: -2 }}
                      key={item.name} 
                      style={styles.statusCard}
                    >
                      <span style={styles.statusLabel}>{item.name}</span>
                      <strong style={styles.statusValue}>{item.value}</strong>
                    </motion.div>
                  ))}
                </div>

                <div style={{ marginTop: "24px" }}>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={statusChartData}>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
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
          </SectionCard>
        </motion.div>

        <motion.div variants={itemVariants} style={styles.actionsPanel}>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.primaryButton} onClick={() => navigate("/pos")}>
            Registrar orden
          </motion.button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.secondaryButton} onClick={() => navigate("/products")}>
            Gestionar productos
          </motion.button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.secondaryButton} onClick={() => navigate("/restaurant")}>
            Ver restaurante
          </motion.button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.secondaryButton} onClick={() => navigate("/analytics")}>
            Ver analítica
          </motion.button>
        </motion.div>
      </motion.div>
    </Layout>
  );
};

const styles = {
  headerActionsWrapper: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    alignItems: 'flex-end',
  },
  filterPillsContainer: {
    display: "flex",
    gap: "4px",
    background: "rgba(255, 255, 255, 0.02)",
    padding: "4px",
    borderRadius: "14px",
    border: "1px solid var(--border)",
    position: "relative",
  },
  filterTabBtn: {
    position: "relative",
    padding: "6px 14px",
    borderRadius: "10px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "12px",
    fontFamily: "inherit",
    zIndex: 1,
    transition: "color 0.2s ease",
  },
  activeFilterBackground: {
    position: "absolute",
    inset: 0,
    background: "var(--surface)",
    border: "1px solid var(--border-strong)",
    borderRadius: "10px",
    zIndex: -1,
  },
  downloadPdfButton: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    background: "rgba(59,130,246,0.06)",
    color: "#60a5fa",
    border: "1px solid rgba(59,130,246,0.2)",
    borderRadius: "12px",
    padding: "10px 16px",
    fontWeight: "600",
    cursor: "pointer",
    fontSize: "13px",
    fontFamily: "inherit",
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
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "18px",
    marginBottom: "28px",
  },
  twoColumns: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
    gap: "24px",
    marginBottom: "24px",
  },
  chartContainer: {
    width: "100%",
    minHeight: "320px",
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
    fontSize: "15px",
    fontWeight: "700",
  },
  alertMeta: {
    margin: "4px 0 0 0",
    color: "var(--text-muted)",
    fontSize: "12.5px",
  },
  alertBadge: {
    padding: "6px 12px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: "700",
    whiteSpace: "nowrap",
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
    fontWeight: "700",
    whiteSpace: "nowrap",
    fontSize: "14px",
  },
  statusGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
    gap: "12px",
    marginBottom: "16px",
  },
  statusCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "14px",
    display: "grid",
    gap: "6px",
  },
  statusLabel: {
    color: "var(--text-muted)",
    textTransform: "capitalize",
    fontSize: "12px",
    fontWeight: "600",
  },
  statusValue: {
    color: "var(--text)",
    fontSize: "20px",
    fontWeight: "800",
  },
  actionsPanel: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
    marginTop: "16px",
  },
  primaryButton: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    background: "var(--primary)",
    color: "var(--bg)",
    border: "none",
    borderRadius: "12px",
    padding: "10px 18px",
    fontWeight: "700",
    cursor: "pointer",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  secondaryButton: {
    background: "transparent",
    color: "var(--text)",
    border: "1px solid var(--border-strong)",
    borderRadius: "12px",
    padding: "12px 18px",
    fontWeight: "600",
    cursor: "pointer",
    fontSize: "13px",
    fontFamily: "inherit",
  },
};

export default Dashboard;