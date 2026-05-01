import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { salesService } from "../services/salesService";
import { toast } from "../store/useToastStore";

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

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
      { label: "Efectivo", value: financialSummary.paymentSummary.cash },
      { label: "Tarjeta", value: financialSummary.paymentSummary.card },
      { label: "Transferencia", value: financialSummary.paymentSummary.transfer },
      { label: "Nequi", value: financialSummary.paymentSummary.nequi },
      { label: "Daviplata", value: financialSummary.paymentSummary.daviplata },
      { label: "Otros", value: financialSummary.paymentSummary.other },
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

  const content = (
    <div>
      <PageHeader
        title="Finanzas y Reportes"
        description="Controla caja, facturación, descargas de reportes y cobros diarios desde una vista financiera clara."
        actions={
          <>
            <button style={styles.secondaryButton} onClick={() => navigate("/dashboard")}>
              Ir al dashboard
            </button>
            <input 
              type="date" 
              style={styles.dateInput} 
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
          </>
        }
      />

      {error && <div style={styles.errorBox}>{error}</div>}
      {success && <div style={styles.successBox}>{success}</div>}

      <div style={styles.statsGrid}>
        <MetricCard label="Restaurante" value={restaurantName || "—"} helper="Negocio asociado a la sesión" />
        <MetricCard label="Base de caja" value={formatCurrency(financialSummary.openingBase)} helper="Monto inicial registrado" />
        <MetricCard label="Facturación" value={formatCurrency(financialSummary.totalRevenue)} tone="primary" helper={`Facturación del ${filterDate}`} />
        <MetricCard label="Cobrado real" value={formatCurrency(financialSummary.totalCollected)} tone="success" helper={`Efectivamente cobrado el ${filterDate}`} />
        <MetricCard label="Pendiente" value={formatCurrency(financialSummary.pendingBalance)} tone={financialSummary.pendingBalance > 0 ? "warning" : "default"} helper="Saldo aún no cubierto" />
        <MetricCard label="Caja esperada" value={formatCurrency(financialSummary.expectedCashDrawer)} helper="Base + dinero cobrado" />
      </div>

      <div style={styles.reportsBanner}>
        <h3 style={{margin:0, fontSize:18}}>📊 Descargar Reportes CSV</h3>
        <div style={styles.reportsButtonGroup}>
          <button style={styles.reportBtn} onClick={() => downloadReport("daily")}>Diario</button>
          <button style={styles.reportBtn} onClick={() => downloadReport("weekly")}>Semanal</button>
          <button style={styles.reportBtn} onClick={() => downloadReport("monthly")}>Mensual</button>
          <button style={styles.reportBtn} onClick={() => downloadReport("annual")}>Anual</button>
        </div>
      </div>

      <div style={styles.grid} className="responsive-grid">
        <div style={styles.panel}>
          <h3 style={styles.sectionTitle}>Caja</h3>

          {loading ? (
            <p>Cargando caja...</p>
          ) : cashSession ? (
            <div>
              <div style={styles.infoGrid}>
                <p><strong>ID caja:</strong> {cashSession.id}</p>
                <p><strong>Estado:</strong> {cashSession.status}</p>
                <p><strong>Base:</strong> {formatCurrency(cashSession.opening_amount)}</p>
                <p><strong>Abierta:</strong> {new Date(cashSession.opened_at.endsWith('Z') ? cashSession.opened_at : cashSession.opened_at + 'Z').toLocaleString('es-CO', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true
                })}</p>
              </div>

              <hr style={styles.divider} />

              <div style={styles.boxSummary}>
                <div style={styles.boxMetric}>
                  <span style={styles.boxMetricLabel}>Cobrado real</span>
                  <strong style={styles.boxMetricValue}>
                    {formatCurrency(financialSummary.totalCollected)}
                  </strong>
                </div>
                <div style={styles.boxMetric}>
                  <span style={styles.boxMetricLabel}>Caja esperada</span>
                  <strong style={styles.boxMetricValue}>
                    {formatCurrency(financialSummary.expectedCashDrawer)}
                  </strong>
                </div>
              </div>

              <h4 style={styles.subTitle}>Cerrar caja</h4>

              <input
                style={styles.input}
                type="number"
                min="0"
                step="0.01"
                placeholder="Monto contado al cierre"
                value={closingAmount}
                onChange={(e) => setClosingAmount(e.target.value)}
              />

              <textarea
                style={styles.textarea}
                placeholder="Notas de cierre"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
              />

              <button onClick={closeCashSession} style={styles.dangerButton}>
                Cerrar caja
              </button>
            </div>
          ) : (
            <div>
              <h4 style={styles.subTitle}>Abrir caja</h4>

              <input
                style={styles.input}
                type="number"
                min="0"
                step="0.01"
                placeholder="Monto inicial"
                value={openingAmount}
                onChange={(e) => setOpeningAmount(e.target.value)}
              />

              <textarea
                style={styles.textarea}
                placeholder="Notas de apertura"
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
              />

              <button onClick={openCashSession} style={styles.primaryButton}>
                Abrir caja
              </button>
            </div>
          )}
        </div>

        <div style={styles.panel}>
          <h3 style={styles.sectionTitle}>Resumen financiero</h3>

          <div style={styles.summaryList}>
            <div style={styles.summaryRow}>
              <span>Órdenes registradas</span>
              <strong>{financialSummary.totalOrders}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Facturación total</span>
              <strong>{formatCurrency(financialSummary.totalRevenue)}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Total cobrado</span>
              <strong>{formatCurrency(financialSummary.totalCollected)}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Saldo pendiente</span>
              <strong>{formatCurrency(financialSummary.pendingBalance)}</strong>
            </div>
            <div style={styles.summaryRow}>
              <span>Promedio por orden</span>
              <strong>
                {formatCurrency(dashboardSummary?.average_ticket || 0)}
              </strong>
            </div>
          </div>

          <div style={styles.noteBox}>
            Esta vista separa claramente la <strong>facturación</strong> del <strong>dinero realmente cobrado</strong>, para que caja y finanzas no se inflen con órdenes pendientes.
          </div>
        </div>
      </div>

      <div style={styles.grid} className="responsive-grid">
        <div style={styles.panel}>
          <h3 style={styles.sectionTitle}>Cobros por método de pago</h3>

          <div style={styles.paymentGrid}>
            {paymentBreakdownRows.map((row) => (
              <div key={row.label} style={styles.paymentCard}>
                <span style={styles.paymentLabel}>{row.label}</span>
                <strong style={styles.paymentValue}>
                  {formatCurrency(row.value)}
                </strong>
              </div>
            ))}
          </div>
        </div>

        <div style={styles.panel}>
          <h3 style={styles.sectionTitle}>Estado de cierre</h3>

          {!closingReport ? (
            <div style={styles.noteBox}>
              Cuando cierres la caja, aquí aparecerá el reporte de cierre con diferencia, esperado y resumen por método de pago.
            </div>
          ) : (
            <div>
              <div style={styles.summaryList}>
                <div style={styles.summaryRow}>
                  <span>Caja</span>
                  <strong>#{closingReport.cash_session_id}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Esperado</span>
                  <strong>{formatCurrency(closingReport.expected_amount)}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Contado</span>
                  <strong>{formatCurrency(closingReport.closing_amount)}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Diferencia</span>
                  <strong>{formatCurrency(closingReport.difference)}</strong>
                </div>
                <div style={styles.summaryRow}>
                  <span>Órdenes consideradas</span>
                  <strong>{closingReport.total_sales_count}</strong>
                </div>
              </div>

              <div style={styles.methodList}>
                {Object.entries(closingReport.payment_summary || {}).map(([method, amount]) => (
                  <div key={method} style={styles.methodRow}>
                    <span>{method}</span>
                    <strong>{formatCurrency(amount)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={styles.panel}>
        <h3 style={styles.sectionTitle}>Órdenes recientes</h3>

        {loading ? (
          <p>Cargando órdenes...</p>
        ) : recentOrders.length === 0 ? (
          <div style={styles.noteBox}>Aún no hay órdenes registradas.</div>
        ) : (
          <div style={styles.ordersTable}>
            <div style={styles.tableHeader}>
              <span>Factura</span>
              <span>Estado</span>
              <span>Total</span>
              <span>Cobrado</span>
              <span>Saldo</span>
            </div>

            {recentOrders.map((sale) => {
              const paid = (sale.payments || []).reduce(
                (acc, p) => acc + Number(p.amount || 0),
                0
              );
              const balance = Number(sale.total || 0) - paid;

              return (
                <div key={sale.id} style={styles.tableRow}>
                  <span>{sale.invoice_number}</span>
                  <span style={styles.statusPill}>{sale.status}</span>
                  <span>{formatCurrency(sale.total)}</span>
                  <span>{formatCurrency(paid)}</span>
                  <span>{formatCurrency(balance)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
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
  headerRow: {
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
    marginBottom: "20px",
  },
  successBox: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "20px",
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "16px",
    marginBottom: "24px",
  },
  statCard: {
    background: "var(--surface)",
    borderRadius: "18px",
    padding: "20px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: "8px",
  },
  statLabel: {
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  statValue: {
    color: "var(--text)",
    fontSize: "24px",
  },
  grid: {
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
  sectionTitle: {
    marginTop: 0,
    marginBottom: "16px",
    fontSize: "20px",
    color: "var(--text)",
  },
  subTitle: {
    marginTop: "18px",
    marginBottom: "12px",
    color: "var(--text)",
  },
  infoGrid: {
    display: "grid",
    gap: "8px",
    color: "var(--text-muted)",
  },
  divider: {
    margin: "18px 0",
    border: "none",
    borderTop: "1px solid var(--border)",
  },
  input: {
    width: "100%",
    padding: "12px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    marginBottom: "12px",
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
  },
  textarea: {
    width: "100%",
    minHeight: "90px",
    padding: "12px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    marginBottom: "12px",
    boxSizing: "border-box",
    resize: "vertical",
    fontFamily: "inherit",
    background: "var(--surface)",
    color: "var(--text)",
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
  dangerButton: {
    background: "var(--danger)",
    color: "var(--bg)",
    border: "none",
    borderRadius: "12px",
    padding: "12px 18px",
    fontWeight: "700",
    cursor: "pointer",
  },
  summaryList: {
    display: "grid",
    gap: "12px",
  },
  summaryRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    color: "var(--text)",
    borderBottom: "1px solid var(--border)",
    paddingBottom: "10px",
  },
  noteBox: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    borderRadius: "14px",
    padding: "14px 16px",
    lineHeight: 1.6,
    marginTop: "16px",
  },
  paymentGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "14px",
  },
  paymentCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
    display: "grid",
    gap: "8px",
  },
  paymentLabel: {
    color: "var(--text-muted)",
  },
  paymentValue: {
    color: "var(--text)",
    fontSize: "18px",
  },
  boxSummary: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "14px",
    marginBottom: "16px",
  },
  boxMetric: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
    display: "grid",
    gap: "8px",
  },
  boxMetricLabel: {
    color: "var(--text-muted)",
  },
  boxMetricValue: {
    color: "var(--text)",
    fontSize: "20px",
  },
  methodList: {
    marginTop: "16px",
    display: "grid",
    gap: "10px",
  },
  methodRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "12px",
    padding: "12px 14px",
  },
  ordersTable: {
    display: "grid",
    gap: "10px",
  },
  tableHeader: {
    display: "grid",
    gridTemplateColumns: "1.5fr 1fr 1fr 1fr 1fr",
    gap: "12px",
    fontWeight: "700",
    color: "var(--text-muted)",
    fontSize: "14px",
    paddingBottom: "8px",
    borderBottom: "1px solid var(--border)",
  },
  tableRow: {
    display: "grid",
    gridTemplateColumns: "1.5fr 1fr 1fr 1fr 1fr",
    gap: "12px",
    alignItems: "center",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "12px 14px",
    color: "var(--text)",
  },
  statusPill: {
    display: "inline-flex",
    justifyContent: "center",
    alignItems: "center",
    background: "var(--primary-soft)",
    color: "var(--primary)",
    border: "1px solid var(--primary)",
    borderRadius: "999px",
    padding: "6px 10px",
    fontSize: "12px",
    fontWeight: "700",
    textTransform: "capitalize",
    width: "fit-content",
  },
  dateInput: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    fontWeight: "600",
    outline: "none",
    cursor: "pointer",
  },
  reportsBanner: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "20px",
    padding: "20px 24px",
    marginBottom: "24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "16px",
    boxShadow: "var(--shadow-sm)"
  },
  reportsButtonGroup: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap"
  },
  reportBtn: {
    background: "var(--primary-soft)",
    color: "var(--primary)",
    border: "1px solid var(--primary)",
    borderRadius: "10px",
    padding: "8px 16px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.2s"
  }
};

export default Finances;