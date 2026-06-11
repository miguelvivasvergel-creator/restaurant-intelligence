import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import SectionCard from "./SectionCard";
import { restaurantService } from "../../services/restaurantService";
import { toast } from "../../store/useToastStore";

/**
 * BillingSettings — Datos de facturación del restaurante.
 *
 * Todo es opcional: sin configurar, los recibos se imprimen como comprobante
 * simple. Al llenar el NIT, la tirilla pasa a "Documento equivalente P.O.S."
 * con los datos fiscales y el impuesto discriminado según tax_mode.
 */
const TAX_OPTIONS = [
  { value: "none", label: "No mostrar impuesto (aún no definido)" },
  { value: "inc8", label: "Impoconsumo 8% — restaurantes y bares" },
  { value: "iva19", label: "IVA 19% — franquicias y catering" },
];

const BillingSettings = ({ restaurant }) => {
  const [form, setForm] = useState({
    legal_name: "",
    nit: "",
    tax_mode: "none",
    tax_regime_label: "",
    tip_suggestion_pct: 10,
    invoice_prefix: "POS",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setForm({
      legal_name: restaurant.legal_name || "",
      nit: restaurant.nit || "",
      tax_mode: restaurant.tax_mode || "none",
      tax_regime_label: restaurant.tax_regime_label || "",
      tip_suggestion_pct: restaurant.tip_suggestion_pct ?? 10,
      invoice_prefix: restaurant.invoice_prefix || "POS",
    });
  }, [restaurant]);

  const set = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSave = async () => {
    if (!restaurant) return;
    try {
      setSaving(true);
      await restaurantService.update(restaurant.id, {
        legal_name: form.legal_name.trim() || null,
        nit: form.nit.trim() || null,
        tax_mode: form.tax_mode,
        tax_regime_label: form.tax_regime_label.trim() || null,
        tip_suggestion_pct: Math.max(0, Math.min(30, Number(form.tip_suggestion_pct) || 0)),
        invoice_prefix: (form.invoice_prefix.trim() || "POS").toUpperCase().slice(0, 10),
      });
      toast.success("Datos de facturación guardados");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "No se pudieron guardar los datos");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Datos de Facturación"
      description="Lo que aparece impreso en cada recibo de venta. Si no llenas nada, el recibo sale como comprobante simple con solo el total."
    >
      <div style={styles.grid}>
        <label style={styles.field}>
          <span style={styles.label}>Razón social</span>
          <input
            style={styles.input}
            placeholder="Ej. La Toscana S.A.S."
            value={form.legal_name}
            onChange={set("legal_name")}
          />
          <span style={styles.hint}>El nombre legal que aparece en el recibo.</span>
        </label>

        <label style={styles.field}>
          <span style={styles.label}>NIT</span>
          <input
            style={styles.input}
            placeholder="Ej. 901.234.567-8"
            value={form.nit}
            onChange={set("nit")}
          />
          <span style={styles.hint}>Al llenarlo, el recibo se imprime como documento P.O.S.</span>
        </label>

        <label style={styles.field}>
          <span style={styles.label}>Impuesto en los precios</span>
          <select style={styles.input} value={form.tax_mode} onChange={set("tax_mode")}>
            {TAX_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <span style={styles.hint}>
            Tus precios ya lo incluyen; el recibo solo lo muestra desglosado.
          </span>
        </label>

        <label style={styles.field}>
          <span style={styles.label}>Leyenda de régimen (opcional)</span>
          <input
            style={styles.input}
            placeholder="Ej. No responsable de IVA"
            value={form.tax_regime_label}
            onChange={set("tax_regime_label")}
          />
          <span style={styles.hint}>Texto legal que va debajo del NIT.</span>
        </label>

        <label style={styles.field}>
          <span style={styles.label}>Propina sugerida (%)</span>
          <input
            style={styles.input}
            type="number"
            min={0}
            max={30}
            value={form.tip_suggestion_pct}
            onChange={set("tip_suggestion_pct")}
          />
          <span style={styles.hint}>Se imprime como sugerencia voluntaria. 0 = no mostrar.</span>
        </label>

        <label style={styles.field}>
          <span style={styles.label}>Prefijo del consecutivo</span>
          <input
            style={styles.input}
            placeholder="POS"
            maxLength={10}
            value={form.invoice_prefix}
            onChange={set("invoice_prefix")}
          />
          <span style={styles.hint}>Ej. POS → recibos numerados POS-00000001, POS-00000002…</span>
        </label>
      </div>

      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        style={styles.saveBtn}
        disabled={saving}
        onClick={handleSave}
      >
        {saving ? "Guardando…" : "Guardar datos de facturación"}
      </motion.button>
    </SectionCard>
  );
};

const styles = {
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: 16,
    marginBottom: 16,
  },
  field: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 13, fontWeight: 700, color: "var(--text)" },
  input: {
    padding: "10px 12px",
    borderRadius: "var(--radius-sm, 8px)",
    border: "1px solid var(--border)",
    background: "var(--surface)",
    color: "var(--text)",
    fontSize: 14,
  },
  hint: { fontSize: 12, color: "var(--text-muted)", lineHeight: 1.4 },
  saveBtn: {
    padding: "12px 20px",
    borderRadius: "var(--radius-sm, 10px)",
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
  },
};

export default BillingSettings;
