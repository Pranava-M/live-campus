import { Client } from "@stomp/stompjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage, wsUrl } from "./api";

/**
 * Loads `path` once, then keeps it fresh from the WebSocket `topic`.
 * If the socket is down it falls back to polling every 15 seconds.
 */
export function useLiveTopic<T>(path: string, topic: string) {
  const [data, setData] = useState<T | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveRef = useRef(false);

  const refetch = useCallback(async () => {
    try {
      setData(await api<T>(path, { auth: false }));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [path]);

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
        client.subscribe(topic, (msg) => {
          try {
            setData(JSON.parse(msg.body) as T);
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
  }, [refetch, topic]);

  return { data, live, error, refetch };
}
