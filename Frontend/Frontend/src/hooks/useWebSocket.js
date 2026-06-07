import { useEffect, useRef } from "react";
import api from "../api/api";

/**
 * Hook para manejar la conexión WebSocket en tiempo real
 * @param {number} restaurantId - ID del restaurante
 * @param {Function} onMessage - Callback cuando llega un mensaje
 */
export const useWebSocket = (restaurantId, onMessage) => {
  const socketRef = useRef(null);
  const onMessageRef = useRef(onMessage);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);

  // Mantener el ref actualizado con la última versión del callback
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!restaurantId) return;

    // Backoff exponencial con tope: 1s, 2s, 4s, 8s, 16s, 30s (máx)
    const getBackoffDelay = () => {
      const base = Math.min(30000, 1000 * 2 ** reconnectAttemptsRef.current);
      // Jitter para evitar reconexiones sincronizadas de muchos clientes
      return base + Math.random() * 500;
    };

    const connect = async () => {
      // Determinar la URL del API
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";
      // Convertir http/https a ws/wss
      const wsBaseUrl = apiUrl.replace(/^http/, "ws");
      const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");

      // BUG 2: No conectar si no hay token (evita WS con token=null → 403)
      if (!token) return;

      const wsUrl = `${wsBaseUrl}/ws/${restaurantId}?token=${token}`;
      
      console.log(`Conectando a WebSocket: ${wsUrl}`);
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (onMessageRef.current) onMessageRef.current(data);
        } catch (err) {
          console.error("Error al procesar mensaje WS:", err);
        }
      };

      ws.onopen = () => {
        console.log("WebSocket conectado ✅");
        reconnectAttemptsRef.current = 0; // Reset del backoff tras conexión exitosa
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      ws.onclose = async () => {
        const delay = getBackoffDelay();
        console.log(`WebSocket desconectado ❌. Reintentando en ${Math.round(delay)}ms...`);
        // Si el token está expirado, forzar un refresh usando el interceptor HTTP.
        try {
            await api.get("/auth/me");
        } catch (e) {
            console.error("No se pudo refrescar el token para el WebSocket.", e);
        }
        reconnectAttemptsRef.current += 1;
        reconnectTimeoutRef.current = setTimeout(connect, delay);
      };

      ws.onerror = (err) => {
        console.error("Error en WebSocket:", err);
      };
    };

    connect();

    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (socketRef.current) {
        // Evitar que el onclose dispare una reconexión al desmontar
        socketRef.current.onclose = null;
        socketRef.current.close();
      }
    };
  }, [restaurantId]);

  return socketRef.current;
};
