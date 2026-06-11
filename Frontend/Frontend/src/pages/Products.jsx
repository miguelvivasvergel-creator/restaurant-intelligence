import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { ingredientsService } from "../services/ingredientsService";
import { imageService } from "../services/imageService";
import { toast } from "../store/useToastStore";
import { IconPizza, IconWarningOutline, IconPackage } from "../components/ui/Icons";

const emptyForm = {
  name: "",
  description: "",
  price: "",
  cost_price: "",
  image_url: "",
  category: "",
  // Pizza builder — stored as JSON string
  modifiers_config: "",
  scale_factor: 1.0,
};

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};

/**
 * Blinda la config de pizza: rellena `product_ids` (alineado con `flavors`)
 * resolviendo cada nombre de sabor contra los productos 'Sabores Pizza'.
 * Respeta los ids ya guardados; tolera el prefijo "Sabor ". Al guardar, cualquier
 * pizza (incluso las viejas que solo tenían nombres) queda enlazada por id, de
 * modo que renombrar un sabor luego no rompe el inventario.
 */
function backfillFlavorProductIds(configStr, flavorProducts) {
  if (!configStr) return configStr;
  let cfg;
  try { cfg = JSON.parse(configStr); } catch { return configStr; }
  if (!cfg || !Array.isArray(cfg.flavor_groups)) return configStr;

  const norm = (s) => (typeof s === "string" ? s.trim().toLowerCase() : "");
  const strip = (s) => norm(s).replace(/^sabor(es)?\s+/, "");
  const byName = {};
  (flavorProducts || []).forEach((p) => {
    const k = norm(p.name);
    if (k && byName[k] === undefined) byName[k] = p.id;
    const sk = strip(p.name);
    if (sk && byName[sk] === undefined) byName[sk] = p.id;
  });

  cfg.flavor_groups = cfg.flavor_groups.map((g) => {
    const flavors = g.flavors || [];
    const existing = g.product_ids || [];
    const product_ids = flavors.map((fn, i) => {
      if (existing[i] !== undefined && existing[i] !== null) return existing[i];
      const hit = byName[norm(fn)];
      return hit !== undefined ? hit : (byName[strip(fn)] ?? null);
    });
    return { ...g, product_ids };
  });
  return JSON.stringify(cfg);
}

/* ═══════════════════════════════════════════════════════════════════
   PIZZA CONFIGURATOR TAB — Configurador Visual sin JSON manual
   ═══════════════════════════════════════════════════════════════════ */
