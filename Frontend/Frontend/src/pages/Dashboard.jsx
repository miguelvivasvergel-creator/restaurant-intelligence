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

const CHART_COLORS = ["#0D9488", "#2563EB", "#D97706", "#16A34A", "#DC2626"];

const formatCurrency = (value) => {
  return new Intl.NumberFormat('es-CO', {
      style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
    }).format(value || 0);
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
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    
    // Configuración de fuentes y colores base
    const primaryColor = [13, 148, 136]; // #0D9488
    const darkText = [15, 23, 42]; // #0F172A
    const grayText = [100, 116, 139]; // #64748B
    
    const filterNames = { today: "Hoy", week: "Esta Semana", month: "Este Mes", year: "Este Año", all: "Histórico" };
    const periodName = filterNames[dateFilter];

    // --- ENCABEZADO CORPORATIVO ---
    // Barra superior sólida
    doc.setFillColor(...primaryColor);
    doc.rect(0, 0, pageWidth, 28, 'F');
    
    // Título Principal (Izquierda)
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("RIVELYS", 14, 19);
    
    // Subtítulo del Reporte (Derecha)
    doc.setFont("helvetica", "normal");
    doc.setFontSize(14);
    doc.text("REPORTE FINANCIERO", pageWidth - 14, 19, { align: "right" });

    // --- INFORMACIÓN DEL DOCUMENTO ---
    // Nombre del Restaurante (Izquierda)
    doc.setTextColor(...darkText);
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text(restaurantName || "Restaurante", 14, 42);
    
    // Período y Fecha (Derecha)
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...grayText);
    doc.text(`Período analizado: ${periodName}`, pageWidth - 14, 38, { align: "right" });
    doc.text(`Generado el: ${new Date().toLocaleDateString()} a las ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`, pageWidth - 14, 43, { align: "right" });

    // Línea divisoria sutil
    doc.setDrawColor(226, 232, 240); // #E2E8F0
    doc.setLineWidth(0.5);
    doc.line(14, 48, pageWidth - 14, 48);

    // Variables de control de posición Y
    let currentY = 58;

    // --- CONFIGURACIÓN GLOBAL DE TABLAS ---
    const tableOptions = {
      theme: 'plain',
      styles: { 
        font: 'helvetica', 
        fontSize: 10, 
        cellPadding: 6, 
        textColor: darkText,
        lineColor: [226, 232, 240], // Borde sutil
        lineWidth: 0.1
      },
      headStyles: { 
        fillColor: [248, 250, 252], // Fondo claro para headers
        textColor: darkText, 
        fontStyle: 'bold',
        lineWidth: 0.1,
        lineColor: [226, 232, 240],
      },
      margin: { left: 14, right: 14 },
    };

    // --- TABLA: RESUMEN FINANCIERO ---
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...darkText);
    doc.text("Resumen de Desempeño", 14, currentY);
    
    currentY += 6;

    autoTable(doc, {
      ...tableOptions,
      startY: currentY,
      head: [['Métrica Operativa', 'Monto Calculado']],
      body: [
        ['Total Ventas (Ingresos Brutos)', formatCurrency(summary.total_sales)],
        ['Costo de Mercancía Vendida (COGS)', formatCurrency(summary.total_cogs)],
        ['Gastos Operativos (Fijos y Variables)', formatCurrency(summary.total_expenses)],
        ['Ticket Promedio por Orden', formatCurrency(summary.average_ticket)],
        // Fila especial para Ganancia Neta
        [
          { content: 'Ganancia Neta (Utilidad)', styles: { fontStyle: 'bold', textColor: primaryColor } },
          { content: formatCurrency(summary.net_profit), styles: { fontStyle: 'bold', textColor: primaryColor } }
        ],
      ],
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', fontStyle: 'bold', cellWidth: 60 } // Alinear a la derecha
      },
    });

    currentY = doc.lastAutoTable.finalY + 16;

    // --- TABLA: TOP PRODUCTOS ---
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...darkText);
    doc.text("Top Productos Más Vendidos", 14, currentY);
    
    currentY += 6;

    autoTable(doc, {
      ...tableOptions,
      startY: currentY,
      head: [['Producto', 'Unidades Vendidas', 'Ingresos Brutos']],
      body: topProducts.map(p => [
        p.product_name,
        p.total_quantity_sold.toString(),
        formatCurrency(p.total_revenue)
      ]),
      columnStyles: {
        1: { halign: 'center', cellWidth: 40 },
        2: { halign: 'right', fontStyle: 'bold', cellWidth: 50 }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] }, // Cebra súper sutil
    });

    currentY = doc.lastAutoTable.finalY + 16;

    // --- TABLA: MÉTODOS DE PAGO ---
    // Verificar si queda espacio, si no, crear nueva página
    if (currentY > pageHeight - 60) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...darkText);
    doc.text("Distribución por Método de Pago", 14, currentY);
    
    currentY += 6;

    autoTable(doc, {
      ...tableOptions,
      startY: currentY,
      head: [['Método de Pago', 'Monto Total Recaudado']],
      body: salesByPaymentMethod.map(p => [
        p.payment_method.toUpperCase(),
        formatCurrency(p.total_amount)
      ]),
      columnStyles: {
        1: { halign: 'right', fontStyle: 'bold', cellWidth: 60 }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    // --- PIE DE PÁGINA (Paginación) ---
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      
      // Línea divisoria superior del pie de página
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
      
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8);
      doc.setTextColor(...grayText);
      doc.text("Generado automáticamente por el Sistema de Inteligencia Rivelys.", 14, pageHeight - 10);
      doc.text(`Página ${i} de ${pageCount}`, pageWidth - 14, pageHeight - 10, { align: "right" });
    }

    // --- GUARDAR ---
    doc.save(`Reporte_Financiero_${filterNames[dateFilter].replace(' ', '_')}.pdf`);
    toast.success("Reporte Premium descargado correctamente");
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
          description="Visualiza el rendimiento operativo y financiero de tu restaurante."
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
              </div>
            </div>
          }
        />
        {error && <div style={styles.errorBox}>{error}</div>}

        <motion.div variants={itemVariants} style={styles.metricsGrid}>
          <MetricCard
            label="Ventas / Facturación"
            value={formatCurrency(summary.total_revenue)}
            tone="primary"
            helper="Valor total de órdenes registradas"
          />
          <MetricCard
            label="Órdenes Activas"
            value={summary.total_sales || 0}
            tone="info"
            helper="Órdenes procesadas en el período"
          />
          <MetricCard
            label="Ticket Promedio"
            value={formatCurrency(summary.average_ticket)}
            helper="Promedio de gasto por orden"
          />
          <MetricCard
            label="Cobrado (Caja)"
            value={formatCurrency(summary.total_collected)}
            tone="success"
            helper="Dinero efectivamente recaudado"
          />
        </motion.div>

        <div style={styles.twoColumns} className="dashboard-two-columns">
          <motion.div variants={itemVariants}>
            <SectionCard title="Ingresos en el tiempo" description="Desempeño diario de la facturación">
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
                          <stop offset="5%" stopColor="#0D9488" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#0D9488" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
                      <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 12, color: "var(--text)" }} itemStyle={{ color: "var(--text)" }} />
                      <Area
                        type="monotone"
                        dataKey="total_revenue"
                        stroke="#0D9488"
                        strokeWidth={3}
                        fill="url(#colorRevenue)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </motion.div>

          <motion.div variants={itemVariants} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SectionCard title="Acciones Rápidas" description="Navega a los módulos principales">
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.primaryButton} onClick={() => navigate("/pos")}>
                  Ir al POS
                </motion.button>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.secondaryButton} onClick={() => navigate("/kitchen")}>
                  Monitor de Cocina
                </motion.button>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} style={styles.secondaryButton} onClick={() => navigate("/analytics")}>
                  Ver Analítica Avanzada
                </motion.button>
              </div>
            </SectionCard>

            <SectionCard title="Notificaciones del Sistema" description="Atención requerida">
              {loading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando alertas...</p>
              ) : (lowStock.length === 0 && ingredientAlerts.length === 0) ? (
                <EmptyState title="Todo en orden" description="No tienes alertas pendientes en este momento." compact />
              ) : (
                <div style={styles.alertList}>
                  {ingredientAlerts.slice(0, 3).map((alert) => (
                    <motion.div 
                      whileHover={{ scale: 1.01, x: 2 }}
                      key={`ing-${alert.id}`} 
                      style={{...styles.alertItem, borderLeft: alert.alert_type === 'OUT_OF_STOCK' ? "4px solid var(--danger)" : "4px solid var(--warning)"}}
                    >
                      <div>
                        <h4 style={styles.alertName}>{alert.ingredient_name}</h4>
                        <p style={styles.alertMeta}>{alert.message}</p>
                      </div>
                      <span style={{...styles.alertBadge, background: alert.alert_type === 'OUT_OF_STOCK' ? "var(--danger-soft)" : "rgba(217, 119, 6, 0.1)", color: alert.alert_type === 'OUT_OF_STOCK' ? "var(--danger)" : "var(--warning)"}}>
                        {alert.alert_type === 'OUT_OF_STOCK' ? 'Agotado' : 'Bajo Stock'}
                      </span>
                    </motion.div>
                  ))}
                  {lowStock.slice(0, 3).map((product) => (
                    <motion.div 
                      whileHover={{ scale: 1.01, x: 2 }}
                      key={`prod-${product.id}`} 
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
                      <span style={{...styles.alertBadge, background: !product.has_recipe ? "var(--danger-soft)" : "rgba(217, 119, 6, 0.1)", color: !product.has_recipe ? "var(--danger)" : "var(--warning)"}}>
                        {!product.has_recipe ? "Sin receta" : "Sin stock"}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </SectionCard>
          </motion.div>
        </div>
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
    background: "var(--surface-muted)",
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
    background: "var(--info-soft)",
    color: "var(--info)",
    border: "1px solid rgba(37,99,235,0.20)",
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
