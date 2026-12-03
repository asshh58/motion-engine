/**
 * Curated Visual & Motion Style Presets
 * (Inspired by mg-styles-15, Lemo-Opuscar, cinetic, huashu-motion, and Rough.js).
 */

/**
 * @typedef {Object} StylePreset
 * @property {string} id
 * @property {string} label
 * @property {string} labelAr
 * @property {string} background
 * @property {string} [backgroundAccent]
 * @property {string} surface
 * @property {string} textPrimary
 * @property {string} textSecondary
 * @property {string} accent
 * @property {string} accentSecondary
 * @property {string} fontArabic
 * @property {string} fontLatin
 * @property {string} defaultEasing
 * @property {number} grain
 * @property {number} vignette
 * @property {boolean} grid
 * @property {string} [gridColor]
 * @property {boolean} [handDrawn]
 */

/** @type {Record<string, StylePreset>} */
export const STYLE_PRESETS = {
  "editorial-dark": {
    id: "editorial-dark",
    label: "Editorial Dark",
    labelAr: "تحريري داكن",
    background: "#0B0D12",
    backgroundAccent: "#181E2E",
    surface: "rgba(255, 255, 255, 0.06)",
    textPrimary: "#F5F2EB",
    textSecondary: "#9AA4B2",
    accent: "#E8B968",
    accentSecondary: "#6E8EFF",
    fontArabic: "'Geeza Pro', 'IBM Plex Sans Arabic', 'Cairo', 'Tajawal', sans-serif",
    fontLatin: "'Inter', 'SF Pro Display', system-ui, sans-serif",
    defaultEasing: "editorial",
    grain: 0.045,
    vignette: 0.42,
    grid: true,
    gridColor: "rgba(255, 255, 255, 0.04)",
  },
  "kinetic-arabic": {
    id: "kinetic-arabic",
    label: "Kinetic Arabic",
    labelAr: "تايبوغرافي عربي حركي",
    background: "#07090F",
    backgroundAccent: "#161032",
    surface: "rgba(255, 255, 255, 0.08)",
    textPrimary: "#FFFFFF",
    textSecondary: "#B4BCD0",
    accent: "#22E5A8",
    accentSecondary: "#FF5E7E",
    fontArabic: "'Geeza Pro', 'Cairo', 'IBM Plex Sans Arabic', sans-serif",
    fontLatin: "'Space Grotesk', 'SF Pro Display', sans-serif",
    defaultEasing: "snappy",
    grain: 0.03,
    vignette: 0.35,
    grid: true,
    gridColor: "rgba(34, 229, 168, 0.05)",
  },
  "product-launch": {
    id: "product-launch",
    label: "Product Launch",
    labelAr: "إطلاق منتج سينمائي",
    background: "#050608",
    backgroundAccent: "#12213A",
    surface: "rgba(255, 255, 255, 0.07)",
    textPrimary: "#F8FAFC",
    textSecondary: "#94A3B8",
    accent: "#38BDF8",
    accentSecondary: "#818CF8",
    fontArabic: "'Geeza Pro', 'IBM Plex Sans Arabic', sans-serif",
    fontLatin: "'SF Pro Display', 'Inter', sans-serif",
    defaultEasing: "easeOutExpo",
    grain: 0.025,
    vignette: 0.48,
    grid: false,
  },
  "bauhaus-geo": {
    id: "bauhaus-geo",
    label: "Bauhaus Geometric",
    labelAr: "باوهاوس هندسي",
    background: "#F4EFE6",
    backgroundAccent: "#EAE1D2",
    surface: "rgba(20, 20, 20, 0.06)",
    textPrimary: "#141414",
    textSecondary: "#4A4843",
    accent: "#E03C31",
    accentSecondary: "#1D4ED8",
    fontArabic: "'Geeza Pro', 'Cairo', sans-serif",
    fontLatin: "'Futura', 'Helvetica Neue', sans-serif",
    defaultEasing: "whip",
    grain: 0.035,
    vignette: 0.14,
    grid: true,
    gridColor: "rgba(20, 20, 20, 0.06)",
  },
  "sketch-paper": {
    id: "sketch-paper",
    label: "Sketch Paper",
    labelAr: "رسم يدوي ورقي",
    background: "#FBF8F1",
    backgroundAccent: "#F2ECE0",
    surface: "rgba(30, 41, 59, 0.05)",
    textPrimary: "#1E293B",
    textSecondary: "#64748B",
    accent: "#EA580C",
    accentSecondary: "#0D9488",
    fontArabic: "'Geeza Pro', 'Cairo', sans-serif",
    fontLatin: "'Comic Neue', 'Bradley Hand', cursive, sans-serif",
    defaultEasing: "springSnappy",
    grain: 0.04,
    vignette: 0.12,
    grid: true,
    gridColor: "rgba(100, 116, 139, 0.08)",
    handDrawn: true,
  },
  "neon-cyber": {
    id: "neon-cyber",
    label: "Neon Cyber HUD",
    labelAr: "سايبر نيون",
    background: "#04070D",
    backgroundAccent: "#0B1D2C",
    surface: "rgba(0, 240, 255, 0.07)",
    textPrimary: "#E6FFFF",
    textSecondary: "#7DD3FC",
    accent: "#00F0FF",
    accentSecondary: "#FF2A85",
    fontArabic: "'Geeza Pro', 'Cairo', sans-serif",
    fontLatin: "'JetBrains Mono', 'Menlo', monospace",
    defaultEasing: "snappy",
    grain: 0.05,
    vignette: 0.5,
    grid: true,
    gridColor: "rgba(0, 240, 255, 0.08)",
  },
};

/**
 * Resolve preset by id or merge custom overrides.
 * @param {string | Partial<StylePreset>} [presetInput]
 * @returns {StylePreset}
 */
export function resolvePreset(presetInput) {
  if (!presetInput) return STYLE_PRESETS["editorial-dark"];
  if (typeof presetInput === "string") {
    return STYLE_PRESETS[presetInput] ?? STYLE_PRESETS["editorial-dark"];
  }
  const base = STYLE_PRESETS[presetInput.id ?? "editorial-dark"] ?? STYLE_PRESETS["editorial-dark"];
  return { ...base, ...presetInput };
}
