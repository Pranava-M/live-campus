import { motion } from "framer-motion";
import { Bus, MapPin, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { AuthCard } from "../components/AuthCard";
import { ErrorNotice } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";

const SEND_EVERY_MS = 5000;

type WakeLockLike = { release: () => Promise<void> };

/**
 * The page a driver keeps open on their phone. It sends the phone's location while sharing is on.
 * No account needed: the secret link is the permission.
 */
export default function Drive() {
  const { token = "" } = useParams();
  const [shuttle, setShuttle] = useState<{ name: string; route: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [, tick] = useState(0);
  const watchId = useRef<number | null>(null);
  const lastSentAt = useRef(0);
  const wakeLock = useRef<WakeLockLike | null>(null);

  useEffect(() => {
    api<{ name: string; route: string }>(`/api/drive/${encodeURIComponent(token)}`, { auth: false })
      .then(setShuttle)
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "This driver link doesn't work any more. Ask the campus admin for the new one."
            : errorMessage(e),
        ),
      );
  }, [token]);

  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  const stopWatching = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    void wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
  }, []);

  useEffect(() => stopWatching, [stopWatching]);

  async function start() {
    setError(null);
    if (!window.isSecureContext) {
      setError("Phones only share location on a secure (https) address. Open the driver link from the deployed site.");
      return;
    }
    if (!("geolocation" in navigator)) {
      setError("This browser can't share location. Try Chrome or Safari on the phone.");
      return;
    }
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockLike> } };
      wakeLock.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      /* the screen may dim; sharing still works while the page stays open */
    }
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        setAccuracy(Math.round(pos.coords.accuracy));
        const now = Date.now();
        if (now - lastSentAt.current < SEND_EVERY_MS) return;
        lastSentAt.current = now;
        api(`/api/drive/${encodeURIComponent(token)}/position`, {
          method: "POST",
          auth: false,
          body: { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy },
        })
          .then(() => {
            setLastSent(Date.now());
            setError(null);
          })
          .catch((e) => setError(errorMessage(e)));
      },
      (err) => {
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission is off. Allow location for this site in the browser settings, then tap Start again."
            : "Can't get a location fix right now. Make sure location is on.",
        );
        if (err.code === err.PERMISSION_DENIED) {
          stopWatching();
          setSharing(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }

  async function stop() {
    stopWatching();
    setSharing(false);
    setLastSent(null);
    try {
      await api(`/api/drive/${encodeURIComponent(token)}/position`, { method: "DELETE", auth: false });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const secondsAgo = lastSent ? Math.max(0, Math.round((Date.now() - lastSent) / 1000)) : null;

  return (
    <AuthCard title={shuttle ? shuttle.name : "Driver"} lead={shuttle?.route || "Share this bus's location with students."}>
      {error && (
        <div className="mb-5">
          <ErrorNotice message={error} />
        </div>
      )}
      {shuttle && (
        <div className="flex flex-col items-center text-center">
          <div className="relative grid h-36 w-36 place-items-center">
            {sharing && (
              <>
                <motion.span
                  className="absolute inset-0 rounded-full bg-low/25"
                  animate={{ scale: [0.7, 1.15], opacity: [0.8, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                />
                <motion.span
                  className="absolute inset-0 rounded-full bg-low/20"
                  animate={{ scale: [0.7, 1.15], opacity: [0.8, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut", delay: 0.9 }}
                />
              </>
            )}
            <span className={`relative grid h-24 w-24 place-items-center rounded-full ${sharing ? "bg-low text-white" : "bg-sunken text-muted"}`}>
              <Bus className="h-10 w-10" aria-hidden />
            </span>
          </div>

          <p className="mt-4 text-lg font-semibold" role="status">
            {sharing ? (lastSent ? `Sharing. Last sent ${secondsAgo} s ago` : "Finding your location…") : "Not sharing"}
          </p>
          {sharing && accuracy !== null && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <MapPin className="h-4 w-4" aria-hidden /> Accurate to about {accuracy} m
            </p>
          )}

          {sharing ? (
            <button className="btn-danger mt-7 w-full !py-4 text-lg" onClick={() => void stop()}>
              <Square className="h-5 w-5" aria-hidden /> Stop sharing
            </button>
          ) : (
            <button className="btn-primary mt-7 w-full !py-4 text-lg" onClick={() => void start()}>
              <MapPin className="h-5 w-5" aria-hidden /> Start sharing location
            </button>
          )}
          <p className="mt-4 text-sm text-muted">
            Keep this page open while driving. Students stop seeing the bus 2 minutes after the last update or as soon as you tap Stop.
          </p>
        </div>
      )}
    </AuthCard>
  );
}
