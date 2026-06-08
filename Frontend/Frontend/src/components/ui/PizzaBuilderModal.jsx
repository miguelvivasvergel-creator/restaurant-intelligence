import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * PizzaBuilderModal
 * Muestra una pizza SVG interactiva dividida en N porciones.
 * El cliente elige un modo (entera, mitad-mitad, personalizada) y
 * pinta las porciones de la pizza seleccionando sabores.
 *
 * Props:
 *   product       – { id, name, price, modifiers_config (JSON string) }
 *   onClose       – fn()
 *   onAddToCart   – fn({ product, selectedFlavors, extras, finalPrice, optionsSummary })
 *   isOpen        – bool
 */

const SLICE_COLORS = [
  "#FF6B6B", "#FFA07A", "#FFD700", "#90EE90",
  "#87CEEB", "#DDA0DD", "#F08080", "#98FB98",
  "#ADD8E6", "#FFB6C1", "#FFDAB9", "#E6E6FA",
];

// ── Pizza SVG Generator ─────────────────────────────────────────────────────
function PizzaSVG({ sliceCount, sliceAssignments, size = 220 }) {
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
    const largeArc = sliceCount === 1 ? 1 : 0;
    const path = sliceCount === 1
      ? `M ${cx} ${cy} m -${r} 0 a ${r} ${r} 0 1 1 ${2 * r} 0 a ${r} ${r} 0 1 1 -${2 * r} 0`
      : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    return { path, color: sliceAssignments[i] || "#F5E6C8" };
  });

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {/* Crust */}
      <circle cx={cx} cy={cy} r={crustR} fill="#D4A847" />
      {/* Base */}
      <circle cx={cx} cy={cy} r={r} fill="#F5E6C8" />
      {/* Slices */}
      {slices.map((s, i) => (
        <path key={i} d={s.path} fill={s.color} opacity={0.88}
          stroke="#fff" strokeWidth="1.5" />
      ))}
      {/* Dividers */}
      {Array.from({ length: sliceCount }, (_, i) => {
        const angle = (i / sliceCount) * 2 * Math.PI - Math.PI / 2;
        return (
          <line
            key={`div-${i}`}
            x1={cx} y1={cy}
            x2={cx + r * Math.cos(angle)}
            y2={cy + r * Math.sin(angle)}
            stroke="rgba(255,255,255,0.5)" strokeWidth="1"
          />
        );
      })}
      {/* Shine */}
      <circle cx={cx - r * 0.25} cy={cy - r * 0.25} r={r * 0.12}
        fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

const formatCurrency = (val) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(val || 0);

