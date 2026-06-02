---
name: tailwind-shadcn-templates
description: "Premium UI components, Radix accessibility patterns, multi-select forms, responsive tables, and dialog mockups using TailwindCSS."
---

# Tailwind & Shadcn Templates - Components Library

Guidelines and accessible layout structures for forms, modals, tables, and dashboards.

## Premium Form Inputs
Always wrap fields in functional containers:
- **Floating Labels**: High contrast focus rings (`ring-2 ring-primary`).
- **Validation**: Error message placed directly below the field with a subtle slide-in animation.

## Accessible Modals (Radix UI equivalent)
- Scrim / Overlay opacity at 50% to 60% black.
- Close button (`Esc` key support, click outside, visible '✕' icon).
- Auto-focus first input or main CTA on mount.
