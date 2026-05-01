import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import MetricCard from "../components/ui/MetricCard";
import SectionCard from "../components/ui/SectionCard";
import EmptyState from "../components/ui/EmptyState";
import { restaurantService } from "../services/restaurantService";
import { productsService } from "../services/productsService";
import { imageService } from "../services/imageService";
import { toast } from "../store/useToastStore";

const emptyForm = {
  name: "",
  description: "",
  price: "",
  stock: "",
  minStock: "",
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

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const restaurant = await restaurantService.getFirst();
      setRestaurantId(restaurant.id);

      const products = await productsService.getAll();
      setProducts(products || []);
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
        (product) => Number(product.stock) <= Number(product.min_stock)
      );
    }

    return list;
  }, [products, search, showLowStockOnly]);

  const productStats = useMemo(() => {
    const total = products.length;

    const lowStock = products.filter(
      (product) => Number(product.stock) <= Number(product.min_stock)
    ).length;

    const healthyStock = products.filter(
      (product) => Number(product.stock) > Number(product.min_stock)
    ).length;

    const inventoryValue = products.reduce(
      (acc, product) =>
        acc + Number(product.price || 0) * Number(product.stock || 0),
      0
    );

    return {
      total,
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

    if (form.stock === "" || Number(form.stock) < 0) {
      toast.error("El stock no puede ser negativo");
      return false;
    }

    if (form.minStock === "" || Number(form.minStock) < 0) {
      toast.error("El stock mínimo no puede ser negativo");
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
      stock: Number(form.stock),
      min_stock: Number(form.minStock),
      category: form.category.trim() || null,
      image_url: form.image_url || null,
    };

    try {
      setSaving(true);

      if (editingProductId) {
        await productsService.update(editingProductId, payload);
        toast.success("Producto actualizado");
      } else {
        await productsService.create({
          ...payload,
          restaurant_id: restaurantId,
        });
        toast.success("Producto creado");
      }

      setForm(emptyForm);
      setEditingProductId(null);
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
    setForm({
      name: product.name || "",
      description: product.description || "",
      price: product.price ?? "",
      stock: product.stock ?? "",
      minStock: product.min_stock ?? "",
      category: product.category || "",
      image_url: product.image_url || "",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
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

  return (
    <Layout>
      <div>
        <PageHeader
          title="Productos e inventario"
          description="Administra tu catálogo, controla existencias y mantén el inventario listo para la operación diaria."
          actions={
            <>
              <button
                style={styles.secondaryButton}
                onClick={() => navigate("/dashboard")}
              >
                Ir al dashboard
              </button>
              <button
                style={styles.primaryButton}
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                Crear producto
              </button>
            </>
          }
        />

        <div style={styles.statsGrid}>
          <MetricCard label="Productos" value={productStats.total} helper="Registros activos en inventario" />
          <MetricCard label="Bajo stock" value={productStats.lowStock} tone={productStats.lowStock > 0 ? "danger" : "default"} helper="Productos que requieren reposición" />
          <MetricCard label="Stock saludable" value={productStats.healthyStock} tone="success" helper="Productos por encima del mínimo" />
          <MetricCard label="Valor del inventario" value={formatCurrency(productStats.inventoryValue)} tone="primary" helper="Valor estimado del stock actual" />
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}
        {success && <div style={styles.successBox}>{success}</div>}

        <div style={styles.mainGrid} className="responsive-grid">
          <div style={styles.formCard}>
            <div style={styles.formHeader}>
              <div>
                <h3 style={styles.sectionTitle}>
                  {editingProductId ? "Editar producto" : "Nuevo producto"}
                </h3>
                <p style={styles.sectionText}>
                  Registra productos claros, con precio y umbral mínimo de inventario.
                </p>
              </div>

              {editingProductId && (
                <button type="button" onClick={resetForm} style={styles.lightButton}>
                  Cancelar edición
                </button>
              )}
            </div>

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
                  <label style={styles.label}>Precio</label>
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
                  <label style={styles.label}>Stock</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    placeholder="0"
                    value={form.stock}
                    onChange={(e) => handleChange("stock", e.target.value)}
                  />
                </div>
              </div>

              <label style={styles.label}>Stock mínimo</label>
              <input
                style={styles.input}
                type="number"
                min="0"
                placeholder="0"
                value={form.minStock}
                onChange={(e) => handleChange("minStock", e.target.value)}
              />

              <button type="submit" disabled={saving} style={styles.primaryButtonWide}>
                {saving
                  ? "Guardando..."
                  : editingProductId
                  ? "Guardar cambios"
                  : "Crear producto"}
              </button>
            </form>
          </div>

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
                <span>Mostrar solo bajo stock</span>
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
                  const isLowStock =
                    Number(product.stock) <= Number(product.min_stock);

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
                                {isLowStock ? "Bajo stock" : "Disponible"}
                              </span>
                            </div>

                            <p style={styles.productDescription}>
                              {product.description || "Sin descripción registrada"}
                            </p>
                          </div>

                          <div style={styles.priceBox}>
                            <span style={styles.priceLabel}>Precio</span>
                            <strong style={styles.priceValue}>
                              {formatCurrency(product.price)}
                            </strong>
                          </div>
                        </div>

                        <div style={styles.productMetrics}>
                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Stock actual</span>
                            <strong style={styles.metricMiniValue}>{product.stock}</strong>
                          </div>

                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Stock mínimo</span>
                            <strong style={styles.metricMiniValue}>{product.min_stock}</strong>
                          </div>

                          <div style={styles.metricMini}>
                            <span style={styles.metricMiniLabel}>Valor en inventario</span>
                            <strong style={styles.metricMiniValue}>
                              {formatCurrency(
                                Number(product.price || 0) * Number(product.stock || 0)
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
      </div>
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
    gridTemplateColumns: "minmax(320px, 420px) minmax(0, 1fr)",
    gap: "20px",
    alignItems: "start",
  },
  formCard: {
    background: "var(--surface)",
    borderRadius: "22px",
    padding: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  listCard: {
    background: "var(--surface)",
    borderRadius: "22px",
    padding: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  formHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "12px",
    marginBottom: "18px",
    flexWrap: "wrap",
  },
  toolbar: {
    marginBottom: "18px",
  },
  sectionTitle: {
    marginTop: 0,
    marginBottom: "8px",
    color: "var(--text)",
    fontSize: "22px",
  },
  sectionText: {
    marginTop: 0,
    marginBottom: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
  },
  imageUploadSection: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    marginBottom: "20px",
    padding: "16px",
    background: "var(--bg-soft)",
    borderRadius: "16px",
    border: "1px dashed var(--border-strong)",
  },
  imagePreview: {
    width: "80px",
    height: "80px",
    borderRadius: "12px",
    overflow: "hidden",
    background: "var(--surface)",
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
    marginBottom: "8px",
    color: "var(--text)",
    fontSize: "14px",
    fontWeight: "700",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    boxSizing: "border-box",
    marginBottom: "14px",
  },
  textarea: {
    width: "100%",
    minHeight: "100px",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    boxSizing: "border-box",
    marginBottom: "14px",
    resize: "vertical",
    fontFamily: "inherit",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "12px",
  },
  filters: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    gap: "12px",
    alignItems: "center",
    marginBottom: "18px",
  },
  searchInput: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    boxSizing: "border-box",
  },
  checkboxLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "12px 14px",
    color: "var(--text)",
    fontWeight: "600",
    whiteSpace: "nowrap",
  },
  productsList: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  productCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "18px",
    padding: "18px",
    display: "flex",
    gap: "18px",
    alignItems: "flex-start",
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
    fontSize: "20px",
  },
  productDescription: {
    margin: 0,
    color: "var(--text-muted)",
    lineHeight: 1.6,
    maxWidth: "620px",
  },
  stockBadge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "7px 12px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
  },
  lowStockBadge: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "1px solid var(--danger)",
  },
  okStockBadge: {
    background: "var(--success-soft)",
    color: "var(--success)",
    border: "1px solid var(--success)",
  },
  priceBox: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "14px 16px",
    minWidth: "150px",
    display: "grid",
    gap: "6px",
  },
  priceLabel: {
    color: "var(--text-muted)",
    fontSize: "13px",
  },
  priceValue: {
    color: "var(--text)",
    fontSize: "20px",
  },
  productMetrics: {
    marginTop: "16px",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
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
    fontSize: "13px",
  },
  metricMiniValue: {
    color: "var(--text)",
    fontSize: "16px",
  },
  actionsRow: {
    marginTop: "16px",
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  primaryButton: {
    padding: "12px 16px",
    borderRadius: "14px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
  },
  primaryButtonWide: {
    width: "100%",
    padding: "14px 16px",
    borderRadius: "14px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
    marginTop: "8px",
  },
  secondaryButton: {
    padding: "12px 16px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
  },
  lightButton: {
    padding: "12px 14px",
    borderRadius: "14px",
    border: "1px solid var(--border-strong)",
    background: "var(--surface)",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: "600",
  },
  dangerButton: {
    padding: "12px 16px",
    borderRadius: "14px",
    border: "1px solid var(--danger)",
    background: "var(--danger-soft)",
    color: "var(--danger)",
    cursor: "pointer",
    fontWeight: "700",
  },
  emptyState: {
    padding: "20px",
    borderRadius: "16px",
    background: "var(--surface)",
    border: "1px dashed var(--border-strong)",
    color: "var(--text-muted)",
    textAlign: "center",
  },
};

export default Products;