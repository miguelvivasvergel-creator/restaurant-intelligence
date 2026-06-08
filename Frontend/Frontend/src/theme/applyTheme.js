/**
 * applyTheme.js
 * Inyecta la configuración de Apariencia en las CSS custom properties del :root.
 *
 * Principio (regla #7 del prompt): las variables se inyectan UNA vez por cambio,
 * no en cada render. Toda la app ya consume var(--primary), var(--font-display),
 * var(--radius-*), etc., así que con setProperty se propaga automáticamente.
 *
 * Reglas de seguridad:
 * - Si no hay config → defaults idénticos al index.css (no cambia nada).
 * - JSON inválido → se ignora y se usan defaults.
 */
import {
  mergeWithDefaults,
  parseThemeConfig,
  PRELOADED_FONTS,
  RADIUS_OPTIONS,
  SCALE_OPTIONS,
  DENSITY_OPTIONS,
} from "./themeConfig";

const CACHE_KEY = "rivelis_theme";
const _loadedFonts = new Set(PRELOADED_FONTS);

// ── Helpers de color ──────────────────────────────────────────────────────────
function _normalizeHex(hex) {
  if (typeof hex !== "string") return null;
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return h;
}

function hexToRgb(hex) {
  const h = _normalizeHex(hex);
  if (!h) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function hexToRgba(hex, alpha) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/** Oscurece un color hex un porcentaje (0..1) para estados hover/strong. */
export function darken(hex, amount) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 - amount))));
  const toHex = (v) => f(v).toString(16).padStart(2, "0");
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

// ── Carga dinámica de Google Fonts ────────────────────────────────────────────
function loadGoogleFont(name) {
  if (!name || _loadedFonts.has(name)) return;
  _loadedFonts.add(name);
  const family = name.replace(/ /g, "+");
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@400;500;600;700&display=swap`;
  link.setAttribute("data-rivelis-font", name);
  document.head.appendChild(link);
}

// ── Aplicación del tema ───────────────────────────────────────────────────────
/**
 * Aplica la configuración (parcial u objeto completo) a las variables CSS.
 * Acepta tanto el string JSON de backend como un objeto ya parseado.
 */
export function applyTheme(config) {
  const parsed = typeof config === "string" ? parseThemeConfig(config) : config;
  const t = mergeWithDefaults(parsed);
  const root = document.documentElement.style;

  // Colores principales (y derivados de hover/soft)
  root.setProperty("--primary", t.colors.primary);
  root.setProperty("--primary-strong", darken(t.colors.primary, 0.08));
  root.setProperty("--primary-hover", darken(t.colors.primary, 0.14));
  root.setProperty("--primary-soft", hexToRgba(t.colors.primary, 0.1));

  root.setProperty("--info", t.colors.secondary);
  root.setProperty("--info-soft", hexToRgba(t.colors.secondary, 0.1));

  root.setProperty("--warning", t.colors.accent);
  root.setProperty("--warning-soft", hexToRgba(t.colors.accent, 0.12));

  root.setProperty("--bg", t.colors.bg);
  root.setProperty("--surface", t.colors.surface);
  root.setProperty("--text", t.colors.text);
  root.setProperty("--text-muted", t.colors.textMuted);

  // Fuentes (cargar dinámicamente si no están precargadas)
  loadGoogleFont(t.fonts.heading);
  loadGoogleFont(t.fonts.body);
  root.setProperty("--font-display", `"${t.fonts.heading}", system-ui, sans-serif`);
  root.setProperty("--font-body", `"${t.fonts.body}", system-ui, sans-serif`);

  // Radio de bordes
  const r = RADIUS_OPTIONS.find((o) => o.key === t.radius) || RADIUS_OPTIONS[1];
  root.setProperty("--radius-sm", r.sm);
  root.setProperty("--radius-md", r.md);
  root.setProperty("--radius-lg", r.lg);

  // Escala tipográfica (afecta tamaños rem y media queries de body)
  const sc = SCALE_OPTIONS.find((o) => o.key === t.scale) || SCALE_OPTIONS[1];
  document.documentElement.style.fontSize = sc.fontSize;

  // Densidad (variable disponible para componentes que la consuman)
  const d = DENSITY_OPTIONS.find((o) => o.key === t.density) || DENSITY_OPTIONS[1];
  root.setProperty("--density", d.value);
}

/** Guarda la config en localStorage para aplicarla sin parpadeo en la próxima carga. */
export function cacheTheme(config) {
  try {
    const raw = typeof config === "string" ? config : JSON.stringify(config);
    localStorage.setItem(CACHE_KEY, raw);
  } catch {
    /* ignore */
  }
}

/** Aplica de inmediato el tema cacheado (llamar al arrancar, antes del fetch). */
export function applyCachedTheme() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) applyTheme(raw);
  } catch {
    /* ignore */
  }
}

/** Restaura el tema por defecto (limpia overrides y caché). */
export function resetTheme() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
  applyTheme(null);
}
