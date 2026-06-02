---
name: web-vitals-performance
description: "React optimization patterns, virtualized lists, preventing layout shifts, debounce/throttle, and reducing component re-renders."
---

# Web Vitals & Performance - Optimization Guidelines

Ensuring smooth rendering, rapid TTI (Time to Interactive), and zero layout shifts.

## React Rendering Efficiency
- **React.memo**: Memoize list items and heavy cards that receive identical props.
- **useMemo / useCallback**: Wrap custom sort/filter calculations and event handlers passed to animated/interactive sub-components.

## Virtualization & Lazy Loading
- Use virtualized lists for rendering datasets larger than 50 elements (e.g. detailed sales history or ingredient entries).
- Lazy load tabs or secondary page views (like the Restock log) to reduce the initial load times.
