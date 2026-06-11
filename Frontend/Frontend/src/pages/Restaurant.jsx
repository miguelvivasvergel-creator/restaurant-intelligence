import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "../components/Layout";
import PageHeader from "../components/ui/PageHeader";
import SectionCard from "../components/ui/SectionCard";
import MetricCard from "../components/ui/MetricCard";
import { restaurantService } from "../services/restaurantService";
import { imageService } from "../services/imageService";
import { toast } from "../store/useToastStore";
import AppearancePanel from "../components/AppearancePanel";
import TableQRSection from "../components/ui/TableQRSection";
import BillingSettings from "../components/ui/BillingSettings";
import { IconBot } from "../components/ui/Icons";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICONS
   ═══════════════════════════════════════════════════════════════════ */
const IconEdit = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4z"/>
  </svg>
);

const IconCopy = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const IconUpload = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
  </svg>
);

const IconClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const IconSave = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>
  </svg>
);

const IconTrash = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
  </svg>
);

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  address: "",
  logo_url: "",
  active: true,
  waiter_pin: "1234",
  whatsapp_phone_number_id: "",
  whatsapp_access_token: "",
  primary_color: "#FF5733",
  gallery_urls: "",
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
          transfer_instructions: currentRestaurant.transfer_instructions || "",
          whatsapp_phone_number_id: currentRestaurant.whatsapp_phone_number_id || "",
          whatsapp_access_token: "",
          primary_color: currentRestaurant.primary_color || "#FF5733",
          gallery_urls: currentRestaurant.gallery_urls || "",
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
        transfer_instructions: form.transfer_instructions.trim() || null,
        whatsapp_phone_number_id: form.whatsapp_phone_number_id.trim() || null,
        primary_color: form.primary_color || "#FF5733",
        gallery_urls: form.gallery_urls || null,
      };

      if (form.whatsapp_access_token.trim()) {
        payload.whatsapp_access_token = form.whatsapp_access_token.trim();
      }

      const data = await restaurantService.update(restaurant.id, payload);

      setRestaurant(data);
      setForm({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        logo_url: data.logo_url || "",
        waiter_pin: data.waiter_pin || "1234",
        transfer_instructions: data.transfer_instructions || "",
        whatsapp_phone_number_id: data.whatsapp_phone_number_id || "",
        whatsapp_access_token: "",
        primary_color: data.primary_color || "#FF5733",
        gallery_urls: data.gallery_urls || "",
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
      transfer_instructions: restaurant.transfer_instructions || "",
      whatsapp_phone_number_id: restaurant.whatsapp_phone_number_id || "",
      whatsapp_access_token: "",
      primary_color: restaurant.primary_color || "#FF5733",
      gallery_urls: restaurant.gallery_urls || "",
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

  // ── Galería del carrusel ────────────────────────────────────────────────────
  // Se guardan URLs cortas (subidas a ImgBB), NUNCA base64 incrustado. El filtro
  // ^https? descarta cualquier data:base64 que hubiera quedado atascado.
  const parseGallery = (raw) => {
    if (!raw) return [];
    const s = String(raw).trim();
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.filter(Boolean);
    } catch { /* no es JSON, probar CSV */ }
    return s.split(",").map((x) => x.trim()).filter(Boolean);
  };
  const galleryList = parseGallery(form.gallery_urls).filter((u) => /^https?:\/\//i.test(u));

  const handleGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      setUploading(true);
      const urls = [];
      for (const file of files) {
        const url = await imageService.uploadImage(file);
        if (url) urls.push(url);
      }
      const next = [...galleryList, ...urls];
      handleChange("gallery_urls", JSON.stringify(next));
      toast.success(`${urls.length} imagen(es) subida(s)`);
    } catch {
      toast.error("Error al subir imágenes de la galería");
    } finally {
      setUploading(false);
      e.target.value = ""; // permitir volver a elegir el mismo archivo
    }
  };

  const removeGalleryImage = (idx) => {
    const next = galleryList.filter((_, i) => i !== idx);
    handleChange("gallery_urls", JSON.stringify(next));
  };

  useEffect(() => {
    getRestaurant();
  }, []);

  if (loading) {
    return (
      <Layout>
        <div style={styles.loadingWrapper}>
          <span style={styles.spinner} />
          Cargando perfil del restaurante...
        </div>
      </Layout>
    );
  }

  // Define Page Header Actions
  const headerActions = restaurant ? (
    <div style={styles.headerActions}>
      {!editing ? (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          style={styles.primaryButton}
          onClick={() => {
            setEditing(true);
            setError("");
            setSuccess("");
          }}
        >
          <IconEdit /> Editar Información
        </motion.button>
      ) : (
        <>
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={styles.secondaryButton} 
            onClick={cancelEdit}
          >
            <IconClose /> Cancelar
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={styles.primaryButton}
            onClick={updateRestaurant}
            disabled={saving}
          >
            <IconSave /> {saving ? "Guardando..." : "Guardar Cambios"}
          </motion.button>
        </>
      )}
    </div>
  ) : null;

  return (
    <Layout>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        style={styles.container}
      >
        <PageHeader
          title="Mi Restaurante"
          description="Configura la identidad corporativa de tu negocio, administra información de contacto y obtén links de acceso para tu equipo."
          actions={headerActions}
        />

        {error && <div style={styles.errorBox}>{error}</div>}
        {success && <div style={styles.successBox}>{success}</div>}

        {!restaurant ? (
          <div style={styles.createWrapper}>
            <SectionCard 
              title="Registrar tu Restaurante"
              description="Antes de utilizar las herramientas operativas y financieras, ingresa los datos esenciales de tu establecimiento."
            >
              <div style={styles.logoSection}>
                <div style={styles.logoPreviewLarge}>
                  {form.logo_url ? (
                    <img src={form.logo_url} alt="Logo" style={styles.logoImg} />
                  ) : (
                    <div style={styles.logoPlaceholder}>RIVELIS</div>
                  )}
                </div>
                <div style={styles.logoActions}>
                  <label style={styles.uploadBtn}>
                    <IconUpload /> {uploading ? "Subiendo..." : "Subir Logo"}
                    <input type="file" hidden accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
                  </label>
                  {form.logo_url && (
                    <button style={styles.removeBtn} onClick={() => handleChange("logo_url", "")}>
                      <IconTrash /> Eliminar
                    </button>
                  )}
                </div>
              </div>

              <div style={styles.formGrid}>
                <div style={styles.fullWidth}>
                  <label style={styles.label}>Nombre Comercial *</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. La Cabrera Restaurante"
                    value={form.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                  />
                </div>

                <div>
                  <label style={styles.label}>Email de Contacto *</label>
                  <input
                    style={styles.input}
                    type="email"
                    placeholder="Ej. contacto@lacabrera.com"
                    value={form.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                  />
                </div>

                <div>
                  <label style={styles.label}>Teléfono</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. 3001234567"
                    value={form.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                  />
                </div>

                <div style={styles.fullWidth}>
                  <label style={styles.label}>Dirección Física</label>
                  <input
                    style={styles.input}
                    placeholder="Ej. Calle 85 # 12-45, Bogotá"
                    value={form.address}
                    onChange={(e) => handleChange("address", e.target.value)}
                  />
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={createRestaurant}
                disabled={saving}
                style={styles.primaryButtonWide}
              >
                {saving ? "Creando registro..." : "Crear e inicializar restaurante"}
              </motion.button>
            </SectionCard>
          </div>
        ) : (
          <>
          <div style={styles.grid}>
            {/* Left: General Info */}
            <SectionCard
              title="Información General"
              description={editing ? "Modifica los campos del formulario y guarda los cambios." : "Ficha de identidad comercial del negocio."}
            >
              <AnimatePresence mode="wait">
                {!editing ? (
                  <motion.div
                    key="view"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    style={styles.infoList}
                  >
                    <div style={styles.logoViewBox}>
                      <div style={styles.logoPreviewLarge}>
                        {restaurant.logo_url ? (
                          <img src={restaurant.logo_url} alt="Logo" style={styles.logoImg} />
                        ) : (
                          <div style={styles.logoPlaceholder}>SIN LOGO</div>
                        )}
                      </div>
                    </div>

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

                    <div style={styles.infoRow}>
                      <span style={styles.infoLabel}>Bot WhatsApp</span>
                      <strong style={{...styles.infoValue, color: restaurant.has_whatsapp_token ? "#0F766E" : "var(--text-muted)"}}>
                        {restaurant.has_whatsapp_token ? (<><IconBot size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Conectado</>) : "No configurado"}
                      </strong>
                    </div>

                    {restaurant.whatsapp_phone_number_id && (
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>WhatsApp ID</span>
                        <strong style={styles.infoValue}>{restaurant.whatsapp_phone_number_id}</strong>
                      </div>
                    )}

                    <div style={styles.addressCard}>
                      <span style={styles.infoLabel}>Dirección</span>
                      <p style={styles.addressText}>
                        {restaurant.address || "No registrada"}
                      </p>
                    </div>

                    <div style={styles.addressCard}>
                      <span style={styles.infoLabel}>Instrucciones de Transferencia</span>
                      <p style={{ ...styles.addressText, whiteSpace: "pre-line" }}>
                        {restaurant.transfer_instructions || "No configuradas"}
                      </p>
                    </div>

                    <div style={styles.infoRow}>
                      <span style={styles.infoLabel}>Color Principal</span>
                      <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                        <div style={{width: 20, height: 20, borderRadius: '4px', backgroundColor: restaurant.primary_color || "#FF5733"}} />
                        <strong style={styles.infoValue}>{restaurant.primary_color || "#FF5733"}</strong>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="edit"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    style={styles.formGrid}
                  >
                    <div style={styles.fullWidth}>
                      <div style={styles.logoSection}>
                        <div style={styles.logoPreviewLarge}>
                          {form.logo_url ? (
                            <img src={form.logo_url} alt="Logo" style={styles.logoImg} />
                          ) : (
                            <div style={styles.logoPlaceholder}>RIVELIS</div>
                          )}
                        </div>
                        <div style={styles.logoActions}>
                          <label style={styles.uploadBtn}>
                            <IconUpload /> {uploading ? "Subiendo..." : "Cambiar Logo"}
                            <input type="file" hidden accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
                          </label>
                          {form.logo_url && (
                            <button style={styles.removeBtn} onClick={() => handleChange("logo_url", "")}>
                              <IconTrash /> Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Nombre Comercial *</label>
                      <input
                        style={styles.input}
                        value={form.name}
                        onChange={(e) => handleChange("name", e.target.value)}
                      />
                    </div>

                    <div>
                      <label style={styles.label}>Correo de Contacto *</label>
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
                      <label style={styles.label}>PIN del Comandero (4 dígitos)</label>
                      <input
                        style={styles.input}
                        maxLength={4}
                        value={form.waiter_pin}
                        onChange={(e) => handleChange("waiter_pin", e.target.value.replace(/\D/g, ""))}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Instrucciones de Transferencia Bancaria</label>
                      <textarea
                        style={styles.textarea}
                        placeholder="Ingresa los datos para que tus clientes te transfieran (Nequi, Bancolombia, etc.). Esta información se le enviará automáticamente por WhatsApp."
                        rows={3}
                        value={form.transfer_instructions}
                        onChange={(e) => handleChange("transfer_instructions", e.target.value)}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <h4 style={{ margin: "16px 0 8px 0", color: "var(--text)" }}>Integración WhatsApp (Meta)</h4>
                    </div>
                    
                    <div style={styles.fullWidth}>
                      <label style={styles.label}>WhatsApp Phone Number ID</label>
                      <input
                        style={styles.input}
                        placeholder="Ej. 105484008105377"
                        value={form.whatsapp_phone_number_id}
                        onChange={(e) => handleChange("whatsapp_phone_number_id", e.target.value)}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>WhatsApp Access Token</label>
                      <input
                        style={styles.input}
                        type="password"
                        placeholder={restaurant.has_whatsapp_token ? "Token ya configurado. Escribe aquí para reemplazarlo" : "Pega tu Token Permanente de Meta aquí"}
                        value={form.whatsapp_access_token}
                        onChange={(e) => handleChange("whatsapp_access_token", e.target.value)}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <h4 style={{ margin: "16px 0 8px 0", color: "var(--text)" }}>Personalización Menú Público</h4>
                    </div>

                    <div>
                      <label style={styles.label}>Color Principal (Hex)</label>
                      <input
                        type="color"
                        style={{...styles.input, padding: '4px', height: '42px', cursor: 'pointer'}}
                        value={form.primary_color}
                        onChange={(e) => handleChange("primary_color", e.target.value)}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Carrusel de Imágenes del Menú</label>
                      {galleryList.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
                          {galleryList.map((url, i) => (
                            <div key={i} style={{ position: "relative", width: 84, height: 84, borderRadius: 10, overflow: "hidden", border: "1px solid var(--border)" }}>
                              <img src={url} alt={`Galería ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                              <button
                                type="button"
                                onClick={() => removeGalleryImage(i)}
                                title="Quitar"
                                style={{ position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: "50%", border: "none", background: "rgba(220,38,38,0.92)", color: "#fff", fontWeight: 900, fontSize: 13, cursor: "pointer", lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center" }}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <label
                        style={{
                          display: "inline-flex", alignItems: "center", gap: 8,
                          padding: "10px 16px", borderRadius: 10, cursor: uploading ? "wait" : "pointer",
                          background: "var(--primary-soft)", color: "var(--primary-strong)",
                          border: "1px solid rgba(13,148,136,0.25)", fontWeight: 700, fontSize: 13,
                          opacity: uploading ? 0.7 : 1, pointerEvents: uploading ? "none" : "auto",
                        }}
                      >
                        <IconUpload /> {uploading ? "Subiendo..." : "Subir imágenes"}
                        <input type="file" hidden accept="image/*" multiple onChange={handleGalleryUpload} disabled={uploading} />
                      </label>
                      <span style={{ display: "block", fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                        Se suben a la nube y se guardan como enlaces. Aparecen en el carrusel del menú público.
                      </span>
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={form.active}
                          onChange={(e) => handleChange("active", e.target.checked)}
                          style={styles.checkbox}
                        />
                        <span>Habilitar operaciones comerciales en este restaurante</span>
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </SectionCard>

            {/* Right: Technical info and Portal Link */}
            <div style={styles.rightColumn}>
              <SectionCard
                title="Estado del Sistema"
                description="Parámetros e identificadores clave de base de datos para la plataforma."
              >
                <div style={styles.statusGrid}>
                  <div style={styles.statusCard}>
                    <span style={styles.statusLabel}>Código de tu restaurante</span>
                    <span style={styles.uuidText}>{restaurant.id}</span>
                  </div>

                  <div style={styles.statusCard}>
                    <span style={styles.statusLabel}>Estado</span>
                    <div style={styles.statusBadgeWrapper}>
                      <span
                        style={{
                          ...styles.statusValue,
                          color: restaurant.active ? "#0F766E" : "#DC2626",
                          background: restaurant.active ? "rgba(13,148,136,0.12)" : "rgba(220,38,38,0.12)",
                          border: restaurant.active ? "1px solid rgba(13,148,136,0.2)" : "1px solid rgba(220,38,38,0.2)",
                        }}
                      >
                        {restaurant.active ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                  </div>

                  <div style={styles.statusCard}>
                    <span style={styles.statusLabel}>Fecha de Alta</span>
                    <strong style={styles.statusTextVal}>
                      {new Date(restaurant.created_at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}
                    </strong>
                  </div>
                </div>

                <div style={styles.noteBox}>
                  Este código identifica tu restaurante dentro de Rivelis (aparece en los enlaces del menú y los portales). No necesitas compartirlo con nadie.
                </div>
              </SectionCard>

              <div style={{ marginTop: 24 }}>
                <SectionCard
                  title="Acceso de Meseros"
                  description="Enlace dedicado para que el personal de servicio registre órdenes directamente desde sus teléfonos móviles."
                >
                  <div style={styles.portalLinkBox}>
                    <code style={styles.linkCode}>
                      {`${window.location.origin}/waiter-portal/${restaurant.id}`}
                    </code>
                    <motion.button 
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      style={styles.copyBtn}
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/waiter-portal/${restaurant.id}`);
                        toast.success("Enlace copiado correctamente");
                      }}
                      title="Copiar enlace"
                    >
                      <IconCopy /> Copiar Link
                    </motion.button>
                  </div>
                  
                  <div style={styles.pinDisplay}>
                    <span style={styles.pinLabel}>PIN de validación activo:</span>
                    <strong style={styles.pinCode}>{restaurant.waiter_pin}</strong>
                  </div>
                </SectionCard>
              </div>

              <div style={{ marginTop: 24 }}>
                <BillingSettings restaurant={restaurant} />
              </div>

              <div style={{ marginTop: 24 }}>
                <TableQRSection
                  restaurantId={restaurant.id}
                  restaurantName={restaurant.name}
                />
              </div>
            </div>
          </div>

          <AppearancePanel
            restaurantId={restaurant.id}
            initialConfig={restaurant.theme_config}
          />
          </>
        )}
      </motion.div>
    </Layout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  container: { display: "flex", flexDirection: "column", gap: 10 },
  loadingWrapper: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 80,
    gap: 16,
    color: "var(--text-muted)",
    fontSize: 15,
  },
  spinner: {
    width: 26,
    height: 26,
    border: "3px solid var(--border)",
    borderTop: "3px solid var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  headerActions: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
  },
  createWrapper: {
    display: "flex",
    justifyContent: "center",
    width: "100%",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "1.1fr 0.9fr",
    gap: 24,
    alignItems: "start",
  },
  rightColumn: {
    display: "flex",
    flexDirection: "column",
  },
  logoViewBox: {
    display: "flex",
    justifyContent: "center",
    padding: "20px 0",
    borderBottom: "1px solid var(--border)",
    marginBottom: 8,
  },
  logoSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
    marginBottom: 24,
    padding: 24,
    background: "rgba(255,255,255,0.01)",
    borderRadius: 20,
    border: "1px dashed var(--border)",
  },
  logoPreviewLarge: {
    width: 110,
    height: 110,
    borderRadius: 22,
    overflow: "hidden",
    background: "var(--bg-soft)",
    border: "1px solid var(--border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "var(--shadow-sm)",
  },
  logoImg: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  logoPlaceholder: {
    fontSize: 13,
    fontWeight: "800",
    color: "var(--text-muted)",
    letterSpacing: "0.1em",
  },
  logoActions: {
    display: "flex",
    gap: 10,
  },
  uploadBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 16px",
    borderRadius: 10,
    background: "var(--primary)",
    color: "#fff",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "0 2px 8px rgba(13,148,136,0.2)",
  },
  removeBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 16px",
    borderRadius: 10,
    background: "rgba(220,38,38,0.1)",
    border: "1px solid rgba(220,38,38,0.2)",
    color: "#DC2626",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 16,
  },
  fullWidth: {
    gridColumn: "1 / -1",
  },
  label: {
    display: "block",
    marginBottom: 6,
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s, box-shadow 0.2s",
  },
  textarea: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    boxSizing: "border-box",
    background: "var(--bg-soft)",
    color: "var(--text)",
    fontSize: 14,
    outline: "none",
    fontFamily: "inherit",
    resize: "vertical",
    transition: "border-color 0.2s, box-shadow 0.2s",
  },
  checkboxLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 10,
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "12px 16px",
    color: "var(--text)",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
    boxSizing: "border-box",
  },
  checkbox: {
    cursor: "pointer",
    width: 16,
    height: 16,
    accentColor: "var(--primary)",
  },
  primaryButton: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(13,148,136,0.15)",
  },
  primaryButtonWide: {
    width: "100%",
    marginTop: 20,
    padding: "14px",
    borderRadius: 12,
    border: "none",
    background: "var(--primary)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14,
    boxShadow: "0 4px 12px rgba(13,148,136,0.2)",
  },
  secondaryButton: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "10px 16px",
    borderRadius: 12,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 14,
  },
  infoList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "center",
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "14px 16px",
  },
  infoLabel: {
    color: "var(--text-muted)",
    fontSize: 13,
  },
  infoValue: {
    color: "var(--text)",
    textAlign: "right",
  },
  addressCard: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "14px 16px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  addressText: {
    margin: 0,
    color: "var(--text)",
    lineHeight: 1.5,
    fontSize: 14,
  },
  statusGrid: {
    display: "flex",
    flexDirection: "column",
    gap: 14,
  },
  statusCard: {
    background: "rgba(255,255,255,0.01)",
    border: "1px solid var(--border)",
    borderRadius: 16,
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  statusLabel: {
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  uuidText: {
    fontFamily: "monospace",
    color: "var(--primary)",
    fontSize: 13,
    wordBreak: "break-all",
  },
  statusBadgeWrapper: {
    display: "flex",
  },
  statusValue: {
    fontSize: 12,
    fontWeight: 700,
    padding: "3px 10px",
    borderRadius: 8,
  },
  statusTextVal: {
    color: "var(--text)",
    fontSize: 13,
  },
  noteBox: {
    marginTop: 18,
    background: "rgba(13,148,136,0.06)",
    padding: "12px 16px",
    borderRadius: 12,
    border: "1px solid rgba(13,148,136,0.2)",
    color: "var(--primary)",
    fontSize: 13,
    lineHeight: 1.5,
  },
  errorBox: {
    background: "rgba(220,38,38,0.12)",
    padding: 12,
    borderRadius: 12,
    color: "#DC2626",
    marginBottom: 12,
    border: "1px solid rgba(220,38,38,0.2)",
    fontSize: 14,
  },
  successBox: {
    background: "rgba(13,148,136,0.12)",
    padding: 12,
    borderRadius: 12,
    color: "#0F766E",
    marginBottom: 12,
    border: "1px solid rgba(13,148,136,0.2)",
    fontSize: 14,
  },
  portalLinkBox: {
    marginTop: 12,
    background: "var(--bg-soft)",
    padding: 14,
    borderRadius: 12,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    border: "1px solid var(--border)",
  },
  linkCode: {
    color: "var(--primary)",
    fontSize: 12,
    fontFamily: "monospace",
    wordBreak: "break-all",
    flex: 1,
  },
  copyBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    background: "var(--primary)",
    border: "none",
    color: "#fff",
    padding: "8px 14px",
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    boxShadow: "0 2px 6px rgba(13,148,136,0.2)",
  },
  pinDisplay: {
    marginTop: 14,
    fontSize: 13,
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  pinLabel: {
    fontSize: 13,
  },
  pinCode: {
    background: "rgba(255,255,255,0.05)",
    padding: "3px 10px",
    borderRadius: 6,
    border: "1px solid var(--border)",
    color: "var(--text)",
    fontFamily: "monospace",
    fontSize: 14,
    letterSpacing: "0.05em",
  },
};

export default Restaurant;