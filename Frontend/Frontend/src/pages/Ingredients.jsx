import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import EmptyState from "../components/ui/EmptyState";
import { ingredientsService } from "../services/ingredientsService";
import { restaurantService } from "../services/restaurantService";
import { toast } from "../store/useToastStore";

const emptyForm = {
  name: "",
  description: "",
  unit: "kg",
  stock_qty: "",
  min_stock_qty: "",
  total_cost: "",
  cost_per_unit: "",
  supplier_name: "",
  supplier_phone: "",
  track_inventory: true,
};

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};

const statusColors = {
  OK: "var(--success)",
  PRECAUCION: "var(--warning)",
  BAJO: "var(--warning)",
  AGOTADO: "var(--danger)",
};

const emptyRestockForm = {
  cantidad: "",
  costo_total: "",
  costo_unitario: "",
  proveedor: "",
  notas: "",
};

const Ingredients = () => {
  const navigate = useNavigate();

  const [restaurantId, setRestaurantId] = useState(null);
  const [ingredients, setIngredients] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const [showRestockModal, setShowRestockModal] = useState(false);
  const [activeIngredient, setActiveIngredient] = useState(null);
  const [restockForm, setRestockForm] = useState(emptyRestockForm);
  const [restockSaving, setRestockSaving] = useState(false);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);

      const items = await ingredientsService.getAll(restaurant.id);
      setIngredients(items || []);
    } catch (err) {
      if (err.message === "NO_RESTAURANT") {
        navigate("/restaurant", { replace: true });
      } else {
        toast.error("No se pudieron cargar los ingredientes");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredItems = useMemo(() => {
    let list = [...ingredients];
    if (search.trim()) {
      const term = search.toLowerCase();
      list = list.filter(
        (item) =>
          item.nombre?.toLowerCase().includes(term) ||
          item.proveedor?.toLowerCase().includes(term)
      );
    }
    return list;
  }, [ingredients, search]);

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!restaurantId) return toast.error("Crea un restaurante primero");
    if (!form.name.trim()) return toast.error("El nombre es obligatorio");
    if (form.cost_per_unit === "" || Number(form.cost_per_unit) < 0) return toast.error("Costo inválido");

    const payload = {
      restaurant_id: restaurantId,
      name: form.name.trim(),
      description: form.description.trim() || null,
      unit: form.unit,
      stock_qty: Number(form.stock_qty || 0),
      min_stock_qty: Number(form.min_stock_qty || 0),
      cost_per_unit: Number(form.cost_per_unit || 0),
      supplier_name: form.supplier_name.trim() || null,
      supplier_phone: form.supplier_phone.trim() || null,
      track_inventory: form.track_inventory,
    };

    try {
      setSaving(true);
      if (editingId) {
        await ingredientsService.update(editingId, payload);
        toast.success("Ingrediente actualizado");
      } else {
        await ingredientsService.create({ ...payload, restaurant_id: restaurantId });
        toast.success("Ingrediente creado");
      }
      resetForm();
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (item) => {
    try {
      setLoading(true);
      const fullItem = await ingredientsService.getById(item.ingredient_id);
      setEditingId(fullItem.id);
      setForm({
        name: fullItem.name || "",
        description: fullItem.description || "",
        unit: fullItem.unit || "kg",
        stock_qty: fullItem.stock_qty ?? "",
        min_stock_qty: fullItem.min_stock_qty ?? "",
        cost_per_unit: fullItem.cost_per_unit ?? "",
        supplier_name: fullItem.supplier_name || "",
        supplier_phone: fullItem.supplier_phone || "",
        track_inventory: fullItem.track_inventory ?? true,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error("No se pudo cargar el ingrediente");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Seguro que deseas eliminar este ingrediente?")) return;
    try {
      await ingredientsService.delete(id);
      if (editingId === id) resetForm();
      toast.success("Ingrediente eliminado");
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al eliminar");
    }
  };

  const openRestock = (item) => {
    setActiveIngredient(item);
    setRestockForm({
      cantidad: "",
      costo_total: "",
      costo_unitario: item.costo_por_unidad || "",
      proveedor: item.proveedor || "",
      notas: "Reposición manual",
    });
    setShowRestockModal(true);
  };

  const handleRestockSubmit = async (e) => {
    e.preventDefault();
    if (!restockForm.cantidad || Number(restockForm.cantidad) <= 0) {
      return toast.error("La cantidad debe ser mayor a cero");
    }

    try {
      setRestockSaving(true);
      await ingredientsService.restock(activeIngredient.ingredient_id, {
        cantidad: Number(restockForm.cantidad),
        costo_unitario: restockForm.costo_unitario ? Number(restockForm.costo_unitario) : null,
        proveedor: restockForm.proveedor,
        notas: restockForm.notes,
      });
      toast.success("Stock actualizado correctamente");
      setShowRestockModal(false);
      setActiveIngredient(null);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al hacer restock");
    } finally {
      setRestockSaving(false);
    }
  };

  const openHistory = async (item) => {
    setActiveIngredient(item);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    try {
      const movements = await ingredientsService.getMovements(item.ingredient_id);
      setHistoryItems(movements);
    } catch (err) {
      toast.error("Error al cargar historial");
    } finally {
      setHistoryLoading(false);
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
          title="Materia Prima e Ingredientes"
          description="Gestiona tus ingredientes, proveedores y mantén el control de tu inventario base para costear recetas."
          actions={
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              style={styles.primaryButton}
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              Nuevo Ingrediente
            </motion.button>
          }
        />

        <div style={styles.mainGrid} className="responsive-grid">
          <motion.div variants={itemVariants} style={styles.formCard}>
            <div style={styles.formHeader}>
              <h3 style={styles.sectionTitle}>
                {editingId ? "Editar Ingrediente" : "Nuevo Ingrediente"}
              </h3>
              {editingId && (
                <button type="button" onClick={resetForm} style={styles.lightButton}>
                  Cancelar
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit}>
              <label style={styles.label}>Nombre</label>
              <input
                style={styles.input}
                placeholder="Ej. Carne Molida 80/20"
                value={form.name}
                onChange={(e) => handleChange("name", e.target.value)}
              />

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Unidad de Medida</label>
                  <select
                    style={styles.input}
                    value={form.unit}
                    onChange={(e) => handleChange("unit", e.target.value)}
                  >
                    <option value="kg">Kilogramos (kg)</option>
                    <option value="g">Gramos (g)</option>
                    <option value="litros">Litros (L)</option>
                    <option value="ml">Mililitros (ml)</option>
                    <option value="unidades">Unidades</option>
                    <option value="porciones">Porciones</option>
                    <option value="docena">Docenas</option>
                  </select>
                </div>
                <div>
                  <label style={styles.label}>Stock Actual</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.stock_qty}
                    onChange={(e) => {
                      const qty = e.target.value;
                      handleChange("stock_qty", qty);
                      if (form.total_cost && Number(qty) > 0) {
                        handleChange("cost_per_unit", (Number(form.total_cost) / Number(qty)).toFixed(2));
                      }
                    }}
                  />
                </div>
              </div>

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Costo Total Pagado ($)</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Ej. 50000"
                    value={form.total_cost || ""}
                    onChange={(e) => {
                      const total = e.target.value;
                      handleChange("total_cost", total);
                      if (form.stock_qty && Number(form.stock_qty) > 0) {
                        handleChange("cost_per_unit", (Number(total) / Number(form.stock_qty)).toFixed(2));
                      }
                    }}
                  />
                </div>
                <div>
                  <label style={styles.label}>Costo Unitario (Calculado)</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={form.cost_per_unit}
                    onChange={(e) => handleChange("cost_per_unit", e.target.value)}
                  />
                </div>
              </div>

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Stock Mínimo (Alerta)</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.min_stock_qty}
                    onChange={(e) => handleChange("min_stock_qty", e.target.value)}
                  />
                </div>
                <div>
                  <label style={styles.label}>Proveedor (Opcional)</label>
                  <input
                    style={styles.input}
                    placeholder="Nombre empresa"
                    value={form.supplier_name}
                    onChange={(e) => handleChange("supplier_name", e.target.value)}
                  />
                </div>
              </div>

              <div style={styles.formGrid}>
                <div>
                  <label style={styles.label}>Teléfono Proveedor</label>
                  <input
                    style={styles.input}
                    placeholder="123456789"
                    value={form.supplier_phone}
                    onChange={(e) => handleChange("supplier_phone", e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "center", paddingTop: "25px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "13px" }}>
                    <input
                      type="checkbox"
                      checked={form.track_inventory}
                      onChange={(e) => handleChange("track_inventory", e.target.checked)}
                      style={{ width: "18px", height: "18px" }}
                    />
                    <span>
                      <strong>Controlar Stock</strong>
                      <br/>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Desmarca para stock infinito.</span>
                    </span>
                  </label>
                </div>
              </div>

              <button type="submit" disabled={saving} style={styles.primaryButtonWide}>
                {saving ? "Guardando..." : editingId ? "Guardar cambios" : "Crear ingrediente"}
              </button>
            </form>
          </motion.div>

          <motion.div variants={itemVariants} style={styles.listCard}>
            <div style={styles.toolbar}>
              <h3 style={styles.sectionTitle}>Inventario Actual</h3>
              <input
                style={styles.searchInput}
                placeholder="Buscar ingrediente..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {loading ? (
              <EmptyState title="Cargando ingredientes..." description="Un momento por favor..." compact />
            ) : filteredItems.length === 0 ? (
              <EmptyState title="Sin ingredientes" description="No hay ingredientes para mostrar." compact />
            ) : (
              <div style={styles.productsList}>
                {filteredItems.map((item) => (
                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    key={item.ingredient_id} 
                    style={{ ...styles.productCard, borderLeft: `4px solid ${statusColors[item.estado] || "gray"}` }}
                  >
                    <div style={styles.productInfo}>
                      <div style={styles.productHeader}>
                        <div>
                          <h4 style={styles.productName}>{item.nombre}</h4>
                          <span style={{ fontSize: 11, color: item.track_inventory === false ? "var(--primary)" : statusColors[item.estado], fontWeight: "bold" }}>
                            {item.track_inventory === false ? "STOCK INFINITO" : item.estado}
                          </span>
                        </div>
                        <div style={styles.priceBox}>
                          <span style={styles.priceLabel}>Costo: {formatCurrency(item.costo_por_unidad)} / {item.unidad}</span>
                        </div>
                      </div>

                      <div style={styles.productMetrics}>
                        <div style={styles.metricMini}>
                          <span style={styles.metricMiniLabel}>Stock</span>
                          <strong style={styles.metricMiniValue}>
                            {item.track_inventory === false ? "∞ Infinito" : `${item.cantidad_actual} ${item.unidad}`}
                          </strong>
                        </div>
                        <div style={styles.metricMini}>
                          <span style={styles.metricMiniLabel}>Mínimo</span>
                          <strong style={styles.metricMiniValue}>
                            {item.track_inventory === false ? "N/A" : `${item.cantidad_minima} ${item.unidad}`}
                          </strong>
                        </div>
                        <div style={styles.metricMini}>
                          <span style={styles.metricMiniLabel}>Valor total</span>
                          <strong style={styles.metricMiniValue}>{item.track_inventory === false ? "-" : formatCurrency(item.valor_inventario)}</strong>
                        </div>
                      </div>

                      <div style={styles.actionsRow}>
                        <button onClick={() => handleEdit(item)} style={styles.secondaryButton}>Editar</button>
                        <button onClick={() => openRestock(item)} style={{...styles.secondaryButton, borderColor: "var(--primary)", color: "var(--primary)"}}>Restock</button>
                        <button onClick={() => openHistory(item)} style={styles.lightButton}>Historial</button>
                        <button onClick={() => handleDelete(item.ingredient_id)} style={styles.dangerButton}>Eliminar</button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </motion.div>

      {/* Restock Modal */}
      <AnimatePresence>
        {showRestockModal && activeIngredient && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={styles.modalOverlay}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              style={styles.modalContent}
            >
              <h3 style={styles.sectionTitle}>Restock: {activeIngredient.nombre}</h3>
              <p style={styles.modalSubtitle}>Ingresa la mercancía recibida.</p>

              <form onSubmit={handleRestockSubmit}>
                <div style={styles.formGrid}>
                  <div>
                    <label style={styles.label}>Cantidad ({activeIngredient.unidad})</label>
                    <input
                      style={styles.input}
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={restockForm.cantidad}
                      onChange={(e) => {
                        const qty = e.target.value;
                        setRestockForm({...restockForm, cantidad: qty});
                        if (restockForm.costo_total && Number(qty) > 0) {
                          setRestockForm(prev => ({...prev, costo_unitario: (Number(prev.costo_total) / Number(qty)).toFixed(2)}));
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Costo Total ($)</label>
                    <input
                      style={styles.input}
                      type="number"
                      min="0"
                      step="0.01"
                      value={restockForm.costo_total}
                      onChange={(e) => {
                        const total = e.target.value;
                        setRestockForm({...restockForm, costo_total: total});
                        if (restockForm.cantidad && Number(restockForm.cantidad) > 0) {
                          setRestockForm(prev => ({...prev, costo_unitario: (Number(total) / Number(prev.cantidad)).toFixed(2)}));
                        }
                      }}
                    />
                  </div>
                </div>
                
                <div>
                  <label style={styles.label}>Costo Unitario (Calculado)</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    value={restockForm.costo_unitario}
                    onChange={(e) => setRestockForm({...restockForm, costo_unitario: e.target.value})}
                  />
                </div>

                <label style={styles.label}>Proveedor</label>
                <input
                  style={styles.input}
                  value={restockForm.proveedor}
                  onChange={(e) => setRestockForm({...restockForm, proveedor: e.target.value})}
                />

                <label style={styles.label}>Notas</label>
                <input
                  style={styles.input}
                  value={restockForm.notas}
                  onChange={(e) => setRestockForm({...restockForm, notas: e.target.value})}
                />

                <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
                  <button type="button" onClick={() => setShowRestockModal(false)} style={styles.lightButton}>Cancelar</button>
                  <button type="submit" disabled={restockSaving} style={styles.primaryButtonWide}>
                    {restockSaving ? "Guardando..." : "Confirmar Restock"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && activeIngredient && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={styles.modalOverlay}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              style={{...styles.modalContent, maxWidth: "600px"}}
            >
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px"}}>
                <h3 style={styles.sectionTitle}>Historial: {activeIngredient.nombre}</h3>
                <button onClick={() => setShowHistoryModal(false)} style={styles.lightButton}>Cerrar</button>
              </div>
              
              {historyLoading ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Cargando movimientos...</p>
              ) : historyItems.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No hay movimientos registrados.</p>
              ) : (
                <div style={{ maxHeight: "400px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {historyItems.map((mov) => (
                    <div key={mov.id} style={{ padding: "12px", background: "var(--bg-soft)", borderRadius: "12px", border: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                        <strong style={{ color: mov.movement_type === "VENTA" || mov.movement_type === "MERMA" ? "var(--danger)" : "var(--primary)"}}>
                          {mov.movement_type} ({mov.quantity_delta > 0 ? "+" : ""}{mov.quantity_delta})
                        </strong>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {new Date(mov.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--text)" }}>
                        Stock: {mov.qty_before} → <strong>{mov.qty_after}</strong>
                      </div>
                      {mov.notes && <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>Nota: {mov.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
};

const styles = {
  primaryButton: { 
    display: "flex", 
    alignItems: "center", 
    gap: "8px", 
    padding: "10px 18px", 
    borderRadius: "12px", 
    background: "var(--primary)", 
    color: "var(--bg)", 
    border: "none", 
    fontWeight: "700", 
    cursor: "pointer",
    fontSize: "13px",
    fontFamily: "inherit",
  },
  primaryButtonWide: { 
    width: "100%", 
    padding: "14px", 
    borderRadius: "12px", 
    background: "var(--primary)", 
    color: "var(--bg)", 
    border: "none", 
    fontWeight: "700", 
    cursor: "pointer", 
    marginTop: "10px",
    fontSize: "14px",
    fontFamily: "inherit",
  },
  secondaryButton: { 
    padding: "10px 16px", 
    borderRadius: "12px", 
    background: "transparent", 
    border: "1px solid var(--border-strong)", 
    color: "var(--text)", 
    cursor: "pointer", 
    fontSize: "13px", 
    fontWeight: "600",
    fontFamily: "inherit",
  },
  dangerButton: { 
    padding: "10px 16px", 
    borderRadius: "12px", 
    background: "var(--danger-soft)", 
    border: "1px solid rgba(220, 38, 38, 0.2)", 
    color: "#DC2626", 
    cursor: "pointer", 
    fontSize: "13px", 
    fontWeight: "700",
    fontFamily: "inherit",
  },
  lightButton: { 
    padding: "10px 16px", 
    borderRadius: "12px", 
    background: "var(--surface)", 
    border: "1px solid var(--border-strong)", 
    color: "var(--text-muted)", 
    cursor: "pointer", 
    fontSize: "13px",
    fontWeight: "600",
  },
  mainGrid: { 
    display: "grid", 
    gridTemplateColumns: "minmax(320px, 450px) minmax(0, 1fr)", 
    gap: "24px", 
    alignItems: "start" 
  },
  formCard: { 
    background: "var(--surface)", 
    borderRadius: "24px", 
    padding: "24px", 
    border: "1px solid var(--border)", 
    boxShadow: "var(--shadow-md)" 
  },
  listCard: { 
    background: "var(--surface)", 
    borderRadius: "24px", 
    padding: "24px", 
    border: "1px solid var(--border)", 
    boxShadow: "var(--shadow-md)" 
  },
  formHeader: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    marginBottom: "24px" 
  },
  toolbar: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "center", 
    marginBottom: "24px",
    gap: "12px",
    flexWrap: "wrap",
  },
  sectionTitle: { 
    margin: 0, 
    color: "var(--text)", 
    fontSize: "20px",
    fontWeight: "800",
  },
  label: { 
    display: "block", 
    marginBottom: "6px", 
    color: "var(--text)", 
    fontSize: "13px", 
    fontWeight: "700" 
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
    outline: "none" 
  },
  formGrid: { 
    display: "grid", 
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))", 
    gap: "12px" 
  },
  searchInput: { 
    flex: 1,
    minWidth: "200px", 
    padding: "12px 14px", 
    borderRadius: "14px", 
    border: "1px solid var(--border-strong)", 
    background: "var(--bg-soft)", 
    color: "var(--text)", 
    outline: "none" 
  },
  productsList: { 
    display: "flex", 
    flexDirection: "column", 
    gap: "16px" 
  },
  productCard: { 
    background: "var(--bg-soft)", 
    border: "1px solid var(--border)", 
    borderRadius: "20px", 
    padding: "20px", 
    display: "flex", 
    gap: "16px", 
    alignItems: "flex-start",
    boxShadow: "var(--shadow-sm)",
  },
  productInfo: { 
    flex: 1, 
    minWidth: 0 
  },
  productHeader: { 
    display: "flex", 
    justifyContent: "space-between", 
    alignItems: "flex-start", 
    marginBottom: "12px",
    gap: "12px",
    flexWrap: "wrap",
  },
  productName: { 
    margin: "0 0 4px 0", 
    fontSize: "16px", 
    color: "var(--text)", 
    fontWeight: "800" 
  },
  priceBox: { 
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "12px",
    padding: "8px 12px",
  },
  priceLabel: { 
    fontSize: "12.5px", 
    color: "var(--text-muted)", 
    display: "block", 
    fontWeight: "600" 
  },
  productMetrics: { 
    display: "grid", 
    gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
    gap: "12px", 
    marginBottom: "14px", 
    background: "var(--surface)", 
    padding: "12px 16px", 
    borderRadius: "16px", 
    border: "1px solid var(--border)" 
  },
  metricMini: { 
    display: "flex", 
    flexDirection: "column", 
    gap: "4px" 
  },
  metricMiniLabel: { 
    fontSize: "11px", 
    color: "var(--text-muted)", 
    textTransform: "uppercase", 
    letterSpacing: "0.02em" 
  },
  metricMiniValue: { 
    fontSize: "14.5px", 
    color: "var(--text)", 
    fontWeight: "700" 
  },
  actionsRow: { 
    display: "flex", 
    gap: "10px", 
    marginTop: "16px", 
    flexWrap: "wrap",
    borderTop: "1px solid var(--border)",
    paddingTop: "16px",
  },
  modalOverlay: { 
    position: "fixed", 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    background: "rgba(0,0,0,0.6)", 
    backdropFilter: "blur(8px)",
    display: "flex", 
    alignItems: "center", 
    justifyContent: "center", 
    zIndex: 10000 
  },
  modalContent: { 
    background: "var(--surface)", 
    padding: "24px", 
    borderRadius: "24px", 
    width: "90%", 
    maxWidth: "460px", 
    border: "1px solid var(--border)", 
    boxShadow: "var(--shadow-lg)" 
  },
  modalSubtitle: { 
    margin: "0 0 16px 0", 
    color: "var(--text-muted)", 
    fontSize: "13px" 
  },
};

export default Ingredients;
Ingredients;
