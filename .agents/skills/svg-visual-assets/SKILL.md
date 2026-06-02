---
name: svg-visual-assets
description: "Modern SVG visual assets, vector icon design consistency, grid patterns, mesh gradients, and glassmorphism styling parameters."
---

# SVG Visual Assets - Vector Styling & Glyphs

Standard design tokens and inline decoration systems.

## Vector Icon Discipline
- Stroke width: Use exactly `1.8` or `2` for general icons, keep consistent across the app.
- Size tokens: `16` (inline info), `20` (sidebar/buttons), `24` (large grid features).
- Stroke-linecap: `round`, Stroke-linejoin: `round`.

## Background Patterns
Use lightweight, tileable SVGs instead of heavy background images:
- **Dot Matrix Grid**: `background-image: radial-gradient(rgba(255,255,255,0.05) 1px, transparent 0)`
- **Glowing Orbs**: absolute positioned divs with `filter: blur(80px)` and high-intensity neon colors.
