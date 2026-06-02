---
name: motion-framer-pro
description: "Advanced micro-interactions, spring physics, page transitions, gestures, and smooth animations using Framer Motion in React."
---

# Framer Motion Pro - Animation & Gesture Intelligence

Best practices, animation curves, spring configurations, and performance guidelines for Framer Motion.

## Spring Presets
- **Gentle**: `{ type: "spring", stiffness: 120, damping: 14 }` (Best for cards, dropdowns)
- **Stiff**: `{ type: "spring", stiffness: 300, damping: 25 }` (Best for tab indicators, switch toggles)
- **Bouncy**: `{ type: "spring", stiffness: 400, damping: 15 }` (Playful modals, button presses)

## Page Transitions (Flicker-Free)
To avoid blank screens or page-load flickering:
1. Prefer direct `motion.div` key-based transitions over blocking `AnimatePresence mode="wait"` if layout height shifts are expected.
2. Keep enter duration <= 200ms and exit <= 120ms.

## Performance Checklist
- Use `transform` and `opacity` only (avoid animating `width`, `height`, `margin`, `top`, `left`).
- Use `layoutId` for smooth layout animations (like navigation indicators).
