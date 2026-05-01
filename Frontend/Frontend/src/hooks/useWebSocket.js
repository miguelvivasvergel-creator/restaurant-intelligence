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
      // Determinar protocolo (ws o wss)
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = window.location.hostname === "localhost" 
        ? "localhost:8000" 
        : `${window.location.hostname}:8000`;

      const wsUrl = `${protocol}//${host}/ws/${restaurantId}`;
      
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
        reconnectTimeoutRef.current = setTimeout(connect, 3000);
      };

      ws.onerror = (err) => {
        console.error("Error en WebSocket:", err);
        ws.close();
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
