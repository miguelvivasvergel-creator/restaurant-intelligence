import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { salesService } from "../services/salesService";
import { toast } from "../store/useToastStore";

const formatCOP = (val) => {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val ?? 0);
};

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconCalendar = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

const IconDownload = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);

const IconCash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="4" x2="12" y2="20"/>
  </svg>
);

const Finances = ({ isComponent = false }) => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [restaurantName, setRestaurantName] = useState("");
  const [cashSession, setCashSession] = useState(null);
  const [sales, setSales] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [closingReport, setClosingReport] = useState(null);

  const [loading, setLoading] = useState(true);

  const [filterDate, setFilterDate] = useState(new Date().toISOString().split("T")[0]);

  const [openingAmount, setOpeningAmount] = useState("");
  const [openingNotes, setOpeningNotes] = useState("");

  const [closingAmount, setClosingAmount] = useState("");
  const [closingNotes, setClosingNotes] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRestaurant = async () => {
    try {
      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);
      setRestaurantName(restaurant.name || "");
      return restaurant.id;
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      }
      return null;
    }
  };

  const loadCurrentCashSession = async (restId) => {
    const session = await salesService.getCurrentCashSession(restId);
    setCashSession(session);
  };

  const loadSales = async (restId, date = filterDate) => {
    let params = {};
    if (date) {
      params.start_date = `${date}T00:00:00`;
      params.end_date = `${date}T23:59:59`;
    }
    const salesData = await salesService.getAll(restId, params);
    setSales(salesData || []);
  };

  const loadDashboardSummary = async (restId) => {
    const dashboard = await salesService.getDashboard(restId);
    setDashboardSummary(dashboard?.summary || null);
  };

  const loadAll = async () => {
    try {
      setLoading(true);
      setError("");

      const restId = await loadRestaurant();
      if (!restId) return;

      await Promise.all([
        loadCurrentCashSession(restId),
        loadSales(restId),
        loadDashboardSummary(restId),
      ]);
    } catch (err) {
      console.log(err);
      setError("No se pudieron cargar las finanzas");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (restaurantId) {
      loadSales(restaurantId, filterDate);
    }
  }, [filterDate]);

  const financialSummary = useMemo(() => {
    let totalRevenue = 0;
    let totalCollected = 0;
    let totalOrders = 0;

    const paymentSummary = {
      cash: 0,
      card: 0,
      transfer: 0,
      nequi: 0,
      daviplata: 0,
      other: 0,
    };

    sales.forEach((sale) => {
      if (sale.status !== 'cancelada') {
        totalOrders += 1;
        totalRevenue += Number(sale.total || 0);

        (sale.payments || []).forEach((payment) => {
          const amount = Number(payment.amount || 0);
          const method = payment.payment_method || "other";

          totalCollected += amount;

          if (Object.prototype.hasOwnProperty.call(paymentSummary, method)) {
            paymentSummary[method] += amount;
          } else {
            paymentSummary.other += amount;
          }
        });
      }
    });

    const pendingBalance = totalRevenue - totalCollected;
    const openingBase = cashSession ? Number(cashSession.opening_amount || 0) : 0;
    const expectedCashDrawer = openingBase + totalCollected;

    return {
      openingBase,
      totalOrders,
      totalRevenue,
      totalCollected,
      pendingBalance,
      expectedCashDrawer,
      paymentSummary,
    };
  }, [sales, cashSession]);

  const paymentBreakdownRows = useMemo(() => {
    return [
      { label: "Efectivo", value: financialSummary.paymentSummary.cash, color: "#0D9488" },
      { label: "Tarjeta", value: financialSummary.paymentSummary.card, color: "#2563EB" },
      { label: "Transferencia", value: financialSummary.paymentSummary.transfer, color: "#8b5cf6" },
      { label: "Nequi", value: financialSummary.paymentSummary.nequi, color: "#a855f7" },
      { label: "Daviplata", value: financialSummary.paymentSummary.daviplata, color: "#ec4899" },
      { label: "Otros", value: financialSummary.paymentSummary.other, color: "#6b7280" },
    ];
  }, [financialSummary]);

  const recentOrders = useMemo(() => {
    return [...sales].slice(0, 8);
  }, [sales]);

  const openCashSession = async () => {
    try {
      setError("");
      setSuccess("");

      if (!restaurantId) {
        toast.error("Debes crear un restaurante primero");
        return;
      }

      const amount = Number(openingAmount);
      if (isNaN(amount) || amount < 0) {
        toast.error("El monto de apertura debe ser válido");
        return;
      }

      await salesService.openCashSession(restaurantId, amount, openingNotes);

      setOpeningAmount("");
      setOpeningNotes("");
      toast.success("¡Caja abierta con éxito!");
      await loadAll();
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo abrir la caja";
      toast.error(msg);
    }
  };

  const closeCashSession = async () => {
    try {
      setError("");
      setSuccess("");

      if (!cashSession) {
        toast.error("No hay caja abierta");
        return;
      }

      const amount = Number(closingAmount);
      if (isNaN(amount) || amount < 0) {
        toast.error("El monto de cierre debe ser válido");
        return;
      }

      const report = await salesService.closeCashSession(
        cashSession.id,
        amount,
        closingNotes
      );

      setClosingReport(report);
      setClosingAmount("");
      setClosingNotes("");
      toast.success("Caja cerrada correctamente");
      await loadAll();
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo cerrar la caja";
      toast.error(msg);
    }
  };

  const downloadReport = async (type) => {
    try {
      if (!restaurantId) return;
      const now = new Date();
      let startDate = "";
      let endDate = now.toISOString();

      if (type === "daily") {
        startDate = new Date(now.setHours(0,0,0,0)).toISOString();
      } else if (type === "weekly") {
        const lastWeek = new Date(now);
        lastWeek.setDate(now.getDate() - 7);
        startDate = lastWeek.toISOString();
      } else if (type === "monthly") {
        const lastMonth = new Date(now);
        lastMonth.setMonth(now.getMonth() - 1);
        startDate = lastMonth.toISOString();
      } else if (type === "annual") {
        const lastYear = new Date(now);
        lastYear.setFullYear(now.getFullYear() - 1);
        startDate = lastYear.toISOString();
      }

      const params = { start_date: startDate, end_date: endDate };
      const data = await salesService.getAll(restaurantId, params);
      
      if (!data || data.length === 0) {
         toast.error("No hay ventas en este periodo");
         return;
      }

      const headers = ["Factura", "Fecha", "Tipo", "Cliente", "Total", "Pagado", "Estado"];
      const rows = data.map(s => {
        const paid = (s.payments || []).reduce((acc, p) => acc + Number(p.amount||0), 0);
        return [
          s.invoice_number,
          new Date(s.created_at).toLocaleString(),
          s.sale_type,
          s.customer_name || 'N/A',
          s.total,
          paid,
          s.status
        ].join(",");
      });
      
      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `reporte_finanzas_${type}_${new Date().toLocaleDateString()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success("Reporte exportado correctamente");
    } catch (e) {
      toast.error("Error al generar reporte");
    }
  };

  const headerActions = (
    <div style={styles.headerActions}>
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        style={styles.secondaryHeaderBtn}
        onClick={() => navigate("/dashboard")}
      >
        Ir al Dashboard
      </motion.button>
      <div style={styles.datePickerInputGroup}>
        <span style={styles.calendarIcon}><IconCalendar /></span>
        <input 
          type="date" 
          style={styles.dateInput} 
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
        />
      </div>
    </div>
  );

  const content = (
    <div style={styles.financesContainer}>
      <PageHeader
        title="Finanzas y Cierres"
        description="Monitorea el arqueo de caja en tiempo real, concilia cobros según método de pago y exporta reportes detallados del negocio."
        actions={headerActions}
      />

      {error && <div style={styles.errorBox}>{error}</div>}
      {success && <div style={styles.successBox}>{success}</div>}

      {/* Metrics Row */}
      <div style={styles.statsGrid} className="grid-4-resp">
        <MetricCard label="Caja Base" value={formatCOP(financialSummary.openingBase)} helper="Monto inicial del turno" />
        <MetricCard label="Facturación Bruta" value={formatCOP(financialSummary.totalRevenue)} tone="primary" helper={`Órdenes del ${filterDate}`} />
        <MetricCard label="Recaudado Real" value={formatCOP(financialSummary.totalCollected)} tone="success" helper={`Cobrado en caja el ${filterDate}`} />
        <MetricCard label="Pendiente de Pago" value={formatCOP(financialSummary.pendingBalance)} tone={financialSummary.pendingBalance > 0 ? "warning" : "default"} helper="Saldo restante por cobrar" />
        <MetricCard label="Caja Esperada" value={formatCOP(financialSummary.expectedCashDrawer)} helper="Base + abonos ingresados" />
      </div>

      {/* Reports Banner */}
      <div style={styles.reportsBanner}>
        <h3 style={styles.reportsBannerTitle}>
          <IconDownload /> Exportar Reportes de Venta (CSV)
        </h3>
        <div style={styles.reportsButtonGroup}>
          {["daily", "weekly", "monthly", "annual"].map(type => (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              key={type}
              style={styles.reportBtn}
              onClick={() => downloadReport(type)}
            >
              {type === "daily" ? "Hoy" : type === "weekly" ? "Semanal" : type === "monthly" ? "Mensual" : "Anual"}
            </motion.button>
          ))}
        </div>
      </div>

      <div style={styles.mainGrid} className="grid-2-resp">
        {/* Box Turn Management */}
        <SectionCard 
          title="Turno de Caja" 
          description={cashSession ? "Turno abierto. Realiza el recuento físico para cerrar el turno." : "Abre la caja ingresando la base inicial en efectivo."}
        >
          {loading ? (
            <div style={styles.innerLoading}>Cargando turno...</div>
          ) : cashSession ? (
            <div>
              <div style={styles.sessionMetaGrid}>
                <div style={styles.metaItem}>
                  <span style={styles.metaLabel}>ID Turno</span>
                  <span style={styles.metaVal}>#{cashSession.id}</span>
                </div>
                <div style={styles.metaItem}>
                  <span style={styles.metaLabel}>Estado</span>
                  <span style={{ ...styles.statusPillVal, color: "#0F766E", background: "rgba(13,148,136,0.1)" }}>{cashSession.status}</span>
                </div>
                <div style={styles.metaItem}>
                  <span style={styles.metaLabel}>Monto Base</span>
                  <span style={styles.metaVal}>{formatCOP(cashSession.opening_amount)}</span>
                </div>
                <div style={styles.metaItem}>
                  <span style={styles.metaLabel}>Apertura</span>
                  <span style={styles.metaVal}>
                    {new Date(cashSession.opened_at.endsWith('Z') ? cashSession.opened_at : cashSession.opened_at + 'Z').toLocaleString('es-CO', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true
                    })}
                  </span>
                </div>
              </div>

              <hr style={styles.divider} />

              <div style={styles.boxSummary}>
                <div style={styles.boxMetric}>
                  <span style={styles.boxMetricLabel}>Total Recaudos</span>
                  <strong style={{ ...styles.boxMetricValue, color: "var(--success)" }}>
                    {formatCOP(financialSummary.totalCollected)}
                  </strong>
                </div>
                <div style={styles.boxMetric}>
                  <span style={styles.boxMetricLabel}>Dinero en Caja</span>
                  <strong style={styles.boxMetricValue}>
                    {formatCOP(financialSummary.expectedCashDrawer)}
                  </strong>
                </div>
              </div>

              <div style={styles.closingForm}>
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Efectivo Contado al Cierre *</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    placeholder="Monto contado físico en caja"
                    value={closingAmount}
                    onChange={(e) => setClosingAmount(e.target.value)}
                  />
                </div>

                <div style={styles.inputGroup}>
                  <label style={styles.label}>Notas de Cierre / Novedades</label>
                  <textarea
                    style={styles.textarea}
                    placeholder="Describe novedades, descuadres o vales de caja..."
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                  />
                </div>

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={closeCashSession} 
                  style={styles.dangerButton}
                >
                  Confirmar y Cerrar Caja
                </motion.button>
              </div>
            </div>
          ) : (
            <div style={styles.openingForm}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Monto de Apertura (Base Efectivo) *</label>
                <input
                  style={styles.input}
                  type="number"
                  min="0"
                  placeholder="Ej. 100000"
                  value={openingAmount}
                  onChange={(e) => setOpeningAmount(e.target.value)}
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Notas de Apertura</label>
                <textarea
                  style={styles.textarea}
                  placeholder="Detalles sobre billetes y monedas de la base..."
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                />
              </div>

              <motion.button 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={openCashSession} 
                style={styles.primaryButton}
              >
                Abrir Turno de Caja
              </motion.button>
            </div>
          )}
        </SectionCard>

        {/* Financial Summary details */}
        <div style={styles.rightSideColumn}>
          <SectionCard title="Resumen Diario" description="Cifras acumuladas de venta.">
            <div style={styles.summaryList}>
              <div style={styles.summaryRow}>
                <span style={styles.summaryRowLabel}>Órdenes totales</span>
                <strong style={styles.summaryRowVal}>{financialSummary.totalOrders}</strong>
              </div>
              <div style={styles.summaryRow}>
                <span style={styles.summaryRowLabel}>Facturación total</span>
                <strong style={styles.summaryRowVal}>{formatCOP(financialSummary.totalRevenue)}</strong>
              </div>
              <div style={styles.summaryRow}>
                <span style={styles.summaryRowLabel}>Abonado</span>
                <strong style={{ ...styles.summaryRowVal, color: "var(--success)" }}>{formatCOP(financialSummary.totalCollected)}</strong>
              </div>
              <div style={styles.summaryRow}>
                <span style={styles.summaryRowLabel}>Pendiente por cobrar</span>
                <strong style={{ ...styles.summaryRowVal, color: financialSummary.pendingBalance > 0 ? "var(--warning)" : "var(--success)" }}>
                  {formatCOP(financialSummary.pendingBalance)}
                </strong>
              </div>
              <div style={styles.summaryRow}>
                <span style={styles.summaryRowLabel}>Ticket promedio</span>
                <strong style={styles.summaryRowVal}>
                  {formatCOP(dashboardSummary?.average_ticket || 0)}
                </strong>
              </div>
            </div>

            <div style={styles.noteBox}>
              <strong>Conciliación:</strong> Recuerda validar que los depósitos electrónicos (Nequi, Tarjetas) coincidan con los comprobantes del día.
            </div>
          </SectionCard>
        </div>
      </div>

      <div style={styles.mainGrid} className="grid-2-resp">
        {/* Payment Breakdown */}
        <SectionCard title="Recaudos por Métodos de Pago" description="Distribución de transacciones cerradas.">
          <div style={styles.paymentGrid} className="grid-3-resp">
            {paymentBreakdownRows.map((row) => (
              <div key={row.label} style={styles.paymentCard}>
                <div style={styles.paymentCardHeader}>
                  <div style={{ ...styles.paymentColorBar, background: row.color }} />
                  <span style={styles.paymentLabel}>{row.label}</span>
                </div>
                <strong style={styles.paymentValue}>
                  {formatCOP(row.value)}
                </strong>
              </div>
            ))}
          </div>
        </SectionCard>

        {/* Closing Report */}
        <SectionCard title="Último Arqueo / Cierre" description="Reporte de auditoría generado al cerrar.">
          {!closingReport ? (
            <div style={styles.neutralCardBox}>
              Una vez que cierres la caja activa, aquí verás el cálculo de descuadre y el reporte del arqueo de caja de forma instantánea.
            </div>
          ) : (
            <div>
              <div style={styles.summaryList}>
                <div style={styles.summaryRow}>
                  <span>ID Caja Cerrada</span>
                  <strong>#{closingReport.cash_session_id}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Esperado en Libros</span>
                  <strong>{formatCOP(closingReport.expected_amount)}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Contado en Físico</span>
                  <strong>{formatCOP(closingReport.closing_amount)}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Diferencia / Descuadre</span>
                  <strong style={{ color: closingReport.difference < 0 ? "var(--danger)" : "var(--success)" }}>
                    {formatCOP(closingReport.difference)}
                  </strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Órdenes Liquidadas</span>
                  <strong>{closingReport.total_sales_count}</strong>
                </div>
              </div>

              <div style={styles.methodList}>
                <h5 style={styles.miniHeader}>Desglose de Caja</h5>
                {Object.entries(closingReport.payment_summary || {}).map(([method, amount]) => (
                  <div key={method} style={styles.methodRow}>
                    <span style={{ textTransform: "capitalize" }}>{method}</span>
                    <strong>{formatCOP(amount)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Recent Orders table */}
      <SectionCard title="Registro de Órdenes Recientes" description="Lista de transacciones operativas del día de hoy.">
        {loading ? (
          <div style={styles.innerLoading}>Cargando historial...</div>
        ) : recentOrders.length === 0 ? (
          <div style={styles.neutralCardBox}>No se registran pedidos en esta fecha de consulta.</div>
        ) : (
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Factura</th>
                  <th style={styles.th}>Estado Pedido</th>
                  <th style={styles.th}>Total Venta</th>
                  <th style={styles.th}>Abonado</th>
                  <th style={styles.th}>Saldo Restante</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((sale) => {
                  const paid = (sale.payments || []).reduce(
                    (acc, p) => acc + Number(p.amount || 0),
                    0
                  );
                  const balance = Number(sale.total || 0) - paid;

                  return (
                    <tr key={sale.id} style={styles.tr}>
                      <td style={{ ...styles.td, fontWeight: 700, color: "var(--text)" }}>{sale.invoice_number}</td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.statusBadge,
                            background: sale.status === "entregada" ? "rgba(13,148,136,0.12)" : sale.status === "cancelada" ? "rgba(220,38,38,0.12)" : "rgba(217,119,6,0.12)",
                            color: sale.status === "entregada" ? "#0F766E" : sale.status === "cancelada" ? "#DC2626" : "#B45309",
                            border: sale.status === "entregada" ? "1px solid rgba(13,148,136,0.2)" : sale.status === "cancelada" ? "1px solid rgba(220,38,38,0.2)" : "1px solid rgba(217,119,6,0.2)",
                          }}
                        >
                          {sale.status}
                        </span>
                      </td>
                      <td style={styles.td}>{formatCOP(sale.total)}</td>
                      <td style={{ ...styles.td, color: "var(--success)", fontWeight: 600 }}>{formatCOP(paid)}</td>
                      <td style={{ ...styles.td, color: balance > 0 ? "var(--warning)" : "var(--success)", fontWeight: 700 }}>
                        {formatCOP(balance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );

  if (isComponent) return content;

  return (
    <Layout>
      {content}
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  financesContainer: { display: "flex", flexDirection: "column", gap: 10, height: "100%" },
  headerActions: {
    display: "flex",
    gap: 12,
    alignItems: "center",
  },
  secondaryHeaderBtn: {
    padding: "10px 16px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: 13,
  },
  datePickerInputGroup: {
    position: "relative",
    display: "flex",
    alignItems: "center",
  },
  calendarIcon: {
    position: "absolute",
    left: 12,
    color: "var(--text-muted)",
    pointerEvents: "none",
    display: "flex",
  },
  dateInput: {
    padding: "10px 12px 10px 34px",
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 13,
    outline: "none",
    cursor: "pointer",
  },
  errorBox: {
    background: "rgba(220,38,38,0.12)",
    color: "#DC2626",
    border: "1px solid rgba(220,38,38,0.2)",
    padding: "12px 16px",
    borderRadius: 12,
    marginBottom: 10,
    fontSize: 14,
  },
  successBox: {
    background: "rgba(13,148,136,0.12)",
    color: "#0F766E",
    border: "1px solid rgba(13,148,136,0.2)",
    padding: "12px 16px",
    borderRadius: 12,
    marginBottom: 10,
    fontSize: 14,
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(5, 1fr)",
    gap: 14,
    marginBottom: 10,
  },
  reportsBanner: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 20,
    padding: "16px 20px",
    marginBottom: 10,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
    boxShadow: "var(--shadow-sm)"
  },
  reportsBannerTitle: {
    margin: 0,
    fontSize: 15,
    fontWeight: 700,
    color: "var(--text)",
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  reportsButtonGroup: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap"
  },
  reportBtn: {
    background: "rgba(255,255,255,0.02)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "8px 16px",
    fontWeight: "700",
    fontSize: 12,
    cursor: "pointer",
  },
  mainGrid: {
    display: "grid",
    gridTemplateColumns: "1.1fr 0.9fr",
    gap: 24,
    marginBottom: 14,
    alignItems: "start",
  },
  rightSideColumn: {
    display: "flex",
    flexDirection: "column",
  },
  innerLoading: {
    padding: 24,
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 13,
  },
  sessionMetaGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 12,
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    padding: 16,
    borderRadius: 16,
  },
  metaItem: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  metaLabel: {
    fontSize: 11,
    color: "var(--text-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    fontWeight: 700,
  },
  metaVal: {
    fontSize: 13,
    color: "var(--text)",
    fontWeight: 600,
  },
  statusPillVal: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    padding: "2px 8px",
    borderRadius: 6,
    width: "fit-content",
  },
  divider: {
    margin: "18px 0",
    border: "none",
    borderTop: "1px solid var(--border)",
  },
  boxSummary: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 14,
    marginBottom: 18,
  },
  boxMetric: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  boxMetricLabel: {
    color: "var(--text-muted)",
    fontSize: 12,
  },
  boxMetricValue: {
    color: "var(--text)",
    fontSize: 18,
    fontWeight: 700,
  },
  closingForm: { display: "flex", flexDirection: "column", gap: 14 },
  openingForm: { display: "flex", flexDirection: "column", gap: 14 },
  inputGroup: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 11, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s",
  },
  textarea: {
    width: "100%",
    minHeight: 80,
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    resize: "vertical",
    fontFamily: "inherit",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
  },
  primaryButton: {
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    padding: "14px",
    fontWeight: "700",
    cursor: "pointer",
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  dangerButton: {
    background: "linear-gradient(135deg, var(--danger) 0%, #b91c1c 100%)",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    padding: "14px",
    fontWeight: "700",
    cursor: "pointer",
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(220,38,38,0.2)",
  },
  summaryList: { display: "flex", flexDirection: "column", gap: 10 },
  summaryRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    color: "var(--text)",
    borderBottom: "1px solid rgba(255,255,255,0.02)",
    paddingBottom: 8,
  },
  summaryRowLabel: {
    color: "var(--text-muted)",
    fontSize: 13,
  },
  summaryRowVal: {
    fontSize: 14,
    fontWeight: 600,
  },
  noteBox: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    borderRadius: 12,
    padding: "12px 14px",
    lineHeight: 1.5,
    marginTop: 16,
    fontSize: 13,
  },
  paymentGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 12,
  },
  paymentCard: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 14,
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  paymentCardHeader: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  paymentColorBar: {
    width: 4,
    height: 12,
    borderRadius: 99,
  },
  paymentLabel: {
    color: "var(--text-muted)",
    fontSize: 12,
    fontWeight: 600,
  },
  paymentValue: {
    color: "var(--text)",
    fontSize: 16,
    fontWeight: 700,
  },
  neutralCardBox: {
    padding: 24,
    border: "1px dashed var(--border)",
    borderRadius: 16,
    color: "var(--text-muted)",
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 1.5,
    background: "rgba(255,255,255,0.01)",
  },
  miniHeader: {
    margin: "16px 0 10px 0",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "var(--text-muted)",
  },
  methodList: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  methodRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "8px 12px",
    fontSize: 13,
  },
  tableWrapper: { overflowX: "auto", width: "100%" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left",
    padding: "16px 20px",
    background: "rgba(255,255,255,0.01)",
    color: "var(--text-muted)",
    fontWeight: 600,
    fontSize: 12,
    borderBottom: "1px solid var(--border)",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  td: { padding: "14px 20px", borderBottom: "1px solid var(--border)", fontSize: 13.5, color: "var(--text-muted)" },
  tr: {
    borderBottom: "1px solid var(--border)",
    transition: "background 0.2s",
  },
  statusBadge: {
    padding: "3px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
  },
};

export default Finances;