import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useWebSocket } from "../hooks/useWebSocket";
import { restaurantService } from "../services/restaurantService";
import { decodeToken } from "../utils/authUtils";
import { IconPizza, IconUserOutline, IconSparkles } from "./ui/Icons";

/**
 * GlobalOrderAlert - Un componente "WOW" que muestra una notificación
 * animada y premium cuando entra un nuevo pedido desde cualquier pantalla.
 */
const GlobalOrderAlert = ({ restaurantId: propId = null }) => {
  const navigate = useNavigate();
  const [restaurantId, setRestaurantId] = useState(propId);
  const [activeAlert, setActiveAlert] = useState(null);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);

  // Cargar ID del restaurante si no se pasó por prop
  useEffect(() => {
    if (propId) {
      setRestaurantId(propId);
      return;
    }

    const fetchId = async () => {
      try {
        const res = await restaurantService.getFirst();
        if (res) setRestaurantId(res.id);
      } catch (err) {
        console.error("Error cargando restaurante para alertas globales:", err);
      }
    };
    fetchId();
  }, [propId]);

  const playNotificationSound = useCallback(() => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // La5
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.1);
      gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.5);
    } catch (err) {
      console.error("Audio block:", err);
    }
  }, []);

  const showOverlay = useCallback((data) => {
    setActiveAlert(data);
    setVisible(true);
    playNotificationSound();

    if (timerRef.current) clearTimeout(timerRef.current);
    
    // Desaparecer automáticamente después de 8 segundos si no se interactúa
    timerRef.current = setTimeout(() => {
      setVisible(false);
      setTimeout(() => setActiveAlert(null), 500); // Limpiar después de la animación de salida
    }, 8000);
  }, [playNotificationSound]);

  useWebSocket(restaurantId, (message) => {
    if (message.type === "SALE_CREATED") {
      showOverlay({
        ...message,
        alertType: "NEW_ORDER"
      });
    } else if (message.type === "SALE_UPDATED" && message.status === "lista") {
      const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
      const decoded = decodeToken(token);
      const localStaff = JSON.parse(sessionStorage.getItem("current_staff") || "null");
      
      const currentStaffId = decoded?.staff_id || localStaff?.id;
      
      // SI el mensaje tiene staff_id, filtramos por el usuario actual
      if (message.staff_id && currentStaffId && currentStaffId !== message.staff_id) {
        console.log("Notificación ignorada: No es para este mesero");
        return;
      }
      
      showOverlay({
        ...message,
        alertType: "ORDER_READY"
      });
    } else if (message.type === "SUPPORT_REQUESTED") {
      showOverlay({
        ...message,
        alertType: "SUPPORT_REQUEST"
      });
    }
  });

  if (!activeAlert) return null;

  const isReady = activeAlert.alertType === "ORDER_READY";
  const isSupport = activeAlert.alertType === "SUPPORT_REQUEST";

  return (
    <div style={{
      ...styles.overlay,
      opacity: visible ? 1 : 0,
      transform: visible ? 'translateY(0)' : 'translateY(-20px)',
      pointerEvents: visible ? 'all' : 'none'
    }}>
      <div style={{ 
        ...styles.card,
        border: isSupport 
          ? '1px solid rgba(220, 38, 38, 0.3)' 
          : isReady 
          ? '1px solid rgba(13, 148, 136, 0.3)' 
          : styles.card.border,
        background: isSupport 
          ? 'rgba(67, 20, 20, 0.95)' 
          : isReady 
          ? 'rgba(6, 78, 59, 0.95)' 
          : styles.card.background
      }}>
        <div style={{ 
          ...styles.iconWrapper, 
          background: isSupport
            ? 'linear-gradient(135deg, #DC2626, #b91c1c)'
            : isReady 
            ? 'linear-gradient(135deg, #0D9488, #059669)' 
            : styles.iconWrapper.background 
        }}>
          <div style={{ 
            ...styles.pulse, 
            borderColor: isSupport ? '#DC2626' : isReady ? '#0D9488' : styles.pulse.borderColor 
          }} />
          <div style={{ color: "#fff", display: "flex" }}>
            {isSupport ? <IconUserOutline size={28} /> : isReady ? <IconPizza size={28} /> : <IconSparkles size={28} />}
          </div>
        </div>
        
        <div style={styles.content}>
          <div style={{ 
            ...styles.badge, 
            color: isSupport ? '#DC2626' : isReady ? '#2DD4BF' : styles.badge.color 
          }}>
            {isSupport ? "SOPORTE REQUERIDO" : isReady ? "¡PEDIDO LISTO!" : "NUEVO PEDIDO PÚBLICO"}
          </div>
          <h3 style={styles.title}>
            {isSupport
              ? `¿Ocurrió algo con ${activeAlert.customer_name || 'un cliente'}?`
              : isReady 
              ? `¡Orden para ${activeAlert.table_number ? `Mesa ${activeAlert.table_number}` : activeAlert.customer_name || 'Cliente'} lista!` 
              : "¡Tienes una nueva orden!"
            }
          </h3>
          <p style={styles.text}>
            {isSupport
              ? `El cliente (${activeAlert.customer_phone}) solicita soporte humano en la caja.`
              : isReady 
              ? `El pedido #${activeAlert.invoice_number?.split('-').pop()} ya salió de cocina.` 
              : activeAlert.payment_method === 'transfer' 
                ? "Nuevo pedido digital: verifica el comprobante de la transferencia."
                : "Acaban de realizar un pedido desde el menú digital."
            }
          </p>
        </div>

        <div style={styles.actions}>
          <button 
            style={styles.dismissBtn} 
            onClick={() => setVisible(false)}
          >
            Cerrar
          </button>
          <button 
            style={styles.actionBtn} 
            onClick={() => {
              setVisible(false);
              navigate("/orders");
            }}
          >
            Ver Detalle
          </button>
        </div>
      </div>
    </div>
  );
};

