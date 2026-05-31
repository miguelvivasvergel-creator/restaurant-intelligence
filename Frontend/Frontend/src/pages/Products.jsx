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

const emptyForm = {
  name: "",
  description: "",
  price: "",
  cost_price: "",
  image_url: "",
  category: "",
};

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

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

  const [activeTab, setActiveTab] = useState("Detalles"); // Detalles | Receta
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
                {['Detalles', 'Receta'].map(t => {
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
                    style={styles.input}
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

              <div style={{ padding: "12px 16px", background: "var(--bg-soft)", borderRadius: "12px", border: "1px solid var(--border)", marginBottom: "16px" }}>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--text-muted)", lineHeight: 1.6 }}>
                  📦 <strong>El stock se calcula automáticamente</strong> según los ingredientes disponibles y la receta del plato.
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
            ) : (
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
                  const isLowStock = !product.has_recipe || Number(product.stock_disponible) === 0;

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
                              e.target.src = "https://placehold.co/100x100/1e293b/white?text=📦";
                            }}
                          />
                        ) : (
                          <div style={styles.thumbPlaceholder}>📦</div>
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
                                }}
                              >
                                {!product.has_recipe ? "⚠️ Sin receta" : isLowStock ? "Sin stock" : "Disponible"}
                              </span>
                            </div>

                            <p style={styles.productDescription}>
                              {product.description || "Sin descripción registrada"}
                            </p>
                          </div>

                          <div style={styles.priceBox}>
                            <span style={styles.priceLabel}>Precio / Costo</span>
                            <div style={{ display: "flex", gap: "8px", alignItems: "baseline" }}>
                              <strong style={styles.priceValue}>{formatCurrency(product.price)}</strong>
                              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>costo {formatCurrency(product.cost_price)}</span>
                            </div>
                          </div>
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

                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Valor en inventario</span>
                            <strong style={styles.metricMiniValue}>
                              {formatCurrency(
                                Number(product.price || 0) * Number(product.stock_disponible || 0)
                              )}
                            </strong>
                          </div>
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
    color: "#fca5a5",
    border: "1px solid rgba(239,68,68,0.2)",
  },
  okStockBadge: {
    background: "var(--success-soft)",
    color: "var(--primary)",
    border: "1px solid rgba(34,197,94,0.2)",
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
    border: "1px solid rgba(239,68,68,0.2)",
    background: "var(--danger-soft)",
    color: "#f87171",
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