function PizzaConfiguratorTab({ value, onChange, onSave, saving, availableFlavors = [] }) {
  const defaultConfig = {
    type: "pizza_builder",
    slice_count: 8,
    free_flavors_count: 2,
    // 0 = sin límite. Debe ser > "sabores gratis" para que el cobro por sabor
    // extra sea alcanzable (si no, jamás se llega al sabor que se cobraría).
    max_flavors: 0,
    extra_flavor_price: 5000,
    // Reglas de mezcla 100% configurables: "si hay >= min_count sabores del
    // grupo X, cóbralo como el grupo Y". El nivel base siempre es el más caro.
    promotions: [
      { group: "Especiales", min_count: 2, charge_as: "De la Casa" }
    ],
    flavor_groups: [
      { name: "Sencillos", price_impact: 0, flavors: ["Hawaiana", "Pepperoni", "Napolitana"] },
      { name: "Especiales", price_impact: 5000, flavors: ["Pollo Champiñones", "Carnes"] },
      { name: "De la Casa", price_impact: 10000, flavors: ["Mexicana", "Cuatro Quesos"] },
      { name: "Adicionales", price_impact: 6000, flavors: ["Borde de Queso", "Bocadillo"] }
    ]
  };

  const [cfg, setCfg] = useState(() => {
    try { return value ? JSON.parse(value) : defaultConfig; }
    catch { return defaultConfig; }
  });
  const [newFlavors, setNewFlavors] = useState({});
  const [showRaw, setShowRaw] = useState(false);

  // Sync cuando value cambia desde fuera (editar otro producto)
  useEffect(() => {
    try {
      if (value) {
        const parsed = JSON.parse(value);
        if (JSON.stringify(parsed) !== JSON.stringify(cfg)) {
          setCfg(parsed);
        }
      }
    } catch {}
  }, [value]); // eslint-disable-line

  // Cada vez que cfg cambia, serializar y llamar onChange
  const commit = (updated) => {
    setCfg(updated);
    onChange(JSON.stringify(updated));
  };

  const updateField = (field, val) => commit({ ...cfg, [field]: val });

  const updateGroup = (gi, field, val) => {
    const groups = cfg.flavor_groups.map((g, i) => i === gi ? { ...g, [field]: val } : g);
    commit({ ...cfg, flavor_groups: groups });
  };

  const addFlavor = (gi) => {
    // El dropdown entrega el id del producto-sabor; guardamos nombre + product_id
    // alineados (a prueba de balas: el enlace de inventario sobrevive a renombres).
    const sel = availableFlavors.find(f => String(f.id) === String(newFlavors[gi]));
    if (!sel) return;
    const groups = cfg.flavor_groups.map((g, i) => {
      if (i !== gi) return g;
      const flavors = g.flavors || [];
      if (flavors.includes(sel.name)) return g;
      const productIds = (g.product_ids || []).slice();
      while (productIds.length < flavors.length) productIds.push(null); // alinear
      return { ...g, flavors: [...flavors, sel.name], product_ids: [...productIds, sel.id] };
    });
    commit({ ...cfg, flavor_groups: groups });
    setNewFlavors(prev => ({ ...prev, [gi]: "" }));
  };

  const removeFlavor = (gi, fi) => {
    const groups = cfg.flavor_groups.map((g, i) => {
      if (i !== gi) return g;
      return {
        ...g,
        flavors: g.flavors.filter((_, idx) => idx !== fi),
        product_ids: (g.product_ids || []).filter((_, idx) => idx !== fi),
      };
    });
    commit({ ...cfg, flavor_groups: groups });
  };

  const addGroup = () => {
    const groups = [...cfg.flavor_groups, { name: "Nuevo Grupo", price_impact: 0, flavors: [] }];
    commit({ ...cfg, flavor_groups: groups });
  };

  const removeGroup = (gi) => {
    if (cfg.flavor_groups.length <= 1) return;
    commit({ ...cfg, flavor_groups: cfg.flavor_groups.filter((_, i) => i !== gi) });
  };

  // ── Reglas de promoción (mezcla de sabores) ──────────────────────────────
  const promotions = cfg.promotions || [];
  const groupNames = (cfg.flavor_groups || []).map(g => g.name).filter(Boolean);

  const updatePromo = (pi, field, val) => {
    const next = promotions.map((p, i) => i === pi ? { ...p, [field]: val } : p);
    commit({ ...cfg, promotions: next });
  };
  const addPromo = () => {
    const next = [...promotions, { group: groupNames[0] || "", min_count: 2, charge_as: groupNames[groupNames.length - 1] || "" }];
    commit({ ...cfg, promotions: next });
  };
  const removePromo = (pi) => {
    commit({ ...cfg, promotions: promotions.filter((_, i) => i !== pi) });
  };

  const applyTemplate = () => commit(defaultConfig);

  const isEnabled = !!value;
  const toggleEnabled = () => {
    if (isEnabled) onChange("");
    else commit(defaultConfig);
  };

  const pStyle = { margin: "0 0 6px", fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" };
  const inputS = { width: "100%", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--border)", background: "var(--bg-soft)", color: "var(--text)", outline: "none", fontSize: "14px", boxSizing: "border-box" };
  const chipS = { display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 20, background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12, fontWeight: 600, color: "var(--text)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Toggle */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: isEnabled ? "rgba(13,148,136,0.07)" : "var(--bg-soft)", borderRadius: 12, border: `1px solid ${isEnabled ? "rgba(13,148,136,0.25)" : "var(--border)"}`, transition: "all 0.25s" }}>
        <div>
          <p style={{ margin: 0, fontWeight: 800, fontSize: 14, color: isEnabled ? "var(--primary)" : "var(--text)", display: "flex", alignItems: "center", gap: "6px" }}>
            <IconPizza size={16} /> Constructor de Pizzas
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
            {isEnabled ? "Activo — el cliente podrá armar esta pizza por porciones" : "Inactivo — el producto se comporta como cualquier otro"}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleEnabled}
          style={{ padding: "8px 16px", borderRadius: 10, border: "none", background: isEnabled ? "var(--primary)" : "var(--border)", color: isEnabled ? "#fff" : "var(--text-muted)", fontWeight: 700, fontSize: 13, cursor: "pointer", transition: "all 0.2s" }}
        >
          {isEnabled ? "✓ Activado" : "Activar"}
        </button>
      </div>

      {isEnabled && (
        <>
          {/* Opciones básicas */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <p style={pStyle}>Número de porciones</p>
              <input style={inputS} type="number" min={2} max={16} value={cfg.slice_count}
                onChange={e => updateField("slice_count", parseInt(e.target.value) || 8)} />
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Ej: 8 para una pizza normal</span>
            </div>
            <div>
              <p style={pStyle}>Sabores incluidos gratis</p>
              <input style={inputS} type="number" min={1} max={4} value={cfg.free_flavors_count}
                onChange={e => updateField("free_flavors_count", parseInt(e.target.value) || 2)} />
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Sabores sin costo adicional</span>
            </div>
            <div>
              <p style={pStyle}>Precio sabor extra</p>
              <input style={inputS} type="number" min={0} value={cfg.extra_flavor_price}
                onChange={e => updateField("extra_flavor_price", parseFloat(e.target.value) || 0)} />
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Si el cliente se pasa del límite gratis</span>
            </div>
            <div>
              <p style={pStyle}>Máximo de sabores</p>
              <input style={inputS} type="number" min={1} max={16} value={cfg.max_flavors || 0}
                onChange={e => updateField("max_flavors", parseInt(e.target.value) || 0)} />
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Límite por pizza (0 = sin límite)</span>
            </div>
          </div>

          {/* Aviso: cobro por sabor extra inalcanzable (máximo <= gratis) */}
          {cfg.extra_flavor_price > 0 && cfg.max_flavors > 0 && cfg.max_flavors <= cfg.free_flavors_count && (
            <div style={{ padding: "10px 14px", background: "rgba(217,119,6,0.08)", border: "1px solid rgba(217,119,6,0.3)", borderRadius: 10, fontSize: 12.5, color: "#B45309", lineHeight: 1.5 }}>
              <IconWarningOutline size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} /> El <strong>precio por sabor extra</strong> nunca se cobrará: el <strong>máximo de sabores ({cfg.max_flavors})</strong> no supera los <strong>sabores gratis ({cfg.free_flavors_count})</strong>. Sube el máximo (o ponlo en 0 = sin límite) para que el cliente pueda agregar un sabor de pago.
            </div>
          )}

          {/* Grupos de sabores */}
          <div>
            <p style={{ ...pStyle, marginBottom: 10 }}>Grupos de Sabores</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {cfg.flavor_groups.map((group, gi) => (
                <div key={gi} style={{ padding: 14, background: "var(--bg-soft)", borderRadius: 12, border: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", gap: 8, marginBottom: 10, alignItems: "flex-end" }}>
                    <div style={{ flex: 2 }}>
                      <p style={{ ...pStyle, marginBottom: 4 }}>Nombre del grupo</p>
                      <input style={{ ...inputS, padding: "8px 10px" }} value={group.name}
                        onChange={e => updateGroup(gi, "name", e.target.value)} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ ...pStyle, marginBottom: 4 }}>Precio extra (+COP)</p>
                      <input style={{ ...inputS, padding: "8px 10px" }} type="number" min={0} value={group.price_impact}
                        onChange={e => updateGroup(gi, "price_impact", parseFloat(e.target.value) || 0)} />
                    </div>
                    {cfg.flavor_groups.length > 1 && (
                      <button type="button" onClick={() => removeGroup(gi)}
                        style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--danger)", background: "transparent", color: "var(--danger)", fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap", marginBottom: 0 }}>
                        Eliminar
                      </button>
                    )}
                  </div>

                  {/* Chips de sabores */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                    {(group.flavors || []).map((f, fi) => (
                      <span key={fi} style={chipS}>
                        {f}
                        <button type="button" onClick={() => removeFlavor(gi, fi)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontWeight: 900, fontSize: 13, padding: 0, lineHeight: 1 }}>×</button>
                      </span>
                    ))}
                    {(group.flavors || []).length === 0 && (
                      <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Sin sabores — agrega uno abajo</span>
                    )}
                  </div>

                  {/* Agregar sabor */}
                  <div style={{ display: "flex", gap: 8 }}>
                    <select
                      style={{ ...inputS, padding: "8px 10px", flex: 1, cursor: "pointer" }}
                      value={newFlavors[gi] || ""}
                      onChange={e => setNewFlavors(prev => ({ ...prev, [gi]: e.target.value }))}
                    >
                      <option value="">-- Seleccionar sabor registrado --</option>
                      {availableFlavors.map(f => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => addFlavor(gi)}
                      style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "var(--primary)", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                      + Añadir
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={addGroup}
              style={{ marginTop: 10, padding: "10px 16px", borderRadius: 10, border: "1px dashed var(--border)", background: "transparent", color: "var(--text-muted)", fontWeight: 700, fontSize: 13, cursor: "pointer", width: "100%" }}>
              + Agregar Grupo de Sabores
            </button>
          </div>

          {/* Reglas de promoción (mezcla) */}
          <div>
            <p style={{ ...pStyle, marginBottom: 4 }}>Reglas de precio por mezcla</p>
            <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>
              El precio base siempre es el del grupo más caro que elija el cliente.
              Aquí defines promociones del tipo: <em>"si elige N o más sabores de un grupo, cóbralo como otro"</em>.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {promotions.map((promo, pi) => (
                <div key={pi} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: 10, background: "var(--bg-soft)", borderRadius: 10, border: "1px solid var(--border)" }}>
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Si elige</span>
                  <input style={{ ...inputS, width: 64, padding: "8px" }} type="number" min={1} value={promo.min_count}
                    onChange={e => updatePromo(pi, "min_count", parseInt(e.target.value) || 2)} />
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>o más de</span>
                  <select style={{ ...inputS, flex: 1, minWidth: 110, padding: "8px" }} value={promo.group}
                    onChange={e => updatePromo(pi, "group", e.target.value)}>
                    {groupNames.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>cobrar como</span>
                  <select style={{ ...inputS, flex: 1, minWidth: 110, padding: "8px" }} value={promo.charge_as}
                    onChange={e => updatePromo(pi, "charge_as", e.target.value)}>
                    {groupNames.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <button type="button" onClick={() => removePromo(pi)}
                    style={{ padding: "6px 11px", borderRadius: 8, border: "1px solid var(--danger)", background: "transparent", color: "var(--danger)", fontWeight: 900, fontSize: 14, cursor: "pointer", lineHeight: 1 }}>×</button>
                </div>
              ))}
              {promotions.length === 0 && (
                <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
                  Sin reglas — solo se cobra el grupo más caro elegido.
                </span>
              )}
            </div>
            <button type="button" onClick={addPromo}
              style={{ marginTop: 8, padding: "9px 14px", borderRadius: 8, border: "1px dashed var(--border)", background: "transparent", color: "var(--text-muted)", fontWeight: 700, fontSize: 13, cursor: "pointer", width: "100%" }}>
              + Agregar regla de promoción
            </button>
          </div>

          {/* JSON en tiempo real (colapsable) */}
          <div>
            <button type="button" onClick={() => setShowRaw(!showRaw)}
              style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
              {showRaw ? "▲ Ocultar" : "▼ Ver"} JSON generado
            </button>
            {showRaw && (
              <pre style={{ marginTop: 8, fontSize: 11, color: "var(--text-muted)", background: "var(--surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border)", overflowX: "auto" }}>
                {JSON.stringify(cfg, null, 2)}
              </pre>
            )}
          </div>

          {/* Botones de acción */}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={applyTemplate}
              style={{ flex: 1, padding: "10px", borderRadius: 10, border: "1px solid var(--border)", background: "transparent", color: "var(--text-muted)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
              ↺ Resetear a plantilla
            </button>
            <button type="button" onClick={onSave} disabled={saving}
              style={{ flex: 2, padding: "12px", borderRadius: 10, border: "none", background: "var(--primary)", color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer", opacity: saving ? 0.7 : 1 }}>
              {saving ? "Guardando..." : "Guardar configuración"}
            </button>
          </div>
        </>
      )}

      {!isEnabled && (
        <button type="button" onClick={onSave} disabled={saving}
          style={{ padding: "12px", borderRadius: 10, border: "none", background: "var(--primary)", color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer", opacity: saving ? 0.7 : 1 }}>
          {saving ? "Guardando..." : "Guardar (sin constructor de pizzas)"}
        </button>
      )}
    </div>
  );
}

const Products = () => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [products, setProducts] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingProductId, setEditingProductId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [search, setSearch] = useState("");
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [activeTab, setActiveTab] = useState("Detalles"); // Detalles | Receta | Pizza
  const [recipe, setRecipe] = useState(null);
  const [allIngredients, setAllIngredients] = useState([]);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeForm, setRecipeForm] = useState({ ingredient_id: "", quantity_needed: "", selected_unit: "", notes: "" });
  const [tempRecipeItems, setTempRecipeItems] = useState([]);

  const convertToBaseUnit = (qty, fromUnit, baseUnit) => {
    let q = Number(qty);
    if (baseUnit === "kg" && fromUnit === "g") return q / 1000;
    if (baseUnit === "g" && fromUnit === "kg") return q * 1000;
    if (baseUnit === "litros" && fromUnit === "ml") return q / 1000;
    if (baseUnit === "ml" && fromUnit === "litros") return q * 1000;
    return q;
  };

  const getUnitOptions = (baseUnit) => {
    if (baseUnit === "kg" || baseUnit === "g") return ["kg", "g"];
    if (baseUnit === "litros" || baseUnit === "ml") return ["litros", "ml"];
    return [baseUnit];
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);

      const [prods, ings] = await Promise.all([
        productsService.getAll(),
        ingredientsService.getAll(restaurant.id).catch(() => [])
      ]);
      
      setProducts(prods || []);
      setAllIngredients(ings || []);
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      } else {
        toast.error("No se pudieron cargar los productos");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (search.trim()) {
      const term = search.toLowerCase();
      list = list.filter(
        (product) =>
          product.name?.toLowerCase().includes(term) ||
          product.description?.toLowerCase().includes(term)
      );
    }

    if (showLowStockOnly) {
      list = list.filter(
        (product) => !product.has_recipe || Number(product.stock_disponible) === 0
      );
    }

    return list;
  }, [products, search, showLowStockOnly]);

  const productStats = useMemo(() => {
    const total = products.length;

    const sinReceta = products.filter((p) => !p.has_recipe).length;

    const lowStock = products.filter(
      (p) => !p.has_recipe || Number(p.stock_disponible) === 0
    ).length;

    const healthyStock = products.filter(
      (p) => p.has_recipe && Number(p.stock_disponible) > 0
    ).length;

    const inventoryValue = products.reduce(
      (acc, p) =>
        acc + Number(p.price || 0) * Number(p.stock_disponible || 0),
      0
    );

    return {
      total,
      sinReceta,
      lowStock,
      healthyStock,
      inventoryValue,
    };
  }, [products]);

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingProductId(null);
    setTempRecipeItems([]);
    setError("");
    setSuccess("");
  };

  const validateForm = () => {
    if (!restaurantId) {
      toast.error("Debes crear un restaurante primero");
      return false;
    }

    if (!form.name.trim()) {
      toast.error("El nombre del producto es obligatorio");
      return false;
    }

    if (form.price === "" || Number(form.price) <= 0) {
      toast.error("El precio debe ser mayor que 0");
      return false;
    }

    return true;
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setUploading(true);
      const url = await imageService.uploadImage(file);
      handleChange("image_url", url);
      toast.success("Imagen subida");
    } catch (err) {
      toast.error("Error al subir la imagen");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!validateForm()) return;

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      cost_price: Number(form.cost_price || 0),
      category: form.category.trim() || null,
      image_url: form.image_url || null,
      modifiers_config: form.modifiers_config.trim()
        ? backfillFlavorProductIds(
            form.modifiers_config.trim(),
            products.filter(p => p.category === "Sabores Pizza")
          )
        : null,
      scale_factor: Number(form.scale_factor || 1.0),
    };

    try {
      setSaving(true);

      if (editingProductId) {
        await productsService.update(editingProductId, payload);
        toast.success("Producto actualizado");
      } else {
        const newProduct = await productsService.create({
          ...payload,
          restaurant_id: restaurantId,
        });
        
        if (tempRecipeItems.length > 0) {
            for (const item of tempRecipeItems) {
                await ingredientsService.addRecipeItem(newProduct.id, {
                    ingredient_id: item.ingredient_id,
                    quantity_needed: item.quantity_needed,
                    notes: item.notes
                });
            }
        }
        toast.success("Producto creado con receta");
      }

      resetForm();
      setActiveTab("Detalles");
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo guardar el producto";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (product) => {
    setEditingProductId(product.id);
    setActiveTab("Detalles");
    setForm({
      name: product.name || "",
      description: product.description || "",
      price: product.price ?? "",
      cost_price: product.cost_price ?? "",
      category: product.category || "",
      image_url: product.image_url || "",
      modifiers_config: product.modifiers_config || "",
      scale_factor: product.scale_factor ?? 1.0,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const loadRecipe = async (productId) => {
    try {
      setRecipeLoading(true);
      const data = await ingredientsService.getRecipe(productId);
      setRecipe(data);
    } catch (err) {
      toast.error("Error al cargar la receta");
    } finally {
      setRecipeLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "Receta" && editingProductId) {
      loadRecipe(editingProductId);
    }
  }, [activeTab, editingProductId]);

  const handleAddRecipeItem = async (e) => {
    e.preventDefault();
    if (!recipeForm.ingredient_id || !recipeForm.quantity_needed) return toast.error("Completa los datos");

    const ingredient = allIngredients.find(i => i.ingredient_id === Number(recipeForm.ingredient_id));
    if (!ingredient) return toast.error("Ingrediente no encontrado");

    const baseUnit = ingredient.unidad;
    const finalQuantity = convertToBaseUnit(recipeForm.quantity_needed, recipeForm.selected_unit || baseUnit, baseUnit);

    if (editingProductId) {
      try {
        await ingredientsService.addRecipeItem(editingProductId, {
          ingredient_id: Number(recipeForm.ingredient_id),
          quantity_needed: finalQuantity,
          notes: recipeForm.notes || null
        });
        toast.success("Ingrediente agregado a la receta");
        setRecipeForm({ ingredient_id: "", quantity_needed: "", selected_unit: "", notes: "" });
        loadRecipe(editingProductId);
        loadData(); // To refresh cost_price in product list
      } catch (err) {
        toast.error(err.response?.data?.detail || "Error al agregar ingrediente");
      }
    } else {
      setTempRecipeItems(prev => [...prev, {
        id: Date.now(),
        ingredient_id: Number(recipeForm.ingredient_id),
        ingredient_name: ingredient.nombre,
        ingredient_unit: baseUnit,
        quantity_needed: finalQuantity,
        notes: recipeForm.notes || null,
        item_cost: Number(ingredient.costo_por_unidad) * finalQuantity
      }]);
      setRecipeForm({ ingredient_id: "", quantity_needed: "", selected_unit: "", notes: "" });
    }
  };

  const handleRemoveRecipeItem = async (ingredientId) => {
    if (!window.confirm("¿Quitar ingrediente?")) return;
    if (editingProductId) {
      try {
        await ingredientsService.removeRecipeItem(editingProductId, ingredientId);
        toast.success("Ingrediente removido");
        loadRecipe(editingProductId);
        loadData();
      } catch (err) {
        toast.error("Error al remover");
      }
    } else {
      setTempRecipeItems(prev => prev.filter(item => item.ingredient_id !== ingredientId));
    }
  };

  const handleDelete = async (productId) => {
    const confirmed = window.confirm("¿Seguro que deseas eliminar este producto?");
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await productsService.delete(productId);

      if (editingProductId === productId) {
        resetForm();
      }

      toast.success("Producto eliminado");
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.detail || "No se pudo eliminar el producto";
      toast.error(msg);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <Layout>
      <motion.div initial="hidden" animate="show" variants={containerVariants}>
        <PageHeader
          title="Productos e inventario"
          description="Administra tu catálogo, controla existencias y mantén el inventario listo para la operación diaria."
          actions={
            <div style={{ display: "flex", gap: "8px" }}>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.secondaryButton}
                onClick={() => navigate("/dashboard")}
              >
                Ir al dashboard
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={styles.primaryButton}
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                Crear producto
              </motion.button>
            </div>
          }
        />

        <motion.div variants={itemVariants} style={styles.statsGrid}>
          <MetricCard label="Productos" value={productStats.total} helper="Registros activos en inventario" />
          <MetricCard label="Sin receta" value={productStats.sinReceta} tone={productStats.sinReceta > 0 ? "danger" : "default"} helper="Productos sin ingredientes configurados" />
          <MetricCard label="Stock saludable" value={productStats.healthyStock} tone="success" helper="Productos con materia prima disponible" />
          <MetricCard label="Valor del inventario" value={formatCurrency(productStats.inventoryValue)} tone="primary" helper="Valor estimado según stock de ingredientes" />
        </motion.div>

        {error && <div style={styles.errorBox}>{error}</div>}
        {success && <div style={styles.successBox}>{success}</div>}

        <div style={styles.mainGrid} className="responsive-grid">
          <motion.div variants={itemVariants} style={styles.formCard}>
            <div style={styles.formHeader}>
              <div style={{ flex: 1, minWidth: "200px" }}>
                <h3 style={styles.sectionTitle}>
                  {editingProductId ? "Editar producto" : "Nuevo producto"}
                </h3>
                <p style={styles.sectionText}>
                  Registra productos claros con precio y recetas.
                </p>
              </div>

              <div style={styles.formTabContainer}>
                {['Detalles', 'Receta', 'Pizza'].map(t => {
                  const active = activeTab === t;
                  return (
                    <button 
                      key={t}
                      type="button" 
                      onClick={() => setActiveTab(t)} 
                      style={{
                        ...styles.formTabBtn,
                        color: active ? "var(--primary)" : "var(--text-muted)",
                      }}
                    >
                      {active && (
                        <motion.div
                          layoutId="product-form-tab"
                          transition={{ type: "spring", stiffness: 400, damping: 28 }}
                          style={styles.activeFormTabBg}
                        />
                      )}
                      {t}
                    </button>
                  );
                })}
                <button type="button" onClick={resetForm} style={styles.formCloseBtn}>
                  ✕
                </button>
              </div>
            </div>


            {activeTab === "Detalles" ? (
            <form onSubmit={handleSubmit}>
              <div style={styles.imageUploadSection}>
                <div style={styles.imagePreview}>
                  {form.image_url ? (
                    <img 
                      src={form.image_url} 
                      alt="Preview" 
                      style={styles.previewImg} 
                      onError={(e) => {
                        e.target.onerror = null; 
                        e.target.src = "https://placehold.co/400x400/1e293b/white?text=Sin+Foto";
                      }}
                    />
                  ) : (
                    <div style={styles.imagePlaceholder}>SIN FOTO</div>
                  )}
                </div>
                <div style={styles.imageActions}>
                  <label style={styles.uploadBtnMini}>
                    {uploading ? "Subiendo..." : "Subir Foto"}
                    <input type="file" hidden accept="image/*" onChange={handleImageUpload} disabled={uploading} />
                  </label>
                  {form.image_url && (
                    <button type="button" style={styles.removeBtnMini} onClick={() => handleChange("image_url", "")}>Quitar</button>
                  )}
                </div>
              </div>

              <label style={styles.label}>Nombre</label>
              <input
                style={styles.input}
                placeholder="Ej. Hamburguesa especial"
                value={form.name}
                onChange={(e) => handleChange("name", e.target.value)}
              />

              <label style={styles.label}>Descripción</label>
              <textarea
                style={styles.textarea}
                placeholder="Descripción breve del producto"
                value={form.description}
                onChange={(e) => handleChange("description", e.target.value)}
              />

              <label style={styles.label}>Categoría</label>
              <input
                style={styles.input}
                placeholder="Ej. Hamburguesas, Bebidas, Postres"
                value={form.category}
                onChange={(e) => handleChange("category", e.target.value)}
              />

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Precio Venta</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.price}
                    onChange={(e) => handleChange("price", e.target.value)}
                  />
                </div>
                
                <div>
                  <label style={styles.label}>Costo (Automático si hay receta)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.cost_price}
                    onChange={(e) => handleChange("cost_price", e.target.value)}
                    readOnly={editingProductId && recipe?.items?.length > 0}
                    style={{...styles.input, ...(editingProductId && recipe?.items?.length > 0 ? {opacity: 0.7, cursor: "not-allowed"} : {})}}
                  />
                </div>
              </div>

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>
                    Factor de Escala (Pizzas/Fracciones)
                  </label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0.1"
                    step="0.01"
                    placeholder="1.00"
                    value={form.scale_factor || 1.0}
                    onChange={(e) => handleChange("scale_factor", e.target.value)}
                  />
                </div>
              </div>

              <div style={{ padding: "12px 16px", background: "var(--bg-soft)", borderRadius: "12px", border: "1px solid var(--border)", marginBottom: "16px" }}>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--text-muted)", lineHeight: 1.6 }}>
                  <IconPackage size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} /> <strong>El stock se calcula solo</strong> según los ingredientes disponibles y la receta del plato.
                  {editingProductId ? " Configura la receta en la pestaña \"Receta\"." : " Después de crear el producto, configura su receta."}
                </p>
              </div>

              <button type="submit" disabled={saving} style={styles.primaryButtonWide}>
                {saving
                  ? "Guardando..."
                  : editingProductId
                  ? "Guardar cambios"
                  : "Crear producto"}
              </button>
            </form>
            ) : activeTab === "Receta" ? (
              <div>
                <div style={{ marginBottom: "20px", padding: "16px", background: "var(--bg-soft)", borderRadius: "12px", border: "1px solid var(--border)" }}>
                  <h4 style={{ margin: "0 0 10px 0" }}>Agregar Ingrediente</h4>
                  <form onSubmit={handleAddRecipeItem} style={{ display: "flex", gap: "10px", alignItems: "flex-end" }}>
                    <div style={{ flex: 2 }}>
                      <label style={styles.label}>Ingrediente</label>
                      <select required style={styles.input} value={recipeForm.ingredient_id} onChange={e => {
                        const ingId = e.target.value;
                        const ing = allIngredients.find(i => i.ingredient_id === Number(ingId));
                        setRecipeForm({...recipeForm, ingredient_id: ingId, selected_unit: ing ? ing.unidad : ""});
                      }}>
                        <option value="">Selecciona...</option>
                        {allIngredients.map(i => <option key={i.ingredient_id} value={i.ingredient_id}>{i.nombre} (Stock: {i.cantidad_actual} {i.unidad})</option>)}
                      </select>
                    </div>
                    <div style={{ flex: 1.5 }}>
                      <label style={styles.label}>Cantidad</label>
                      <div style={{ display: "flex", gap: "5px" }}>
                        <input required type="number" step="0.01" min="0.01" style={{...styles.input, flex: 2}} value={recipeForm.quantity_needed} onChange={e => setRecipeForm({...recipeForm, quantity_needed: e.target.value})} />
                        <select style={{...styles.input, flex: 1, padding: "0 5px"}} value={recipeForm.selected_unit} onChange={e => setRecipeForm({...recipeForm, selected_unit: e.target.value})}>
                          {recipeForm.ingredient_id ? getUnitOptions(allIngredients.find(i => i.ingredient_id === Number(recipeForm.ingredient_id))?.unidad || "").map(u => (
                            <option key={u} value={u}>{u}</option>
                          )) : <option value="">-</option>}
                        </select>
                      </div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <button type="submit" style={{...styles.primaryButton, padding: "12px 14px", height: "45px", marginBottom: "14px", width: "100%"}}>Agregar</button>
                    </div>
                  </form>
                </div>

                {recipeLoading ? <p>Cargando receta...</p> : (editingProductId ? recipe : true) && (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px", padding: "10px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px" }}>
                      <div>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block" }}>Costo Total Receta</span>
                        <strong style={{ fontSize: "18px", color: "var(--danger)" }}>{formatCurrency(editingProductId ? recipe?.costo_real_plato : tempRecipeItems.reduce((acc, i) => acc + i.item_cost, 0))}</strong>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block" }}>Margen Estimado</span>
                        {(() => {
                          const currentCost = editingProductId ? (recipe?.costo_real_plato || 0) : tempRecipeItems.reduce((acc, i) => acc + i.item_cost, 0);
                          const p = Number(form.price) || 0;
                          const currentMargin = p > 0 ? ((p - currentCost) / p * 100).toFixed(2) : 0;
                          return (
                            <strong style={{ fontSize: "18px", color: currentMargin > 30 ? "var(--success)" : (currentMargin >= 0 ? "var(--warning)" : "var(--danger)") }}>
                              {currentMargin}%
                            </strong>
                          );
                        })()}
                      </div>
                    </div>

                    {(editingProductId ? recipe?.items || [] : tempRecipeItems).length === 0 ? <p>No hay ingredientes en la receta.</p> : (
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
                        <thead>
                          <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                            <th style={{ padding: "8px" }}>Ingrediente</th>
                            <th style={{ padding: "8px" }}>Cantidad</th>
                            <th style={{ padding: "8px" }}>Costo Aprox</th>
                            <th style={{ padding: "8px" }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {(editingProductId ? recipe?.items || [] : tempRecipeItems).map(item => (
                            <tr key={item.id} style={{ borderBottom: "1px solid var(--border-soft)" }}>
                              <td style={{ padding: "8px" }}>{item.ingredient_name}</td>
                              <td style={{ padding: "8px" }}>{item.quantity_needed} {item.ingredient_unit}</td>
                              <td style={{ padding: "8px" }}>{formatCurrency(item.item_cost)}</td>
                              <td style={{ padding: "8px", textAlign: "right" }}>
                                <button onClick={() => handleRemoveRecipeItem(item.ingredient_id)} style={styles.dangerButton}>Quitar</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* ── Pizza Builder Tab — Configurador Visual ──────────────────── */
              <PizzaConfiguratorTab
                value={form.modifiers_config}
                onChange={(v) => handleChange("modifiers_config", v)}
                onSave={handleSubmit}
                saving={saving}
                availableFlavors={products.filter(p => p.category === "Sabores Pizza").map(p => ({ id: p.id, name: p.name }))}
              />
            )}
          </motion.div>

          <div style={styles.listCard}>
            <div style={styles.toolbar}>
              <div>
                <h3 style={styles.sectionTitle}>Inventario actual</h3>
                <p style={styles.sectionText}>
                  Busca productos, revisa su stock y detecta rápido cuáles necesitan reposición.
                </p>
              </div>
            </div>

            <div style={styles.filters}>
              <input
                style={styles.searchInput}
                placeholder="Buscar por nombre o descripción..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <label style={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={showLowStockOnly}
                  onChange={(e) => setShowLowStockOnly(e.target.checked)}
                />
                <span>Mostrar solo sin stock / sin receta</span>
              </label>
            </div>

            {loading ? (
              <div style={styles.emptyState}>Cargando productos...</div>
            ) : filteredProducts.length === 0 ? (
              <div style={styles.emptyState}>
                No hay productos para mostrar con los filtros actuales.
              </div>
            ) : (
              <div style={styles.productsList}>
                {filteredProducts.map((product) => {
                  const isPizza = !!product.modifiers_config;
                  const isLowStock = (!product.has_recipe && !isPizza) || Number(product.stock_disponible) === 0;

                  return (
                    <div key={product.id} style={styles.productCard}>
                      <div style={styles.productThumb}>
                        {product.image_url ? (
                          <img 
                            src={product.image_url} 
                            alt={product.name} 
                            style={styles.thumbImg} 
                            onError={(e) => {
                              e.target.onerror = null; 
                              e.target.src = "https://placehold.co/100x100/1e293b/white?text=Sin+foto";
                            }}
                          />
                        ) : (
                          <div style={styles.thumbPlaceholder}><IconPackage size={18} /></div>
                        )}
                      </div>
                      <div style={styles.productInfo}>
                        <div style={styles.productHeader}>
                          <div>
                            <div style={styles.productTitleRow}>
                              <h4 style={styles.productName}>{product.name}</h4>

                              <span
                                style={{
                                  ...styles.stockBadge,
                                  ...(isLowStock
                                    ? styles.lowStockBadge
                                    : styles.okStockBadge),
                                  ...(isPizza ? { background: "var(--primary)", color: "white", border: "none" } : {})
                                }}
                              >
                                {isPizza ? <span style={{display: "flex", alignItems: "center", gap: "4px"}}><IconPizza size={12}/> Pizza Multicliente</span> : !product.has_recipe ? <span style={{display: "flex", alignItems: "center", gap: "4px"}}><IconWarningOutline size={12}/> Sin receta</span> : isLowStock ? "Sin stock" : "Disponible"}
                              </span>
                            </div>

                            <p style={styles.productDescription}>
                              {product.description || "Sin descripción registrada"}
                            </p>
                          </div>

                          {product.category === "Sabores Pizza" ? (
                            <div style={styles.priceBox}>
                              <span style={styles.priceLabel}>Precio de Venta</span>
                              <div style={{ display: "flex", gap: "8px", alignItems: "baseline" }}>
                                <strong style={{...styles.priceValue, fontSize: "14px", color: "var(--primary)"}}>Precio Dinámico</strong>
                              </div>
                            </div>
                          ) : (
                            <div style={styles.priceBox}>
                              <span style={styles.priceLabel}>Precio / Costo</span>
                              <div style={{ display: "flex", gap: "8px", alignItems: "baseline" }}>
                                <strong style={styles.priceValue}>{formatCurrency(product.price)}</strong>
                                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>costo {formatCurrency(product.cost_price)}</span>
                              </div>
                            </div>
                          )}
                        </div>

                        <div style={styles.productMetrics}>
                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Margen %</span>
                            <strong style={{...styles.metricMiniValue, color: product.margin_pct > 30 ? "var(--success)" : "var(--warning)"}}>
                              {product.margin_pct ?? 0}%
                            </strong>
                          </div>

                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Ganancia Neta</span>
                            <strong style={styles.metricMiniValue}>
                              {formatCurrency(product.margin_abs ?? (product.price - product.cost_price))}
                            </strong>
                          </div>

                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Porciones disponibles</span>
                            <strong style={{...styles.metricMiniValue, color: Number(product.stock_disponible) === 0 ? "var(--danger)" : "var(--text)"}}>
                              {product.has_recipe ? product.stock_disponible : "—"}
                            </strong>
                          </div>

                          {product.category !== "Sabores Pizza" && (
                            <div style={styles.metricMini}>
                              <span style={styles.metricMiniLabel}>Valor en inventario</span>
                              <strong style={styles.metricMiniValue}>
                                {formatCurrency(
                                  Number(product.price || 0) * Number(product.stock_disponible || 0)
                                )}
                              </strong>
                            </div>
                          )}
                        </div>

                        <div style={styles.actionsRow}>
                          <button
                            onClick={() => handleEdit(product)}
                            style={styles.secondaryButton}
                          >
                            Editar
                          </button>

                          <button
                            onClick={() => handleDelete(product.id)}
                            style={styles.dangerButton}
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </Layout>
  );
};

const styles = {
  headerBlock: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  headerActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  pageTitle: {
    marginTop: 0,
    marginBottom: "8px",
    fontSize: "30px",
    color: "var(--text)",
  },
  pageText: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: "760px",
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "16px",
    marginBottom: "24px",
  },
  statCard: {
    background: "var(--surface)",
    borderRadius: "18px",
    padding: "20px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
    display: "grid",
    gap: "8px",
  },
  statLabel: {
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  statValue: {
    color: "var(--text)",
    fontSize: "24px",
  },
  errorBox: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "18px",
  },
  successBox: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
    padding: "14px 16px",
    borderRadius: "16px",
    marginBottom: "18px",
  },
  mainGrid: {
    display: "grid",
    gridTemplateColumns: "minmax(320px, 450px) minmax(0, 1fr)",
    gap: "24px",
    alignItems: "start",
  },
  formCard: {
    background: "var(--surface)",
    borderRadius: "24px",
    padding: "24px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-md)",
    backdropFilter: "blur(12px)",
  },
  listCard: {
    background: "var(--surface)",
    borderRadius: "24px",
    padding: "24px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-md)",
    backdropFilter: "blur(12px)",
  },
  formHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  formTabContainer: {
    display: "flex",
    gap: "4px",
    background: "rgba(255, 255, 255, 0.02)",
    padding: "4px",
    borderRadius: "12px",
    border: "1px solid var(--border)",
    position: "relative",
    alignItems: "center",
  },
  formTabBtn: {
    position: "relative",
    padding: "6px 14px",
    borderRadius: "8px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "12px",
    fontFamily: "inherit",
    zIndex: 1,
    transition: "color 0.2s ease",
  },
  activeFormTabBg: {
    position: "absolute",
    inset: 0,
    background: "var(--bg-soft)",
    border: "1px solid var(--border-strong)",
    borderRadius: "8px",
    zIndex: -1,
  },
  formCloseBtn: {
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontSize: "12px",
    padding: "6px 10px",
    fontWeight: "bold",
    transition: "color 0.2s ease",
  },
  toolbar: {
    marginBottom: "24px",
  },
  sectionTitle: {
    marginTop: 0,
    marginBottom: "6px",
    color: "var(--text)",
    fontSize: "20px",
    fontWeight: "800",
  },
  sectionText: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    fontSize: "13px",
  },
  imageUploadSection: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    marginBottom: "20px",
    padding: "16px",
    background: "rgba(255, 255, 255, 0.01)",
    borderRadius: "16px",
    border: "1px dashed var(--border-strong)",
  },
  imagePreview: {
    width: "80px",
    height: "80px",
    borderRadius: "12px",
    overflow: "hidden",
    background: "var(--bg)",
    border: "1px solid var(--border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImg: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  imagePlaceholder: {
    fontSize: "10px",
    fontWeight: "700",
    color: "var(--text-muted)",
  },
  imageActions: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
  uploadBtnMini: {
    padding: "6px 12px",
    borderRadius: "8px",
    background: "var(--primary)",
    color: "var(--bg)",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    textAlign: "center",
  },
  removeBtnMini: {
    padding: "6px 12px",
    borderRadius: "8px",
    background: "transparent",
    border: "1px solid var(--danger)",
    color: "var(--danger)",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
  },
  label: {
    display: "block",
    marginBottom: "6px",
    color: "var(--text)",
    fontSize: "13px",
    fontWeight: "700",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    boxSizing: "border-box",
    marginBottom: "16px",
  },
  textarea: {
    width: "100%",
    minHeight: "100px",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    boxSizing: "border-box",
    marginBottom: "16px",
    resize: "vertical",
    fontFamily: "inherit",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "12px",
  },
  filters: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  searchInput: {
    flex: 1,
    minWidth: "200px",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--bg-soft)",
    color: "var(--text)",
    boxSizing: "border-box",
  },
  checkboxLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "10px 16px",
    color: "var(--text)",
    fontWeight: "600",
    fontSize: "13px",
    whiteSpace: "nowrap",
    cursor: "pointer",
  },
  productsList: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  productCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "20px",
    padding: "20px",
    display: "flex",
    gap: "20px",
    alignItems: "flex-start",
    boxShadow: "var(--shadow-sm)",
    transition: "border-color 0.2s ease, transform 0.2s ease",
  },
  productThumb: {
    width: "100px",
    height: "100px",
    borderRadius: "14px",
    overflow: "hidden",
    flexShrink: 0,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  thumbPlaceholder: {
    fontSize: "32px",
  },
  productInfo: {
    flexGrow: 1,
    minWidth: 0,
  },
  productHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    flexWrap: "wrap",
  },
  productTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
    marginBottom: "8px",
  },
  productName: {
    margin: 0,
    color: "var(--text)",
    fontSize: "18px",
    fontWeight: "800",
  },
  productDescription: {
    margin: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: "620px",
    fontSize: "13px",
  },
  stockBadge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px 12px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: "700",
  },
  lowStockBadge: {
    background: "var(--danger-soft)",
    color: "#B91C1C",
    border: "1px solid rgba(220,38,38,0.2)",
  },
  okStockBadge: {
    background: "var(--success-soft)",
    color: "var(--primary)",
    border: "1px solid rgba(13,148,136,0.2)",
  },
  priceBox: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "12px 16px",
    minWidth: "150px",
    display: "grid",
    gap: "4px",
  },
  priceLabel: {
    color: "var(--text-muted)",
    fontSize: "12px",
  },
  priceValue: {
    color: "var(--text)",
    fontSize: "18px",
    fontWeight: "800",
  },
  productMetrics: {
    marginTop: "16px",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "12px",
  },
  metricMini: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "12px 14px",
    display: "grid",
    gap: "6px",
  },
  metricMiniLabel: {
    color: "var(--text-muted)",
    fontSize: "11.5px",
    textTransform: "uppercase",
    letterSpacing: "0.02em",
  },
  metricMiniValue: {
    color: "var(--text)",
    fontSize: "15px",
    fontWeight: "700",
  },
  actionsRow: {
    marginTop: "20px",
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    borderTop: "1px solid var(--border)",
    paddingTop: "16px",
  },
  primaryButton: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 16px",
    borderRadius: "12px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  primaryButtonWide: {
    width: "100%",
    padding: "14px 16px",
    borderRadius: "12px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "14px",
    marginTop: "8px",
    fontFamily: "inherit",
  },
  secondaryButton: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  lightButton: {
    padding: "10px 14px",
    borderRadius: "12px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
    fontSize: "13px",
  },
  dangerButton: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "1px solid rgba(220,38,38,0.2)",
    background: "var(--danger-soft)",
    color: "#DC2626",
    cursor: "pointer",
    fontWeight: "700",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  emptyState: {
    padding: "30px 20px",
    borderRadius: "16px",
    background: "var(--surface)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    textAlign: "center",
  },
};

export default Products;
