import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { productsService } from "../../services/productsService";
import { IconPizza } from "./Icons";

/**
 * PizzaBuilderModal — Constructor de pizzas "estilo Rappi".
 *
 * Tres modos de armado:
 *   - "half"     Mitad y mitad : exactamente 2 sabores, uno por mitad.
 *   - "combined" Combinada     : 1 o más sabores MEZCLADOS por toda la pizza
 *                                (porciones intercaladas). 1 sabor = pizza entera.
 *   - "custom"   Personalizada : el cliente decide cuántas porciones lleva cada
 *                                sabor con +/- (la suma debe dar todas las porciones).
 *
 * El precio se muestra en vivo (espejo del backend) y el backend lo recalcula.
 * Los datos de sabores (foto, stock, product_id real) vienen RESUELTOS del
 * endpoint `/products/public/{rid}/pizza-options/{pid}` (Fase 1).
 *
 * CONTRATO (no cambiar — lo consumen PublicMenu y WaiterPortal):
 *   props        : { product, isOpen, onClose, onAddToCart }
 *   onAddToCart  : fn({ product, selectedFlavors, extras, finalPrice,
 *                       optionsSummary, selectedOptions })
 *   selectedOptions (JSON string): { flavors, extras, slice_assignments,
 *                       extras_assignments, total_slices }
 */

const SLICE_COLORS = [
  "#FF6B6B", "#FFA07A", "#FFD700", "#90EE90",
  "#87CEEB", "#DDA0DD", "#F08080", "#98FB98",
  "#ADD8E6", "#FFB6C1", "#FFDAB9", "#E6E6FA",
];

// Umbral para avisar "quedan pocas" (sabores con receta y stock bajo).
const LOW_STOCK_THRESHOLD = 5;

const formatCurrency = (val) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(val || 0);

