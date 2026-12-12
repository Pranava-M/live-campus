import { Client } from "@stomp/stompjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage, wsUrl } from "./api";
import type { PlaceStatus } from "./types";

/**
 * Loads the crowd snapshot once, then keeps it fresh from the WebSocket.
 * If the socket is down it falls back to polling every 15 seconds.
 */
export function useLivePlaces() {
  const [places, setPlaces] = useState<PlaceStatus[] | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveRef = useRef(false);

  const refetch = useCallback(async () => {
    try {
      setPlaces(await api<PlaceStatus[]>("/api/places", { auth: false }));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void refetch();

    const client = new Client({
      brokerURL: wsUrl(),
      reconnectDelay: 4000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        liveRef.current = true;
        setLive(true);
        client.subscribe("/topic/places", (msg) => {
          try {
            setPlaces(JSON.parse(msg.body) as PlaceStatus[]);
            setError(null);
          } catch {
            /* ignore a malformed frame; the next one will replace it */
          }
        });
        void refetch();
      },
      onWebSocketClose: () => {
        liveRef.current = false;
        setLive(false);
      },
    });
    client.activate();

    const poll = window.setInterval(() => {
      if (!liveRef.current) void refetch();
    }, 15000);

    return () => {
      window.clearInterval(poll);
      void client.deactivate();
    };
  }, [refetch]);

  return { places, live, error, refetch };
}
