/**
 * themeConfig.js
 * Fuente de verdad de la personalización visual (Apariencia).
 *
 * Los valores por defecto reflejan EXACTAMENTE el index.css actual, de modo que
 * si un restaurante no tiene `theme_config`, la app se ve idéntica a hoy.
 *
 * La forma del JSON guardada en backend (restaurants.theme_config) es DEFAULT_THEME.
 */

export const DEFAULT_THEME = {
  colors: {
    primary: "#0D9488",     // --primary (botones, acentos)
    secondary: "#2563EB",   // --info (badges, énfasis secundario)
    accent: "#D97706",      // --warning (alertas, estados)
    bg: "#F2F5F8",          // --bg (lienzo)
    surface: "#FFFFFF",     // --surface (tarjetas)
    text: "#0F172A",        // --text (texto principal)
    textMuted: "#64748B",   // --text-muted (subtítulos)
  },
  fonts: {
    heading: "Outfit",      // --font-display
    body: "Manrope",        // --font-body
  },
  radius: "suave",          // cuadrado | suave | redondeado | pill
  scale: "normal",          // compacto | normal | grande
  density: "normal",        // compacta | normal | espaciada
};

/**
 * Catálogo de fuentes seleccionables. Incluye las 8 solicitadas + las dos por
 * defecto (Outfit, Manrope) para que sean elegibles. `serif` marca las de remate.
 */
export const FONT_OPTIONS = [
  { name: "Outfit", serif: false },
  { name: "Manrope", serif: false },
  { name: "Inter", serif: false },
  { name: "Poppins", serif: false },
  { name: "Lato", serif: false },
  { name: "Montserrat", serif: false },
  { name: "Raleway", serif: false },
  { name: "Oswald", serif: false },
  { name: "Playfair Display", serif: true },
  { name: "Merriweather", serif: true },
];

// Fuentes ya cargadas vía index.css (no requieren <link> dinámico)
export const PRELOADED_FONTS = new Set(["Outfit", "Manrope"]);

export const RADIUS_OPTIONS = [
  { key: "cuadrado", label: "Cuadrado", sm: "0px", md: "0px", lg: "0px" },
  { key: "suave", label: "Suave", sm: "8px", md: "12px", lg: "16px" },
  { key: "redondeado", label: "Redondeado", sm: "12px", md: "16px", lg: "20px" },
  { key: "pill", label: "Píldora", sm: "999px", md: "999px", lg: "999px" },
];

export const SCALE_OPTIONS = [
  { key: "compacto", label: "Compacto", fontSize: "15px" },
  { key: "normal", label: "Normal", fontSize: "16px" },
  { key: "grande", label: "Grande", fontSize: "18px" },
];

export const DENSITY_OPTIONS = [
  { key: "compacta", label: "Compacta", value: "0.85" },
  { key: "normal", label: "Normal", value: "1" },
  { key: "espaciada", label: "Espaciada", value: "1.15" },
];

/**
 * Combina una config parcial (la guardada) con los valores por defecto, de forma
 * segura ante campos faltantes o JSON inválido.
 */
export function mergeWithDefaults(partial) {
  const p = partial && typeof partial === "object" ? partial : {};
  return {
    colors: { ...DEFAULT_THEME.colors, ...(p.colors || {}) },
    fonts: { ...DEFAULT_THEME.fonts, ...(p.fonts || {}) },
    radius: p.radius || DEFAULT_THEME.radius,
    scale: p.scale || DEFAULT_THEME.scale,
    density: p.density || DEFAULT_THEME.density,
  };
}

/** Parsea el string JSON de theme_config de forma segura. Devuelve null si falla. */
export function parseThemeConfig(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