// Reparte `total` porciones entre `n` sabores lo más parejo posible.
// Ej: (3, 8) -> [3, 3, 2]. Los sobrantes se asignan a los primeros sabores.
function sliceCountsFor(n, total) {
  if (n <= 0 || total <= 0) return [];
  const base = Math.floor(total / n);
  const rem = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

function isExtrasGroupName(name) {
  const n = (name || "").toLowerCase();
  return n === "adicionales" || n === "adicional" || n === "extras" || n.includes("borde");
}

// Fallback: si el endpoint de Fase 1 falla, reconstruimos la estructura desde
// modifiers_config (modo degradado: sin foto ni stock, todo disponible).
function buildFallbackOptions(product) {
  let cfg;
  try { cfg = JSON.parse(product.modifiers_config); }
  catch { return null; }
  if (!cfg || !cfg.flavor_groups) return null;
  return {
    product: {
      id: product.id,
      name: product.name,
      price: product.price,
      image_url: product.image_url,
      description: product.description,
      slice_count: cfg.slice_count || 8,
      free_flavors_count: cfg.free_flavors_count ?? 2,
      extra_flavor_price: cfg.extra_flavor_price || 0,
      max_flavors: cfg.max_flavors || 0,
      mix_logic: cfg.mix_logic || "highest_tier",
      promotions: cfg.promotions || [],
    },
    flavor_groups: (cfg.flavor_groups || []).map((g) => ({
      name: g.name || "",
      price_impact: g.price_impact || 0,
      is_extras: isExtrasGroupName(g.name),
      flavors: (g.flavors || []).map((fn, i) => ({
        // En modo degradado conservamos el product_id de la config (si existe)
        // para que el inventario siga descontando aunque falle el endpoint.
        name: fn, product_id: (g.product_ids || [])[i] ?? null,
        price: null, image_url: null,
        description: null, stock_disponible: null, tracks_inventory: false, available: true,
      })),
    })),
  };
}

// ── Pizza SVG ────────────────────────────────────────────────────────────────
function PizzaSVG({ sliceCount, sliceColors, size = 200 }) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const crustR = r + 6;

  const slices = Array.from({ length: sliceCount }, (_, i) => {
    const startAngle = (i / sliceCount) * 2 * Math.PI - Math.PI / 2;
    const endAngle = ((i + 1) / sliceCount) * 2 * Math.PI - Math.PI / 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const path = sliceCount === 1
      ? `M ${cx} ${cy} m -${r} 0 a ${r} ${r} 0 1 1 ${2 * r} 0 a ${r} ${r} 0 1 1 -${2 * r} 0`
      : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
    return { path, color: sliceColors[i] || "#F5E6C8" };
  });

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={crustR} fill="#D4A847" />
      <circle cx={cx} cy={cy} r={r} fill="#F5E6C8" />
      {slices.map((sl, i) => (
        <path key={i} d={sl.path} fill={sl.color} opacity={0.88} stroke="#fff" strokeWidth="1.5" />
      ))}
      {Array.from({ length: sliceCount }, (_, i) => {
        const angle = (i / sliceCount) * 2 * Math.PI - Math.PI / 2;
        return (
          <line key={`d-${i}`} x1={cx} y1={cy}
            x2={cx + r * Math.cos(angle)} y2={cy + r * Math.sin(angle)}
            stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
        );
      })}
      <circle cx={cx - r * 0.25} cy={cy - r * 0.25} r={r * 0.12} fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

// ── Avatar de un sabor (foto o inicial) ──────────────────────────────────────
function FlavorAvatar({ flavor, color }) {
  if (flavor.image_url) {
    return <img src={flavor.image_url} alt={flavor.name} style={s.flavorImg} />;
  }
  return (
    <div style={{ ...s.flavorImg, ...s.flavorImgPlaceholder, background: color || "#E2E8F0" }}>
      {(flavor.name || "?").charAt(0).toUpperCase()}
    </div>
  );
}

const MODES = [
  { id: "half", label: "Mitad y mitad" },
  { id: "combined", label: "Combinada" },
  { id: "custom", label: "Personalizada" },
];

// ─────────────────────────────────────────────────────────────────────────────
export default function PizzaBuilderModal({ product, isOpen, onClose, onAddToCart }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("combined");
  const [selectedFlavors, setSelectedFlavors] = useState([]); // modos half/combined
  const [customCounts, setCustomCounts] = useState({});       // modo custom: {nombre: porciones}
  const [customOrder, setCustomOrder] = useState([]);         // orden estable de colores en custom
  const [selectedExtras, setSelectedExtras] = useState([]);

  // Cargar opciones resueltas (foto + stock + product_id) al abrir.
  useEffect(() => {
    if (!isOpen || !product?.id) return;
    let cancelled = false;
    setLoading(true);
    setData(null);
    setMode("combined");
    setSelectedFlavors([]);
    setCustomCounts({});
    setCustomOrder([]);
    setSelectedExtras([]);

    productsService
      .getPizzaOptionsPublic(product.restaurant_id, product.id)
      .then((res) => { if (!cancelled) setData(res); })
      .catch(() => { if (!cancelled) setData(buildFallbackOptions(product)); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [isOpen, product]);

  const cfg = data?.product;
  const sliceCount = cfg?.slice_count || 8;
  const freeFlavors = cfg?.free_flavors_count ?? 2;
  const extraFlavorPrice = cfg?.extra_flavor_price || 0;
  const maxFlavorsCfg = cfg?.max_flavors || 0; // 0 = sin límite
  const mixLogic = cfg?.mix_logic || "highest_tier";
  const promotions = useMemo(() => cfg?.promotions || [], [cfg]);

  // Grupos enriquecidos: cada sabor lleva su groupIndex/priceImpact/groupName
  // (groupIndex preserva el orden original — lo usa la lógica legacy de precio).
  const enrichedGroups = useMemo(() => (data?.flavor_groups || []).map((g, gi) => ({
    ...g,
    groupIndex: gi,
    flavors: (g.flavors || []).map((f) => ({
      ...f, priceImpact: g.price_impact || 0, groupName: g.name || "", groupIndex: gi,
    })),
  })), [data]);

  const mainGroups = useMemo(() => enrichedGroups.filter((g) => !g.is_extras), [enrichedGroups]);
  const extrasGroup = useMemo(() => enrichedGroups.find((g) => g.is_extras), [enrichedGroups]);

  const flavorByName = useMemo(() => {
    const map = {};
    mainGroups.forEach((g) => g.flavors.forEach((f) => { map[f.name] = f; }));
    return map;
  }, [mainGroups]);

  // Cuántos sabores DISTINTOS se permiten (combinada/personalizada).
  const maxSelectable = useMemo(() => {
    const cap = maxFlavorsCfg > 0 ? Math.min(maxFlavorsCfg, sliceCount) : sliceCount;
    return Math.max(1, cap);
  }, [maxFlavorsCfg, sliceCount]);

  const maxForMode = mode === "half" ? 2 : maxSelectable;
  const totalCustom = useMemo(
    () => Object.values(customCounts).reduce((a, b) => a + b, 0),
    [customCounts]
  );

  // Sabores DISTINTOS usados (según el modo) — base para precio y reparto.
  const usedFlavorObjs = useMemo(() => {
    if (mode === "custom") {
      return customOrder.filter((n) => (customCounts[n] || 0) > 0).map((n) => flavorByName[n]).filter(Boolean);
    }
    return selectedFlavors;
  }, [mode, customOrder, customCounts, flavorByName, selectedFlavors]);

  // Reparto de porciones por sabor (con color asignado por posición).
  const distribution = useMemo(() => {
    const objs = usedFlavorObjs;
    if (objs.length === 0) return [];
    let counts;
    if (mode === "custom") {
      counts = objs.map((f) => customCounts[f.name] || 0);
    } else if (mode === "half" && objs.length === 2) {
      const first = Math.ceil(sliceCount / 2);
      counts = [first, sliceCount - first];
    } else {
      counts = sliceCountsFor(objs.length, sliceCount);
    }
    return objs.map((f, i) => ({
      flavor: { ...f, color: SLICE_COLORS[i % SLICE_COLORS.length] },
      slices: counts[i] || 0,
    }));
  }, [mode, usedFlavorObjs, customCounts, sliceCount]);

  const coloredSelected = useMemo(() => distribution.map((d) => d.flavor), [distribution]);

  // Colores por porción para la pizza visual.
  //  - combinada: porciones INTERCALADAS (round-robin) -> "juntos en toda la pizza".
  //  - mitad/personalizada: bloques contiguos.
  const sliceColors = useMemo(() => {
    const out = {};
    const n = distribution.length;
    if (n === 0) return out;
    if (mode === "combined") {
      for (let i = 0; i < sliceCount; i++) out[i] = distribution[i % n].flavor.color;
    } else {
      let idx = 0;
      distribution.forEach((d) => { for (let k = 0; k < d.slices; k++) out[idx++] = d.flavor.color; });
    }
    return out;
  }, [mode, distribution, sliceCount]);

  // ── Precio en vivo (espejo de pricing_engine.compute_pizza_price) ───────────
  const finalPrice = useMemo(() => {
    if (!cfg) return product?.price || 0;
    let base = cfg.price || 0;
    const flavorObjs = usedFlavorObjs;

    if (promotions.length > 0) {
      let impact = Math.max(0, ...flavorObjs.map((f) => f.priceImpact || 0));
      const impactByGroup = {};
      enrichedGroups.forEach((g) => { impactByGroup[g.name || ""] = g.price_impact || 0; });
      promotions.forEach((promo) => {
        const minCount = parseInt(promo.min_count, 10) || 2;
        const cnt = flavorObjs.filter((f) => f.groupName === promo.group).length;
        if (promo.group && promo.charge_as && cnt >= minCount &&
            Object.prototype.hasOwnProperty.call(impactByGroup, promo.charge_as)) {
          impact = Math.max(impact, impactByGroup[promo.charge_as]);
        }
      });
      base += impact;
    } else if (mixLogic === "special_to_additional_promotion") {
      const specialCount = flavorObjs.filter((f) => f.groupIndex === 1).length;
      const adicionalCount = flavorObjs.filter((f) => f.groupIndex === 2).length;
      if (adicionalCount > 0) base += enrichedGroups[2]?.price_impact || 0;
      else if (specialCount >= 2) base += enrichedGroups[2]?.price_impact || 0;
      else if (specialCount === 1) base += enrichedGroups[1]?.price_impact || 0;
    } else {
      base += Math.max(0, ...flavorObjs.map((f) => f.priceImpact || 0));
    }

    const extraFlavorCount = Math.max(0, flavorObjs.length - freeFlavors);
    base += extraFlavorCount * extraFlavorPrice;
    base += selectedExtras.reduce((acc, e) => acc + (e.priceImpact || 0), 0);
    return base;
  }, [cfg, product, usedFlavorObjs, selectedExtras, promotions, enrichedGroups, mixLogic, freeFlavors, extraFlavorPrice]);

  // ── Interacción ─────────────────────────────────────────────────────────────
  const changeMode = (m) => {
    setMode(m);
    setSelectedFlavors([]);
    setCustomCounts({});
    setCustomOrder([]);
  };

  const toggleFlavor = (flavor) => {
    if (!flavor.available) return;
    setSelectedFlavors((prev) => {
      const exists = prev.find((x) => x.name === flavor.name);
      if (exists) return prev.filter((x) => x.name !== flavor.name);
      if (prev.length >= maxForMode) return prev; // a tope: ignorar
      return [...prev, flavor];
    });
  };

  const incCustom = (flavor) => {
    if (!flavor.available) return;
    if (totalCustom >= sliceCount) return; // ya no quedan porciones
    const cur = customCounts[flavor.name] || 0;
    const distinct = Object.values(customCounts).filter((v) => v > 0).length;
    if (cur === 0 && distinct >= maxSelectable) return; // a tope de sabores distintos
    if (cur === 0 && !customOrder.includes(flavor.name)) setCustomOrder([...customOrder, flavor.name]);
    setCustomCounts({ ...customCounts, [flavor.name]: cur + 1 });
  };

  const decCustom = (flavor) => {
    const cur = customCounts[flavor.name] || 0;
    if (cur <= 0) return;
    setCustomCounts({ ...customCounts, [flavor.name]: cur - 1 });
  };

  const toggleExtra = (extra) => {
    setSelectedExtras((prev) =>
      prev.find((e) => e.name === extra.name)
        ? prev.filter((e) => e.name !== extra.name)
        : [...prev, extra]
    );
  };

  const isComplete = useMemo(() => {
    if (mode === "half") return selectedFlavors.length === 2;
    if (mode === "combined") return selectedFlavors.length >= 1;
    return totalCustom === sliceCount && usedFlavorObjs.length >= 1; // custom
  }, [mode, selectedFlavors, totalCustom, sliceCount, usedFlavorObjs]);

  const handleAdd = () => {
    if (!isComplete) return;

    // slice_assignments: { sabor: { product_id, slice_count } } — para inventario.
    const sliceAssignments = {};
    distribution.forEach((d) => {
      sliceAssignments[d.flavor.name] = { product_id: d.flavor.product_id, slice_count: d.slices };
    });

    const extrasAssignments = {};
    selectedExtras.forEach((e) => {
      if (e.product_id) extrasAssignments[e.name] = { product_id: e.product_id };
    });

    const flavorNames = distribution.map((d) => d.flavor.name);
    const usedExtras = selectedExtras.map((e) => e.name);

    const selectedOptions = JSON.stringify({
      flavors: flavorNames,
      extras: usedExtras,
      slice_assignments: sliceAssignments,
      extras_assignments: extrasAssignments,
      total_slices: sliceCount,
    });

    let flavorText;
    if (mode === "half") {
      flavorText = `Mitad y Mitad (${flavorNames.join(", ")})`;
    } else if (mode === "custom") {
      flavorText = `Personalizada (${distribution.map((d) => `${d.flavor.name} ${d.slices}/${sliceCount}`).join(", ")})`;
    } else {
      flavorText = flavorNames.length === 1 ? `Sabor: ${flavorNames[0]}` : `Combinada (${flavorNames.join(", ")})`;
    }

    const optionsSummary = [
      flavorText,
      usedExtras.length > 0 ? `Extras: ${usedExtras.join(", ")}` : null,
    ].filter(Boolean).join(" | ");

    onAddToCart({
      product,
      selectedFlavors: flavorNames,
      extras: usedExtras,
      finalPrice,
      optionsSummary,
      selectedOptions,
    });
    onClose();
  };

  // Texto de ayuda según el modo / progreso.
  const hint = useMemo(() => {
    if (mode === "half") {
      const falta = 2 - selectedFlavors.length;
      return falta > 0 ? `Elige ${falta} sabor(es) para las mitades` : null;
    }
    if (mode === "combined") {
      return selectedFlavors.length < 1 ? "Elige al menos un sabor" : null;
    }
    const falta = sliceCount - totalCustom;
    return falta > 0 ? `Asigna ${falta} porción(es) más` : null;
  }, [mode, selectedFlavors, totalCustom, sliceCount]);

  // Contador del paso 2 según el modo.
  const stepCounter = useMemo(() => {
    if (mode === "half") return `${selectedFlavors.length} de 2`;
    if (mode === "combined") return `${selectedFlavors.length} sabor(es)`;
    return `${totalCustom} de ${sliceCount} porciones`;
  }, [mode, selectedFlavors, totalCustom, sliceCount]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div style={s.backdrop} onClick={onClose}>
        <motion.div
          style={s.sheet}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 26, stiffness: 240 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Hero con foto de la pizza */}
          <div style={s.hero}>
            {(cfg?.image_url || product?.image_url) ? (
              <img src={cfg?.image_url || product?.image_url} alt={product?.name} style={s.heroImg} />
            ) : (
              <div style={{ ...s.heroImg, ...s.heroPlaceholder }}><IconPizza size={42} /></div>
            )}
            <div style={s.heroOverlay} />
            <button style={s.closeBtn} onClick={onClose}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <div style={s.heroText}>
              <h2 style={s.title}>Arma tu {product?.name}</h2>
              <p style={s.subtitle}>{sliceCount} porciones · desde {formatCurrency(cfg?.price ?? product?.price)}</p>
            </div>
          </div>

          <div style={s.body}>
            {loading && <div style={s.loading}>Cargando sabores…</div>}

            {!loading && data && (
              <>
                {/* Paso 1 — Estilo de la pizza */}
                <section style={s.section}>
                  <h3 style={s.stepTitle}><span style={s.stepNum}>1</span> ¿Cómo la quieres?</h3>
                  <div style={s.countRow}>
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        style={{ ...s.countChip, ...(mode === m.id ? s.countChipActive : {}) }}
                        onClick={() => changeMode(m.id)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <p style={s.modeHelp}>
                    {mode === "half" && "Dos sabores, uno en cada mitad."}
                    {mode === "combined" && "Tus sabores mezclados por toda la pizza (uno solo = pizza entera)."}
                    {mode === "custom" && "Tú decides cuántas porciones lleva cada sabor."}
                  </p>
                </section>

                {/* Pizza visual */}
                <div style={s.pizzaWrapper}>
                  <PizzaSVG sliceCount={sliceCount} sliceColors={sliceColors} />
                  {coloredSelected.length > 0 && (
                    <div style={s.legend}>
                      <AnimatePresence>
                        {distribution.map((d) => (
                          <motion.div
                            key={d.flavor.name}
                            layout
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.18 }}
                            style={s.legendItem}
                          >
                            <span style={{ ...s.legendDot, background: d.flavor.color }} />
                            <span style={s.legendLabel}>
                              {d.flavor.name}
                              {mode === "custom" && ` · ${d.slices}/${sliceCount}`}
                            </span>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {/* Paso 2 — Elige los sabores */}
                <section style={s.section}>
                  <h3 style={s.stepTitle}>
                    <span style={s.stepNum}>2</span> Elige tus sabores
                    <span style={s.counter}>{stepCounter}</span>
                  </h3>

                  {mainGroups.map((group) => (
                    <div key={group.groupIndex} style={s.group}>
                      <div style={s.groupHeader}>
                        <span style={s.groupName}>{group.name}</span>
                        {group.price_impact > 0 && (
                          <span style={s.groupPrice}>+{formatCurrency(group.price_impact)}</span>
                        )}
                      </div>
                      <div style={s.flavorList}>
                        {group.flavors.map((flavor) => {
                          const soldOut = !flavor.available;
                          const lowStock = !soldOut && flavor.tracks_inventory &&
                            flavor.stock_disponible > 0 && flavor.stock_disponible <= LOW_STOCK_THRESHOLD;
                          const count = customCounts[flavor.name] || 0;
                          const selected = mode === "custom"
                            ? count > 0
                            : selectedFlavors.some((x) => x.name === flavor.name);
                          const selColor = coloredSelected.find((x) => x.name === flavor.name)?.color;
                          return (
                            <motion.div
                              key={flavor.name}
                              whileTap={mode === "custom" || soldOut ? undefined : { scale: 0.97 }}
                              onClick={mode === "custom" ? undefined : () => toggleFlavor(flavor)}
                              style={{
                                ...s.flavorCard,
                                ...(selected ? s.flavorCardActive : {}),
                                ...(soldOut ? s.flavorCardSoldOut : {}),
                                cursor: mode === "custom" || soldOut ? "default" : "pointer",
                              }}
                            >
                              <FlavorAvatar flavor={flavor} color={selColor} />
                              <div style={s.flavorInfo}>
                                <span style={s.flavorName}>{flavor.name}</span>
                                {flavor.description && (
                                  <span style={s.flavorDesc}>{flavor.description}</span>
                                )}
                                {soldOut && <span style={s.soldOutTag}>Agotado</span>}
                                {lowStock && <span style={s.lowStockTag}>Quedan pocas</span>}
                              </div>

                              {mode === "custom" ? (
                                <div style={s.stepper} onClick={(e) => e.stopPropagation()}>
                                  <button type="button" style={s.stepBtn} disabled={count <= 0}
                                    onClick={() => decCustom(flavor)}>−</button>
                                  <span style={s.stepVal}>{count}</span>
                                  <button type="button" style={s.stepBtn} disabled={soldOut || totalCustom >= sliceCount}
                                    onClick={() => incCustom(flavor)}>+</button>
                                </div>
                              ) : (
                                <span style={{ ...s.checkDot, ...(selected ? s.checkDotOn : {}) }}>
                                  {selected && (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M20 6L9 17l-5-5" />
                                    </svg>
                                  )}
                                </span>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Paso 3 — Extras / borde */}
                {extrasGroup && extrasGroup.flavors.length > 0 && (
                  <section style={s.section}>
                    <h3 style={s.stepTitle}>
                      <span style={s.stepNum}>3</span> {extrasGroup.name}
                      {extrasGroup.price_impact > 0 && (
                        <span style={s.counter}>+{formatCurrency(extrasGroup.price_impact)} c/u</span>
                      )}
                    </h3>
                    <div style={s.flavorList}>
                      {extrasGroup.flavors.map((extra) => {
                        const selected = selectedExtras.some((e) => e.name === extra.name);
                        const soldOut = !extra.available;
                        return (
                          <button
                            key={extra.name}
                            type="button"
                            disabled={soldOut}
                            onClick={() => toggleExtra(extra)}
                            style={{
                              ...s.extraChip,
                              ...(selected ? s.extraChipActive : {}),
                              ...(soldOut ? s.flavorCardSoldOut : {}),
                            }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              {selected ? <path d="M20 6L9 17l-5-5" /> : <path d="M12 5v14M5 12h14" />}
                            </svg>
                            <span>{extra.name}{soldOut ? " (agotado)" : ""}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}

            {!loading && !data && (
              <div style={s.loading}>No se pudieron cargar los sabores.</div>
            )}
          </div>

          {/* Footer */}
          <div style={s.footer}>
            {data && !isComplete && hint && <p style={s.hint}>{hint}</p>}
            <motion.button
              whileHover={{ scale: isComplete ? 1.01 : 1 }}
              whileTap={{ scale: isComplete ? 0.98 : 1 }}
              style={{ ...s.addBtn, opacity: isComplete ? 1 : 0.5 }}
              onClick={handleAdd}
              disabled={!isComplete}
            >
              <span>Añadir al carrito — </span>
              <motion.span
                key={finalPrice}
                initial={{ opacity: 0.5, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                style={{ display: "inline-block" }}
              >
                {formatCurrency(finalPrice)}
              </motion.span>
            </motion.button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// ── Estilos ────────────────────────────────────────────────────────────────────
const s = {
  backdrop: { position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)", zIndex: 3000, display: "flex", alignItems: "flex-end" },
  sheet: { width: "100%", maxWidth: "520px", margin: "0 auto", backgroundColor: "#fff", borderRadius: "28px 28px 0 0", maxHeight: "94vh", display: "flex", flexDirection: "column", boxShadow: "0 -20px 60px rgba(0,0,0,0.3)", overflow: "hidden" },

  hero: { position: "relative", height: 150, flexShrink: 0, background: "#0B132B" },
  heroImg: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
  heroPlaceholder: { display: "flex", alignItems: "center", justifyContent: "center", fontSize: 54 },
  heroOverlay: { position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.75) 100%)" },
  heroText: { position: "absolute", left: 20, bottom: 14, right: 20 },
  title: { margin: 0, fontSize: 21, fontWeight: 800, color: "#fff" },
  subtitle: { margin: "4px 0 0", fontSize: 13, color: "rgba(255,255,255,0.9)", fontWeight: 600 },
  closeBtn: { position: "absolute", top: 12, right: 12, background: "rgba(255,255,255,0.9)", border: "none", borderRadius: 10, width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#0B132B" },

  body: { flex: 1, overflowY: "auto", padding: "16px 20px" },
  loading: { padding: "40px 0", textAlign: "center", color: "#64748B", fontWeight: 600, fontSize: 14 },

  section: { marginBottom: 20 },
  stepTitle: { display: "flex", alignItems: "center", gap: 8, margin: "0 0 12px", fontSize: 15, fontWeight: 800, color: "#0B132B" },
  stepNum: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, borderRadius: "50%", background: "#0B132B", color: "#fff", fontSize: 12, fontWeight: 800 },
  counter: { marginLeft: "auto", fontSize: 12, fontWeight: 700, color: "#0D9488", background: "rgba(13,148,136,0.1)", padding: "2px 10px", borderRadius: 20 },
  modeHelp: { margin: "10px 0 0", fontSize: 12.5, color: "#64748B", fontWeight: 500, lineHeight: 1.4 },

  countRow: { display: "flex", gap: 8, flexWrap: "wrap" },
  countChip: { flex: "1 1 auto", minWidth: 96, padding: "12px 8px", borderRadius: 12, border: "1.5px solid #E2E8F0", background: "#F8FAFC", fontSize: 13, fontWeight: 700, color: "#64748B", cursor: "pointer", fontFamily: "inherit" },
  countChipActive: { background: "#0B132B", border: "1.5px solid #0B132B", color: "#fff" },

  pizzaWrapper: { display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 16 },
  legend: { display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center", marginTop: 8 },
  legendItem: { display: "flex", alignItems: "center", gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: "50%" },
  legendLabel: { fontSize: 12, fontWeight: 600, color: "#475569" },

  group: { marginBottom: 14 },
  groupHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  groupName: { fontSize: 12, fontWeight: 800, color: "#0B132B", textTransform: "uppercase", letterSpacing: "0.04em" },
  groupPrice: { fontSize: 12, fontWeight: 700, color: "#0D9488", background: "rgba(13,148,136,0.1)", padding: "2px 8px", borderRadius: 20 },

  flavorList: { display: "flex", flexDirection: "column", gap: 8 },
  flavorCard: { display: "flex", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, border: "1.5px solid #E2E8F0", background: "#fff", textAlign: "left", fontFamily: "inherit", width: "100%" },
  flavorCardActive: { border: "1.5px solid #0D9488", background: "rgba(13,148,136,0.05)" },
  flavorCardSoldOut: { opacity: 0.5, cursor: "not-allowed", filter: "grayscale(1)" },
  flavorImg: { width: 48, height: 48, borderRadius: 10, objectFit: "cover", flexShrink: 0 },
  flavorImgPlaceholder: { display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 18 },
  flavorInfo: { flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 },
  flavorName: { fontSize: 14, fontWeight: 700, color: "#0B132B" },
  flavorDesc: { fontSize: 12, color: "#64748B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  soldOutTag: { fontSize: 11, fontWeight: 800, color: "#DC2626", textTransform: "uppercase" },
  lowStockTag: { fontSize: 11, fontWeight: 700, color: "#D97706" },
  checkDot: { width: 22, height: 22, borderRadius: "50%", border: "2px solid #CBD5E1", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" },
  checkDotOn: { background: "#0D9488", border: "2px solid #0D9488" },
  stepper: { display: "flex", alignItems: "center", gap: 10, background: "#F1F5F9", borderRadius: 10, padding: "4px 10px", flexShrink: 0 },
  stepBtn: { border: "none", background: "none", fontSize: 18, fontWeight: 900, cursor: "pointer", color: "#0B132B", padding: "0 2px", lineHeight: 1 },
  stepVal: { fontSize: 15, fontWeight: 800, minWidth: 18, textAlign: "center", color: "#0B132B" },

  extraChip: { display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 50, border: "1.5px solid #E2E8F0", background: "#fff", fontSize: 13, fontWeight: 600, color: "#334155", cursor: "pointer", fontFamily: "inherit" },
  extraChipActive: { border: "1.5px solid #0D9488", background: "rgba(13,148,136,0.08)", color: "#0D9488" },

  footer: { padding: "12px 20px 20px", borderTop: "1px solid #E2E8F0", flexShrink: 0 },
  hint: { margin: "0 0 8px", fontSize: 12, color: "#F59E0B", fontWeight: 600, textAlign: "center" },
  addBtn: { width: "100%", padding: 15, borderRadius: 14, border: "none", background: "linear-gradient(135deg, #0B132B 0%, #1A2544 100%)", color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer", boxShadow: "0 6px 20px rgba(11,19,43,0.2)", fontFamily: "inherit" },
};