const styles = {
  overlay: {
    position: 'fixed',
    top: '24px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 9999,
    width: '90%',
    maxWidth: '500px',
    transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
  },
  card: {
    background: 'rgba(15, 23, 42, 0.95)',
    backdropFilter: 'blur(12px)',
    borderRadius: '24px',
    padding: '24px',
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
    border: '1px solid rgba(255,255,255,0.1)',
    color: '#fff',
  },
  iconWrapper: {
    position: 'relative',
    width: '56px',
    height: '56px',
    borderRadius: '16px',
    background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  icon: { fontSize: '28px' },
  pulse: {
    position: 'absolute',
    inset: -4,
    borderRadius: '20px',
    border: '2px solid #2563eb',
    animation: 'alert-pulse 2s infinite',
  },
  content: { flex: 1 },
  badge: {
    fontSize: '10px',
    fontWeight: '900',
    color: '#38bdf8',
    letterSpacing: '1px',
    marginBottom: '4px',
  },
  title: { margin: 0, fontSize: '18px', fontWeight: '800' },
  text: { margin: '4px 0 0 0', fontSize: '14px', color: '#94a3b8' },
  actions: { display: 'flex', flexDirection: 'column', gap: '8px' },
  actionBtn: {
    padding: '10px 16px',
    borderRadius: '12px',
    border: 'none',
    background: '#fff',
    color: '#0f172a',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  dismissBtn: {
    padding: '8px 16px',
    borderRadius: '12px',
    border: '1px solid rgba(255,255,255,0.1)',
    background: 'transparent',
    color: '#94a3b8',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
  }
};

// Insertar animación de pulso en el DOM
const styleTag = document.createElement("style");
styleTag.innerHTML = `
  @keyframes alert-pulse {
    0% { transform: scale(1); opacity: 0.8; }
    50% { transform: scale(1.1); opacity: 0.4; }
    100% { transform: scale(1); opacity: 0.8; }
  }
`;
document.head.appendChild(styleTag);

export default GlobalOrderAlert;
