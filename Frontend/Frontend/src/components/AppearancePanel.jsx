import { useEffect, useRef, useState } from "react";
import { toast } from "../store/useToastStore";
import { restaurantService } from "../services/restaurantService";
import {
  applyTheme,
  cacheTheme,
  applyCachedTheme,
} from "../theme/applyTheme";
import {
  DEFAULT_THEME,
  FONT_OPTIONS,
  RADIUS_OPTIONS,
  SCALE_OPTIONS,
  DENSITY_OPTIONS,
  mergeWithDefaults,
  parseThemeConfig,
} from "../theme/themeConfig";

/**
 * AppearancePanel
 * Personalización visual del restaurante. Aplica los cambios EN VIVO (mutando las
 * CSS variables del :root) para vista previa instantánea, y persiste en backend
 * (restaurants.theme_config) al guardar.
 *
 * Props:
 *   restaurantId   – id del restaurante
 *   initialConfig  – string JSON guardado (o null)
 */
const COLOR_FIELDS = [
  { key: "primary", label: "Primario", hint: "Botones y acentos" },
  { key: "secondary", label: "Secundario", hint: "Badges y énfasis" },
  { key: "accent", label: "Acento", hint: "Alertas y estados" },
  { key: "bg", label: "Fondo", hint: "Lienzo general" },
  { key: "surface", label: "Tarjetas", hint: "Paneles y cards" },
  { key: "text", label: "Texto", hint: "Texto principal" },
  { key: "textMuted", label: "Texto suave", hint: "Subtítulos" },
];

