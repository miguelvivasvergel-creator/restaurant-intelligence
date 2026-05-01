import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { restaurantService } from "../services/restaurantService";
import { imageService } from "../services/imageService";
import { toast } from "../store/useToastStore";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  address: "",
  logo_url: "",
  active: true,
  waiter_pin: "1234",
};

const Restaurant = () => {
  const [restaurant, setRestaurant] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const getRestaurant = async () => {
    try {
      setLoading(true);
      setError("");

      const currentRestaurant = await restaurantService.getFirst();

      if (currentRestaurant) {
        setRestaurant(currentRestaurant);
        setForm({
          name: currentRestaurant.name || "",
          email: currentRestaurant.email || "",
          phone: currentRestaurant.phone || "",
          address: currentRestaurant.address || "",
          logo_url: currentRestaurant.logo_url || "",
          waiter_pin: currentRestaurant.waiter_pin || "1234",
          active:
            typeof currentRestaurant.active === "boolean"
              ? currentRestaurant.active
              : true,
        });
      }
    } catch (error) {
      if (error.message !== "NO_RESTAURANT") {
        toast.error("Error cargando restaurante");
      }
    } finally {
      setLoading(false);
    }
  };

  const createRestaurant = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast.error("Nombre y email son obligatorios");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        logo_url: form.logo_url || null,
      };

      const data = await restaurantService.create(payload);

      setRestaurant(data);
      setForm({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        logo_url: data.logo_url || "",
        waiter_pin: data.waiter_pin || "1234",
        active: typeof data.active === "boolean" ? data.active : true,
      });

      toast.success("¡Restaurante creado con éxito!");
    } catch (error) {
      const msg = error.response?.data?.detail || "Error creando restaurante";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const updateRestaurant = async () => {
    if (!restaurant) return;

    if (!form.name.trim() || !form.email.trim()) {
      toast.error("Nombre y email son obligatorios");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        logo_url: form.logo_url || null,
        active: !!form.active,
      };

      const data = await restaurantService.update(restaurant.id, payload);

      setRestaurant(data);
      setForm({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        logo_url: data.logo_url || "",
        waiter_pin: data.waiter_pin || "1234",
        active: typeof data.active === "boolean" ? data.active : true,
      });

      setEditing(false);
      toast.success("Configuración actualizada");
    } catch (error) {
      const msg = error.response?.data?.detail || "Error actualizando restaurante";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const cancelEdit = () => {
    if (!restaurant) return;

    setForm({
      name: restaurant.name || "",
      email: restaurant.email || "",
      phone: restaurant.phone || "",
      address: restaurant.address || "",
      logo_url: restaurant.logo_url || "",
      waiter_pin: restaurant.waiter_pin || "1234",
      active: typeof restaurant.active === "boolean" ? restaurant.active : true,
    });

    setEditing(false);
    setError("");
    setSuccess("");
  };
  
  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setUploading(true);
      const url = await imageService.uploadImage(file);
      handleChange("logo_url", url);
      toast.success("Logo subido correctamente");
    } catch (err) {
      toast.error("Error al subir el logo");
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    getRestaurant();
  }, []);

  if (loading) {
    return (
      <Layout>
        <div style={styles.emptyState}>Cargando configuración...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div>
        <div style={styles.headerBlock}>
          <div>
            <h2 style={styles.pageTitle}>Mi restaurante</h2>
            <p style={styles.pageText}>
              Configura la identidad principal de tu negocio y mantén actualizada la información operativa.
            </p>
          </div>

          {restaurant && (
            <div style={styles.headerActions}>
              {!editing ? (
                <button
                  style={styles.primaryButton}
                  onClick={() => {
                    setEditing(true);
                    setError("");
                    setSuccess("");
                  }}
                >
                  Editar información
                </button>
              ) : (
                <>
                  <button style={styles.secondaryButton} onClick={cancelEdit}>
                    Cancelar
                  </button>
                  <button
                    style={styles.primaryButton}
                    onClick={updateRestaurant}
                    disabled={saving}
                  >
                    {saving ? "Guardando..." : "Guardar cambios"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}
        {success && <div style={styles.successBox}>{success}</div>}

        {!restaurant ? (
          <div style={styles.createWrapper}>
            <div style={styles.createCard}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Crear restaurante</h3>
                  <p style={styles.sectionText}>
                    Antes de gestionar productos, ventas y finanzas, registra la información base del negocio.
                  </p>
                </div>
              </div>

              <div style={styles.logoSection}>
                <div style={styles.logoPreviewLarge}>
                  {form.logo_url ? (
                    <img src={form.logo_url} alt="Logo preview" style={styles.logoImg} />
                  ) : (
                    <div style={styles.logoPlaceholder}>LOGO</div>
                  )}
                </div>
                <div style={styles.logoActions}>
                  <label style={styles.uploadBtn}>
                    {uploading ? "Subiendo..." : "Subir Logo"}
                    <input type="file" hidden accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
                  </label>
                  {form.logo_url && (
                    <button style={styles.removeBtn} onClick={() => handleChange("logo_url", "")}>Eliminar</button>
                  )}
                </div>
              </div>

              <div style={styles.formGrid}>
                <div style={styles.fullWidth}>
                  <label style={styles.label}>Nombre</label>
                  <input
                    style={styles.input}
                    placeholder="Nombre del restaurante"
                    value={form.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                  />
                </div>

                <div>
                  <label style={styles.label}>Correo</label>
                  <input
                    style={styles.input}
                    placeholder="correo@restaurante.com"
                    value={form.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                  />
                </div>

                <div>
                  <label style={styles.label}>Teléfono</label>
                  <input
                    style={styles.input}
                    placeholder="3001234567"
                    value={form.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                  />
                </div>

                <div style={styles.fullWidth}>
                  <label style={styles.label}>Dirección</label>
                  <input
                    style={styles.input}
                    placeholder="Dirección del negocio"
                    value={form.address}
                    onChange={(e) => handleChange("address", e.target.value)}
                  />
                </div>
              </div>

              <button
                onClick={createRestaurant}
                disabled={saving}
                style={styles.primaryButtonWide}
              >
                {saving ? "Creando..." : "Crear restaurante"}
              </button>
            </div>
          </div>
        ) : (
          <div style={styles.grid}>
            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Información general</h3>
                  <p style={styles.sectionText}>
                    Define la identidad visible y los datos de contacto de tu restaurante.
                  </p>
                </div>
              </div>

              {!editing ? (
                <div style={styles.infoList}>
                  <div style={styles.infoRow}>
                    <span style={styles.infoLabel}>Nombre</span>
                    <strong style={styles.infoValue}>{restaurant.name}</strong>
                  </div>

                  <div style={styles.infoRow}>
                    <span style={styles.infoLabel}>Correo</span>
                    <strong style={styles.infoValue}>{restaurant.email}</strong>
                  </div>

                  <div style={styles.infoRow}>
                    <span style={styles.infoLabel}>Teléfono</span>
                    <strong style={styles.infoValue}>
                      {restaurant.phone || "No registrado"}
                    </strong>
                  </div>

                  <div style={styles.addressCard}>
                    <span style={styles.infoLabel}>Dirección</span>
                    <p style={styles.addressText}>
                      {restaurant.address || "No registrada"}
                    </p>
                  </div>
                </div>
              ) : (
                <div style={styles.formGrid}>
                  <div style={styles.fullWidth}>
                    <div style={styles.logoSection}>
                      <div style={styles.logoPreviewLarge}>
                        {form.logo_url ? (
                          <img src={form.logo_url} alt="Logo preview" style={styles.logoImg} />
                        ) : (
                          <div style={styles.logoPlaceholder}>LOGO</div>
                        )}
                      </div>
                      <div style={styles.logoActions}>
                        <label style={styles.uploadBtn}>
                          {uploading ? "Cambiando..." : "Cambiar Logo"}
                          <input type="file" hidden accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
                        </label>
                        {form.logo_url && (
                          <button style={styles.removeBtn} onClick={() => handleChange("logo_url", "")}>Eliminar</button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Nombre</label>
                    <input
                      style={styles.input}
                      value={form.name}
                      onChange={(e) => handleChange("name", e.target.value)}
                    />
                  </div>

                  <div>
                    <label style={styles.label}>Correo</label>
                    <input
                      style={styles.input}
                      value={form.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                    />
                  </div>

                  <div>
                    <label style={styles.label}>Teléfono</label>
                    <input
                      style={styles.input}
                      value={form.phone}
                      onChange={(e) => handleChange("phone", e.target.value)}
                    />
                  </div>

                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Dirección</label>
                    <input
                      style={styles.input}
                      value={form.address}
                      onChange={(e) => handleChange("address", e.target.value)}
                    />
                  </div>

                  <div style={styles.fullWidth}>
                    <label style={styles.label}>PIN del Mesero (4 dígitos)</label>
                    <input
                      style={styles.input}
                      maxLength={4}
                      value={form.waiter_pin}
                      onChange={(e) => handleChange("waiter_pin", e.target.value.replace(/\D/g, ""))}
                    />
                  </div>
                  <div style={styles.fullWidth}>
                    <label style={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={form.active}
                        onChange={(e) => handleChange("active", e.target.checked)}
                      />
                      <span>Restaurante activo</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.sectionTitle}>Estado del sistema</h3>
                  <p style={styles.sectionText}>
                    Revisa datos técnicos y el estado general del negocio dentro de la plataforma.
                  </p>
                </div>
              </div>

              <div style={styles.statusGrid}>
                <div style={styles.statusCard}>
                  <span style={styles.statusLabel}>ID</span>
                  <strong style={styles.statusValue}>{restaurant.id}</strong>
                </div>

                <div style={styles.statusCard}>
                  <span style={styles.statusLabel}>Estado</span>
                  <strong
                    style={{
                      ...styles.statusValue,
                      color: restaurant.active ? "#15803d" : "#b91c1c",
                    }}
                  >
                    {restaurant.active ? "Activo" : "Inactivo"}
                  </strong>
                </div>

                <div style={styles.statusCard}>
                  <span style={styles.statusLabel}>Creado</span>
                  <strong style={styles.statusValue}>
                    {new Date(restaurant.created_at).toLocaleString()}
                  </strong>
                </div>
              </div>

              <div style={styles.noteBox}>
                Esta sección sirve como base de configuración para el resto del sistema: POS, órdenes, productos, finanzas y analítica.
              </div>

              <div style={{...styles.card, marginTop: 20}}>
                <h3 style={styles.sectionTitle}>Acceso Meseros</h3>
                <p style={styles.sectionText}>Link directo para que los meseros envíen comandas desde sus teléfonos.</p>
                
                <div style={styles.portalLinkBox}>
                  <code style={styles.linkCode}>
                    {`${window.location.origin}/waiter-portal/${restaurant.id}`}
                  </code>
                  <button 
                    style={styles.copyBtn}
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/waiter-portal/${restaurant.id}`);
                      toast.success("Link copiado al portapapeles");
                    }}
                  >
                    Copiar Link
                  </button>
                </div>
                <div style={styles.pinDisplay}>
                  <span>PIN Actual:</span>
                  <strong>{restaurant.waiter_pin}</strong>
                </div>
              </div>
            </div>
          </div>
        )}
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
  createWrapper: {
    display: "flex",
    justifyContent: "center",
  },
  createCard: {
    width: "100%",
    maxWidth: "760px",
    background: "var(--surface)",
    padding: "26px",
    borderRadius: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
    gap: "20px",
  },
  card: {
    background: "var(--surface)",
    padding: "24px",
    borderRadius: "22px",
    border: "1px solid var(--border)",
    boxShadow: "var(--shadow-sm)",
  },
  cardHeader: {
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
  logoSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "16px",
    marginBottom: "24px",
    padding: "20px",
    background: "var(--bg-soft)",
    borderRadius: "16px",
    border: "1px dashed var(--border-strong)",
  },
  logoPreviewLarge: {
    width: "120px",
    height: "120px",
    borderRadius: "20px",
    overflow: "hidden",
    background: "var(--surface)",
    border: "2px solid var(--border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  logoImg: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  logoPlaceholder: {
    fontSize: "14px",
    fontWeight: "700",
    color: "var(--text-muted)",
  },
  logoActions: {
    display: "flex",
    gap: "10px",
  },
  uploadBtn: {
    padding: "8px 16px",
    borderRadius: "10px",
    background: "var(--primary)",
    color: "var(--bg)",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
  },
  removeBtn: {
    padding: "8px 16px",
    borderRadius: "10px",
    background: "transparent",
    border: "1px solid var(--danger)",
    color: "var(--danger)",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "14px",
  },
  fullWidth: {
    gridColumn: "1 / -1",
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
    boxSizing: "border-box",
    background: "var(--surface)",
    color: "var(--text)",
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
    marginTop: "18px",
    padding: "14px 16px",
    borderRadius: "14px",
    border: "none",
    background: "var(--primary)",
    color: "var(--bg)",
    cursor: "pointer",
    fontWeight: "700",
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
  infoList: {
    display: "grid",
    gap: "14px",
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    alignItems: "center",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "14px 16px",
  },
  infoLabel: {
    color: "var(--text-muted)",
    fontSize: "14px",
  },
  infoValue: {
    color: "var(--text)",
    textAlign: "right",
  },
  addressCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "14px",
    padding: "14px 16px",
    display: "grid",
    gap: "8px",
  },
  addressText: {
    margin: 0,
    color: "var(--text)",
    lineHeight: 1.6,
  },
  statusGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "14px",
  },
  statusCard: {
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    borderRadius: "16px",
    padding: "16px",
    display: "grid",
    gap: "8px",
  },
  statusLabel: {
    color: "var(--text-muted)",
    fontSize: "13px",
  },
  statusValue: {
    color: "var(--text)",
    fontSize: "18px",
  },
  noteBox: {
    marginTop: "18px",
    background: "var(--primary-soft)",
    padding: "14px",
    borderRadius: "14px",
    border: "1px solid var(--primary)",
    color: "var(--primary)",
    lineHeight: 1.6,
  },
  errorBox: {
    background: "var(--danger-soft)",
    padding: "12px",
    borderRadius: "12px",
    color: "var(--danger)",
    marginBottom: "12px",
    border: "1px solid var(--danger)",
  },
  successBox: {
    background: "var(--success-soft)",
    padding: "12px",
    borderRadius: "12px",
    color: "var(--success)",
    marginBottom: "12px",
    border: "1px solid var(--success)",
  },
  emptyState: {
    padding: "20px",
  },
  portalLinkBox: {
    marginTop: 20,
    background: "rgba(255,255,255,0.03)",
    padding: 16,
    borderRadius: 14,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    border: "1px solid var(--border)",
  },
  linkCode: {
    color: "var(--primary)",
    fontSize: 13,
    wordBreak: "break-all",
  },
  copyBtn: {
    background: "var(--primary)",
    border: "none",
    color: "#000",
    padding: "8px 14px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  pinDisplay: {
    marginTop: 14,
    fontSize: 14,
    color: "var(--text-muted)",
    display: "flex",
    gap: 8,
  },
};

export default Restaurant;