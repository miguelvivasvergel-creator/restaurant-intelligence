import { useEffect, useRef } from "react";

/**
 * Hook para manejar la conexión WebSocket en tiempo real
 * @param {number} restaurantId - ID del restaurante
 * @param {Function} onMessage - Callback cuando llega un mensaje
 */
export const useWebSocket = (restaurantId, onMessage) => {
  const socketRef = useRef(null);
  const onMessageRef = useRef(onMessage);
  const reconnectTimeoutRef = useRef(null);

  // Mantener el ref actualizado con la última versión del callback
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!restaurantId) return;

    const connect = () => {
      // Determinar la URL del API
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";
      // Convertir http/https a ws/wss
      const wsBaseUrl = apiUrl.replace(/^http/, "ws");
      const token = localStorage.getItem("token");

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
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      ws.onclose = () => {
        console.log("WebSocket desconectado ❌. Intentando reconectar en 3s...");
        // BUG 3: Se eliminó la llamada a /staff/list que causaba 401 en el portal público.
        // La reconexión solo ocurre si hay token (el guard en connect() lo valida).
        reconnectTimeoutRef.current = setTimeout(connect, 3000);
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