export default function PizzaBuilderModal({ product, isOpen, onClose, onAddToCart }) {
  const config = useMemo(() => {
    if (!product?.modifiers_config) return null;
    try { return JSON.parse(product.modifiers_config); }
    catch { return null; }
  }, [product]);

  const sliceCount = config?.slice_count || 8;
  const freeFlavors = config?.free_flavors_count ?? 2;
  const flavorGroups = config?.flavor_groups || [];
  const extraFlavorPrice = config?.extra_flavor_price || 0;
  const mixLogic = config?.mix_logic || "highest_tier";
  const promotions = config?.promotions || [];
  const maxFlavors = config?.max_flavors || 0; // 0 = sin límite

  // mode: "whole" | "half" | "custom"
  const [mode, setMode] = useState("half");
  // sliceAssignments: { sliceIndex: { name, color, groupIndex } }
  const [sliceAssignments, setSliceAssignments] = useState({});
  // selectedExtras: array of { name, price_impact }
  const [selectedExtras, setSelectedExtras] = useState([]);
  // activeFlavor: { name, color, groupIndex } | null — flavor being "painted"
  const [activeFlavor, setActiveFlavor] = useState(null);
  // For custom mode, track count selector per flavor
  const [flavorCounts, setFlavorCounts] = useState({}); // { flavorName: count }

  const allFlavors = useMemo(() =>
    flavorGroups.flatMap((g, gi) => {
      // Support both text flavors[] and product_ids[] with product_names[]
      const flavorsArr = g.flavors || [];
      const productIds = g.product_ids || [];
      return flavorsArr.map((f, fi) => ({
        name: f,
        productId: productIds[fi] || null,  // link to real product for inventory
        groupIndex: gi,
        groupName: g.name,
        priceImpact: g.price_impact || 0,
        color: SLICE_COLORS[(gi * 4 + fi) % SLICE_COLORS.length],
      }));
    }), [flavorGroups]);

  // Extras group
  const extrasGroup = flavorGroups.find(g => {
    const n = g.name?.toLowerCase() || "";
    return n === "adicionales" || n === "adicional" || n.includes("borde") || n === "extras";
  });
  const mainFlavorGroups = flavorGroups.filter(g => g !== extrasGroup);

  const assignedSlices = Object.keys(sliceAssignments).length;
  const filledSlices = assignedSlices;

  // ── Price calculation ──────────────────────────────────────────────────────
  const finalPrice = useMemo(() => {
    let base = product?.price || 0;

    const usedFlavors = [...new Set(Object.values(sliceAssignments).map(s => s.name))];
    const flavorObjects = usedFlavors.map(n => allFlavors.find(f => f.name === n)).filter(Boolean);

    // ── Nivel de precio (idéntico al backend _compute_configurable_product_price) ──
    if (promotions.length > 0) {
      // MODELO DINÁMICO: nivel más caro + reglas de promoción por nombre de grupo
      let impact = Math.max(0, ...flavorObjects.map(f => f.priceImpact));
      const impactByGroup = {};
      flavorGroups.forEach(g => { impactByGroup[g.name || ""] = g.price_impact || 0; });
      promotions.forEach(promo => {
        const minCount = parseInt(promo.min_count, 10) || 2;
        const cnt = flavorObjects.filter(f => f.groupName === promo.group).length;
        if (promo.group && promo.charge_as && cnt >= minCount &&
            Object.prototype.hasOwnProperty.call(impactByGroup, promo.charge_as)) {
          impact = Math.max(impact, impactByGroup[promo.charge_as]);
        }
      });
      base += impact;
    } else if (mixLogic === "special_to_additional_promotion") {
      // LEGACY (índices fijos)
      const specialCount = flavorObjects.filter(f => f.groupIndex === 1).length;
      const adicionalCount = flavorObjects.filter(f => f.groupIndex === 2).length;
      if (adicionalCount > 0) {
        base += flavorGroups[2]?.price_impact || 0;
      } else if (specialCount >= 2) {
        base += flavorGroups[2]?.price_impact || 0;
      } else if (specialCount === 1) {
        base += flavorGroups[1]?.price_impact || 0;
      }
    } else {
      // highest tier wins
      const maxImpact = Math.max(0, ...flavorObjects.map(f => f.priceImpact));
      base += maxImpact;
    }

    // Extra flavors beyond free allowance
    const extraFlavorCount = Math.max(0, usedFlavors.length - freeFlavors);
    base += extraFlavorCount * extraFlavorPrice;

    // Extras / toppings
    base += selectedExtras.reduce((acc, e) => acc + (e.price_impact || 0), 0);

    return base;
  }, [sliceAssignments, selectedExtras, product, allFlavors, flavorGroups, freeFlavors, extraFlavorPrice, mixLogic, promotions]);

  // ── Límite de sabores (max_flavors) ─────────────────────────────────────────
  const usedFlavorNames = useMemo(
    () => new Set(Object.values(sliceAssignments).map(s => s.name)),
    [sliceAssignments]
  );
  const atFlavorLimit = maxFlavors > 0 && usedFlavorNames.size >= maxFlavors;
  const canAddFlavor = (name) => {
    if (!maxFlavors || maxFlavors <= 0) return true;
    if (usedFlavorNames.has(name)) return true;
    return usedFlavorNames.size < maxFlavors;
  };

  // ── Painting logic ─────────────────────────────────────────────────────────
  const paintSlice = (i) => {
    if (!activeFlavor) return;
    if (!canAddFlavor(activeFlavor.name)) return;
    setSliceAssignments(prev => ({ ...prev, [i]: activeFlavor }));
  };

  const applyMode = (selectedFlavor, half) => {
    if (!canAddFlavor(selectedFlavor.name)) return; // respeta el límite de sabores
    if (mode === "whole") {
      const all = {};
      for (let i = 0; i < sliceCount; i++) all[i] = selectedFlavor;
      setSliceAssignments(all);
    } else if (mode === "half") {
      const mid = Math.floor(sliceCount / 2);
      const updated = { ...sliceAssignments };
      const range = half === 0 ? [0, mid] : [mid, sliceCount];
      for (let i = range[0]; i < range[1]; i++) updated[i] = selectedFlavor;
      setSliceAssignments(updated);
    }
  };

  const applyCustomCount = (flavor, count) => {
    const current = flavorCounts[flavor.name] || 0;
    // No permitir introducir un sabor NUEVO si ya se alcanzó el límite
    if (count > current && !canAddFlavor(flavor.name)) return;
    const prev = { ...flavorCounts };
    const total = Object.entries(prev)
      .filter(([k]) => k !== flavor.name)
      .reduce((s, [, v]) => s + v, 0);
    const clamped = Math.min(count, sliceCount - total);
    prev[flavor.name] = clamped;
    setFlavorCounts(prev);

    // Rebuild assignments from counts
    const newAssignments = {};
    let idx = 0;
    for (const [fname, cnt] of Object.entries(prev)) {
      const fo = allFlavors.find(f => f.name === fname);
      if (!fo) continue;
      for (let i = 0; i < cnt; i++) {
        newAssignments[idx++] = fo;
      }
    }
    setSliceAssignments(newAssignments);
  };

  const toggleExtra = (extra) => {
    setSelectedExtras(prev =>
      prev.find(e => e.name === extra.name)
        ? prev.filter(e => e.name !== extra.name)
        : [...prev, extra]
    );
  };

  const handleAdd = () => {
    const usedFlavors = [...new Set(Object.values(sliceAssignments).map(s => s.name))];
    const extras = selectedExtras.map(e => e.name);

    // Build slice_assignments for fractional inventory deduction
    // Structure: { flavorName: { product_id, slice_count } }
    const sliceCountByFlavor = {};
    Object.values(sliceAssignments).forEach(fo => {
      sliceCountByFlavor[fo.name] = sliceCountByFlavor[fo.name] || { product_id: fo.productId, slice_count: 0 };
      sliceCountByFlavor[fo.name].slice_count += 1;
    });

    const extras_assignments = {};
    selectedExtras.forEach(e => {
      if (e.productId) {
        extras_assignments[e.name] = { product_id: e.productId };
      }
    });

    const selectedOptionsPayload = JSON.stringify({
      flavors: usedFlavors,
      extras,
      slice_assignments: sliceCountByFlavor,
      extras_assignments,
      total_slices: sliceCount,
    });

    let flavorText = null;
    if (usedFlavors.length === 1) {
      flavorText = `Sabor: ${usedFlavors[0]}`;
    } else if (usedFlavors.length === 2) {
      flavorText = `Mitad y Mitad (${usedFlavors.join(", ")})`;
    } else if (usedFlavors.length > 2) {
      flavorText = `Combinada (${usedFlavors.join(", ")})`;
    }

    const optionsSummary = [
      flavorText,
      extras.length > 0 ? `Extras: ${extras.join(", ")}` : null,
    ].filter(Boolean).join(" | ");

    onAddToCart({
      product,
      selectedFlavors: usedFlavors,
      extras,
      finalPrice,
      optionsSummary,
      selectedOptions: selectedOptionsPayload,
    });
    // Reset
    setSliceAssignments({});
    setSelectedExtras([]);
    setActiveFlavor(null);
    setFlavorCounts({});
    onClose();
  };

  const half1Flavor = sliceAssignments[0];
  const half2Flavor = sliceAssignments[Math.floor(sliceCount / 2)];

  if (!isOpen || !config) return null;

  return (
    <AnimatePresence>
      <div style={s.backdrop} onClick={onClose}>
        <motion.div
          style={s.sheet}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 26, stiffness: 240 }}
          onClick={e => e.stopPropagation()}
        >
          {/* Handle */}
          <div style={s.handle} />

          {/* Header */}
          <div style={s.header}>
            <div>
              <h2 style={s.title}>Arma tu {product.name}</h2>
              <p style={s.subtitle}>{sliceCount} porciones • Precio base {formatCurrency(product.price)}</p>
            </div>
            <button style={s.closeBtn} onClick={onClose}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div style={s.body}>
            {/* Mode selector */}
            <div style={s.modeRow}>
              {[
                { id: "whole", label: "Entera", icon: "●" },
                { id: "half", label: "Mitad y Mitad", icon: "◐" },
                { id: "custom", label: "Personalizada", icon: "◑" },
              ].map(m => (
                <button
                  key={m.id}
                  style={{ ...s.modeBtn, ...(mode === m.id ? s.modeBtnActive : {}) }}
                  onClick={() => { setMode(m.id); setSliceAssignments({}); setFlavorCounts({}); }}
                >
                  <span style={{ fontSize: "16px" }}>{m.icon}</span>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {/* Pizza visual */}
            <div style={s.pizzaWrapper}>
              <PizzaSVG
                sliceCount={sliceCount}
                sliceAssignments={Object.fromEntries(
                  Object.entries(sliceAssignments).map(([i, f]) => [i, f.color])
                )}
              />
              {/* Legend dots */}
              <div style={s.pizzaLegend}>
                {[...new Set(Object.values(sliceAssignments).map(f => f.name))].map(name => {
                  const fo = allFlavors.find(f => f.name === name);
                  return (
                    <div key={name} style={s.legendItem}>
                      <div style={{ ...s.legendDot, background: fo?.color || "#ccc" }} />
                      <span style={s.legendLabel}>{name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Flavor selector */}
            <div style={s.groupsContainer}>
              {mainFlavorGroups.map((group, gi) => (
                <div key={gi} style={s.flavorGroup}>
                  <div style={s.groupHeader}>
                    <span style={s.groupName}>{group.name}</span>
                    {group.price_impact > 0 && (
                      <span style={s.groupPrice}>+{formatCurrency(group.price_impact)}</span>
                    )}
                  </div>
                  <div style={s.flavorList}>
                    {(group.flavors || []).map((flavorName, fi) => {
                      const fo = allFlavors.find(f => f.name === flavorName);
                      const isActive = activeFlavor?.name === flavorName;
                      const slicesUsed = flavorCounts[flavorName] || 0;

                      return (
                        <div key={fi}>
                          {/* Whole / Half mode: tap flavor then tap half */}
                          {(mode === "whole" || mode === "half") && (
                            <button
                              style={{ ...s.flavorChip, ...(isActive ? s.flavorChipActive : {}) }}
                              onClick={() => {
                                if (mode === "whole") {
                                  applyMode(fo, 0);
                                } else {
                                  setActiveFlavor(isActive ? null : fo);
                                }
                              }}
                            >
                              <div style={{ ...s.flavorDot, background: fo?.color }} />
                              <span>{flavorName}</span>
                            </button>
                          )}

                          {/* Custom mode: stepper */}
                          {mode === "custom" && (
                            <div style={s.flavorRow}>
                              <div style={{ ...s.flavorDot, background: fo?.color }} />
                              <span style={s.flavorRowName}>{flavorName}</span>
                              <div style={s.stepper}>
                                <button type="button" style={s.stepBtn} onClick={(e) => { e.preventDefault(); applyCustomCount(fo, Math.max(0, (flavorCounts[flavorName] || 0) - 1)); }}>−</button>
                                <span style={s.stepVal}>{flavorCounts[flavorName] || 0}</span>
                                <button type="button" style={s.stepBtn} onClick={(e) => { e.preventDefault(); applyCustomCount(fo, (flavorCounts[flavorName] || 0) + 1); }}>+</button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Half picker prompt */}
                  {mode === "half" && activeFlavor && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={s.halfPrompt}
                    >
                      <p style={s.halfPromptText}>¿En qué mitad va <strong>{activeFlavor.name}</strong>?</p>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button style={s.halfBtn} onClick={() => { applyMode(activeFlavor, 0); setActiveFlavor(null); }}>◑ Primera mitad</button>
                        <button style={s.halfBtn} onClick={() => { applyMode(activeFlavor, 1); setActiveFlavor(null); }}>◐ Segunda mitad</button>
                      </div>
                    </motion.div>
                  )}
                </div>
              ))}

              {/* Extras / Bordes */}
              {extrasGroup && extrasGroup.flavors?.length > 0 && (
                <div style={s.flavorGroup}>
                  <div style={s.groupHeader}>
                    <span style={s.groupName}>{extrasGroup.name}</span>
                    {extrasGroup.price_impact > 0 && (
                      <span style={s.groupPrice}>+{formatCurrency(extrasGroup.price_impact)} por pizza</span>
                    )}
                  </div>
                  <div style={s.flavorList}>
                    {extrasGroup.flavors.map((f, fi) => {
                      const isSelected = selectedExtras.some(e => e.name === f);
                      const fo = allFlavors.find(flavor => flavor.name === f);
                      return (
                        <button
                          type="button"
                          key={fi}
                          style={{ ...s.flavorChip, ...(isSelected ? s.flavorChipExtra : {}) }}
                          onClick={(e) => { e.preventDefault(); toggleExtra({ name: f, price_impact: extrasGroup.price_impact, productId: fo?.productId }); }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            {isSelected
                              ? <path d="M20 6L9 17l-5-5" />
                              : <path d="M12 5v14M5 12h14" />}
                          </svg>
                          <span>{f}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div style={s.footer}>
            {atFlavorLimit && (
              <p style={{ ...s.warningMsg, color: "#0D9488" }}>
                Máximo {maxFlavors} sabor(es) por pizza
              </p>
            )}
            {filledSlices < sliceCount && mode !== "whole" && (
              <p style={s.warningMsg}>
                Aún faltan {sliceCount - filledSlices} porción(es) por asignar
              </p>
            )}
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              style={{
                ...s.addBtn,
                opacity: (mode === "whole" || filledSlices === sliceCount) ? 1 : 0.5
              }}
              onClick={handleAdd}
              disabled={mode !== "whole" && filledSlices < sliceCount}
            >
              Añadir al carrito — {formatCurrency(finalPrice)}
            </motion.button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = {
  backdrop: {
    position: "fixed", inset: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    backdropFilter: "blur(6px)",
    zIndex: 3000,
    display: "flex", alignItems: "flex-end",
  },
  sheet: {
    width: "100%", maxWidth: "520px", margin: "0 auto",
    backgroundColor: "#fff",
    borderRadius: "28px 28px 0 0",
    maxHeight: "92vh",
    display: "flex", flexDirection: "column",
    boxShadow: "0 -20px 60px rgba(0,0,0,0.3)",
  },
  handle: { width: 36, height: 4, borderRadius: 10, backgroundColor: "#E2E8F0", margin: "14px auto 0" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "14px 20px 0" },
  title: { margin: 0, fontSize: 20, fontWeight: 800, color: "#0B132B" },
  subtitle: { margin: "4px 0 0", fontSize: 13, color: "#64748B", fontWeight: 500 },
  closeBtn: { background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 10, width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 },
  body: { flex: 1, overflowY: "auto", padding: "12px 20px" },
  modeRow: { display: "flex", gap: 8, marginBottom: 16 },
  modeBtn: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 6px", borderRadius: 12, border: "1.5px solid #E2E8F0", backgroundColor: "#F8FAFC", fontSize: 12, fontWeight: 700, cursor: "pointer", color: "#64748B", transition: "all 0.2s", fontFamily: "inherit" },
  modeBtnActive: { backgroundColor: "#0B132B", borderColor: "#0B132B", color: "#fff" },
  pizzaWrapper: { display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 16 },
  pizzaLegend: { display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center", marginTop: 10 },
  legendItem: { display: "flex", alignItems: "center", gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: "50%", flexShrink: 0 },
  legendLabel: { fontSize: 12, fontWeight: 600, color: "#475569" },
  groupsContainer: { display: "flex", flexDirection: "column", gap: 16 },
  flavorGroup: { background: "#F8FAFC", borderRadius: 16, padding: 14, border: "1px solid #E2E8F0" },
  groupHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  groupName: { fontSize: 13, fontWeight: 800, color: "#0B132B", textTransform: "uppercase", letterSpacing: "0.04em" },
  groupPrice: { fontSize: 13, fontWeight: 700, color: "#0D9488", background: "rgba(13,148,136,0.1)", padding: "2px 8px", borderRadius: 20 },
  flavorList: { display: "flex", flexWrap: "wrap", gap: 8 },
  flavorChip: { display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 50, border: "1.5px solid #E2E8F0", backgroundColor: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "#334155", transition: "all 0.15s", fontFamily: "inherit" },
  flavorChipActive: { borderColor: "#0B132B", backgroundColor: "#0B132B", color: "#fff" },
  flavorChipExtra: { borderColor: "#0D9488", backgroundColor: "rgba(13,148,136,0.08)", color: "#0D9488" },
  flavorDot: { width: 10, height: 10, borderRadius: "50%", flexShrink: 0 },
  flavorRow: { display: "flex", alignItems: "center", gap: 8, padding: "6px 0", width: "100%", minWidth: "100%" },
  flavorRowName: { flex: 1, fontSize: 13, fontWeight: 600, color: "#334155" },
  stepper: { display: "flex", alignItems: "center", gap: 10, background: "#F1F5F9", borderRadius: 10, padding: "4px 10px" },
  stepBtn: { border: "none", background: "none", fontSize: 16, fontWeight: 900, cursor: "pointer", color: "#0B132B", padding: "0 2px" },
  stepVal: { fontSize: 14, fontWeight: 800, minWidth: 18, textAlign: "center", color: "#0B132B" },
  halfPrompt: { marginTop: 12, background: "rgba(13,148,136,0.06)", border: "1px solid rgba(13,148,136,0.2)", borderRadius: 12, padding: 12 },
  halfPromptText: { margin: "0 0 8px", fontSize: 13, color: "#334155" },
  halfBtn: { flex: 1, padding: "8px 10px", borderRadius: 10, border: "1.5px solid #0D9488", background: "#fff", color: "#0D9488", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" },
  footer: { padding: "12px 20px 20px", borderTop: "1px solid #E2E8F0" },
  warningMsg: { margin: "0 0 8px", fontSize: 12, color: "#F59E0B", fontWeight: 600, textAlign: "center" },
  addBtn: { width: "100%", padding: "15px", borderRadius: 14, border: "none", background: "linear-gradient(135deg, #0B132B 0%, #1A2544 100%)", color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer", boxShadow: "0 6px 20px rgba(11,19,43,0.2)", fontFamily: "inherit" },
};