export default function AppearancePanel({ restaurantId, initialConfig }) {
  const [config, setConfig] = useState(() =>
    mergeWithDefaults(parseThemeConfig(initialConfig))
  );
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(false);

  // Aplicar en vivo cada vez que cambia la config (vista previa instantánea)
  useEffect(() => {
    applyTheme(config);
  }, [config]);

  // Al desmontar sin guardar, restaurar el tema persistido (la preview es temporal)
  useEffect(() => {
    return () => {
      if (dirtyRef.current) applyCachedTheme();
    };
  }, []);

  const update = (patch) => {
    dirtyRef.current = true;
    setConfig((prev) => ({ ...prev, ...patch }));
  };
  const updateColor = (key, value) => {
    dirtyRef.current = true;
    setConfig((prev) => ({ ...prev, colors: { ...prev.colors, [key]: value } }));
  };
  const updateFont = (key, value) => {
    dirtyRef.current = true;
    setConfig((prev) => ({ ...prev, fonts: { ...prev.fonts, [key]: value } }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const raw = JSON.stringify(config);
      await restaurantService.update(restaurantId, { theme_config: raw });
      cacheTheme(raw);
      dirtyRef.current = false;
      toast.success("Apariencia guardada y aplicada");
    } catch (err) {
      const msg = err?.response?.data?.detail || "No se pudo guardar la apariencia";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setConfig(mergeWithDefaults(DEFAULT_THEME));
    dirtyRef.current = true;
    toast.info?.("Valores por defecto restaurados (recuerda guardar)");
  };

  return (
    <section style={s.panel} className="appearance-panel-enter">
      <div style={s.head}>
        <div>
          <h3 style={s.title}>Apariencia</h3>
          <p style={s.subtitle}>
            Personaliza colores, tipografía y estilo. Los cambios se ven en vivo;
            guarda para aplicarlos en toda la app y el menú público.
          </p>
        </div>
        <div style={s.headActions}>
          <button style={s.btnGhost} onClick={handleReset} type="button">
            Restaurar
          </button>
          <button
            style={{ ...s.btnPrimary, opacity: saving ? 0.7 : 1 }}
            onClick={handleSave}
            disabled={saving}
            type="button"
          >
            {saving ? "Guardando…" : "Guardar apariencia"}
          </button>
        </div>
      </div>

      <div style={s.grid}>
        {/* ─── Controles ─── */}
        <div style={s.controls}>
          {/* Colores */}
          <div style={s.block}>
            <h4 style={s.blockTitle}>Colores</h4>
            <div style={s.colorGrid}>
              {COLOR_FIELDS.map((f) => (
                <label key={f.key} style={s.colorField}>
                  <input
                    type="color"
                    value={config.colors[f.key]}
                    onChange={(e) => updateColor(f.key, e.target.value)}
                    style={s.colorInput}
                    aria-label={f.label}
                  />
                  <div style={{ minWidth: 0 }}>
                    <span style={s.colorLabel}>{f.label}</span>
                    <span style={s.colorHint}>{f.hint}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Tipografía */}
          <div style={s.block}>
            <h4 style={s.blockTitle}>Tipografía</h4>
            <div style={s.fontRow}>
              <label style={s.selectField}>
                <span style={s.fieldLabel}>Títulos</span>
                <select
                  value={config.fonts.heading}
                  onChange={(e) => updateFont("heading", e.target.value)}
                  style={s.select}
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.name} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </label>
              <label style={s.selectField}>
                <span style={s.fieldLabel}>Cuerpo</span>
                <select
                  value={config.fonts.body}
                  onChange={(e) => updateFont("body", e.target.value)}
                  style={s.select}
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.name} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Estilo */}
          <div style={s.block}>
            <h4 style={s.blockTitle}>Estilo</h4>

            <span style={s.fieldLabel}>Radio de bordes</span>
            <div style={s.segmented}>
              {RADIUS_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => update({ radius: o.key })}
                  style={{ ...s.segBtn, ...(config.radius === o.key ? s.segBtnActive : {}) }}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <span style={{ ...s.fieldLabel, marginTop: 12 }}>Escala de texto</span>
            <div style={s.segmented}>
              {SCALE_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => update({ scale: o.key })}
                  style={{ ...s.segBtn, ...(config.scale === o.key ? s.segBtnActive : {}) }}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <span style={{ ...s.fieldLabel, marginTop: 12 }}>Densidad</span>
            <div style={s.segmented}>
              {DENSITY_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => update({ density: o.key })}
                  style={{ ...s.segBtn, ...(config.density === o.key ? s.segBtnActive : {}) }}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ─── Vista previa ─── */}
        <div style={s.previewWrap}>
          <span style={s.previewTag}>Vista previa</span>
          <div style={s.previewCard}>
            <h2 style={s.previewHeading}>Tu Restaurante</h2>
            <p style={s.previewText}>
              Así se verán los textos del cuerpo con la fuente y los colores
              elegidos. Este panel cambia en tiempo real.
            </p>
            <div style={s.previewBadges}>
              <span style={s.previewBadgePrimary}>Primario</span>
              <span style={s.previewBadgeSecondary}>Secundario</span>
              <span style={s.previewBadgeAccent}>Acento</span>
            </div>
            <div style={s.previewBtns}>
              <button style={s.previewBtnPrimary} type="button">Botón principal</button>
              <button style={s.previewBtnGhost} type="button">Secundario</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Styles (consumen las CSS vars para reflejar el tema en vivo) ───────────────
const s = {
  panel: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-lg)",
    boxShadow: "var(--shadow-md)",
    padding: 24,
    marginTop: 24,
  },
  head: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    flexWrap: "wrap",
    marginBottom: 20,
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, color: "var(--text)" },
  subtitle: { margin: "6px 0 0", color: "var(--text-muted)", fontSize: 13, maxWidth: 520, lineHeight: 1.5 },
  headActions: { display: "flex", gap: 10, flexShrink: 0 },
  btnGhost: {
    padding: "10px 16px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-strong)",
    background: "var(--surface)", color: "var(--text-soft)", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
  },
  btnPrimary: {
    padding: "10px 18px", borderRadius: "var(--radius-sm)", border: "none",
    background: "var(--primary)", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
  },
  grid: { display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr)", gap: 24, alignItems: "start" },
  controls: { display: "flex", flexDirection: "column", gap: 20, minWidth: 0 },
  block: { display: "flex", flexDirection: "column", gap: 10 },
  blockTitle: { margin: 0, fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)" },
  colorGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 },
  colorField: { display: "flex", alignItems: "center", gap: 10, padding: 8, border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", background: "var(--surface-soft)", cursor: "pointer" },
  colorInput: { width: 38, height: 38, border: "none", borderRadius: 8, background: "none", cursor: "pointer", padding: 0, flexShrink: 0 },
  colorLabel: { display: "block", fontSize: 13, fontWeight: 700, color: "var(--text)" },
  colorHint: { display: "block", fontSize: 11, color: "var(--text-muted)" },
  fontRow: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 },
  selectField: { display: "flex", flexDirection: "column", gap: 6, minWidth: 0 },
  fieldLabel: { fontSize: 12, fontWeight: 700, color: "var(--text-soft)" },
  select: {
    width: "100%", padding: "10px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-strong)",
    background: "var(--surface)", color: "var(--text)", fontSize: 14, fontFamily: "inherit", cursor: "pointer",
  },
  segmented: { display: "flex", flexWrap: "wrap", gap: 8 },
  segBtn: {
    padding: "8px 14px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-strong)",
    background: "var(--surface)", color: "var(--text-soft)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  },
  segBtnActive: { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff" },
  previewWrap: { position: "sticky", top: 16, minWidth: 0 },
  previewTag: { fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" },
  previewCard: {
    marginTop: 10, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: 20,
  },
  previewHeading: { margin: 0, fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700, color: "var(--text)" },
  previewText: { margin: "8px 0 16px", fontFamily: "var(--font-body)", color: "var(--text-muted)", fontSize: 14, lineHeight: 1.6 },
  previewBadges: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 },
  previewBadgePrimary: { padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: "var(--primary-soft)", color: "var(--primary-strong)" },
  previewBadgeSecondary: { padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: "var(--info-soft)", color: "var(--info)" },
  previewBadgeAccent: { padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: "var(--warning-soft)", color: "var(--warning)" },
  previewBtns: { display: "flex", gap: 10, flexWrap: "wrap" },
  previewBtnPrimary: { padding: "10px 18px", borderRadius: "var(--radius-md)", border: "none", background: "var(--primary)", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
  previewBtnGhost: { padding: "10px 18px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text)", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
};
