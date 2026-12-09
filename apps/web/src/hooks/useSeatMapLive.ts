import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";

// event-service's Socket.io gateway isn't proxied through the api-gateway — connect to it directly (same as notifications).
const WS_URL = import.meta.env.VITE_EVENT_WS_URL || "http://localhost:3002";

/**
 * Live seat colours: joins the event's room on event-service's /seat-map socket and writes every
 * `seat:update` straight into the ["seat-map-state", eventId] cache, so a seat someone else just
 * held / released / bought changes on screen at once. Returns whether the socket is connected —
 * the caller polls slowly while it is, and fast again if it drops.
 */
export function useSeatMapLive(eventId: string, enabled: boolean): boolean {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled || !eventId) return;
    const socket = io(`${WS_URL}/seat-map`, { transports: ["websocket"] });
    const key = ["seat-map-state", eventId];

    socket.on("connect", () => {
      socket.emit("subscribe", eventId);
      setConnected(true);
      // Anything that changed while we were not subscribed (first load, a reconnect) is picked up here.
      void qc.invalidateQueries({ queryKey: key });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("seat:update", (seat: { id: string; status: string }) => {
      qc.setQueryData<Record<string, string>>(key, (old) => ({ ...(old ?? {}), [seat.id]: seat.status }));
    });

    return () => {
      socket.emit("unsubscribe", eventId);
      socket.disconnect();
      setConnected(false);
    };
  }, [eventId, enabled, qc]);

  return connected;
}
