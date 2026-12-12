import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Bus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { useAuth } from "../lib/auth";
import { relativeTime } from "../lib/format";
import type { ShuttleStatus } from "../lib/types";
import { useLiveTopic } from "../lib/useLiveTopic";

const busIcon = L.divIcon({
  className: "",
  html: `<div class="bus-pin"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg></div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
});

/** Moves the map to show every live bus, once when they first appear and when asked. */
function FitToBuses({ points, version }: { points: [number, number][]; version: number }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 16));
    else map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 17 });
    // Only refit on an explicit request, not on every position update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, map]);
  return null;
}

export default function Shuttles() {
  const { user } = useAuth();
  const { data: shuttles, live, error, refetch } = useLiveTopic<ShuttleStatus[]>("/api/shuttles", "/topic/shuttles");
  const [now, setNow] = useState(() => Date.now());
  const [fitVersion, setFitVersion] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(t);
  }, []);

  const running = useMemo(
    () => (shuttles ?? []).filter((s) => s.live && s.latitude !== null && s.longitude !== null),
    [shuttles],
  );
  const points = running.map((s) => [s.latitude as number, s.longitude as number] as [number, number]);
  const anyRunning = running.length > 0;

  // Fit the map the first time buses appear.
  useEffect(() => {
    if (anyRunning) setFitVersion((v) => (v === 0 ? 1 : v));
  }, [anyRunning]);

  return (
    <div>
      <PageHeader
        title="Shuttle"
        lead="Where the campus buses are right now, from the driver's phone."
        action={
          <p className="inline-flex items-center gap-2 rounded-full bg-sunken px-3 py-1.5 text-sm font-semibold" role="status">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${live ? "animate-pulse-dot bg-low" : "bg-empty"}`} />
            {live ? "Live" : "Reconnecting"}
          </p>
        }
      />

      {error && !shuttles && <ErrorNotice message={error} onRetry={() => void refetch()} />}
      {shuttles === null && !error && <div className="h-80 animate-pulse rounded-tile bg-sunken" aria-busy="true" />}

      {shuttles !== null && shuttles.length === 0 && (
        <EmptyState
          title="No shuttles yet"
          action={
            user?.role === "ADMIN" ? (
              <Link to="/admin?tab=shuttles" className="btn-primary">
                Add a shuttle
              </Link>
            ) : undefined
          }
        >
          {user?.role === "ADMIN"
            ? "Add each bus, then send its driver link to the driver."
            : "Your campus admin hasn't added any shuttles yet."}
        </EmptyState>
      )}

      {shuttles !== null && shuttles.length > 0 && (
        <>
          {anyRunning ? (
            <div className="relative mb-6 overflow-hidden rounded-tile border border-line">
              <MapContainer center={points[0]} zoom={16} scrollWheelZoom className="h-[52vh] min-h-[320px] w-full" attributionControl>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {running.map((s) => (
                  <Marker key={s.id} position={[s.latitude as number, s.longitude as number]} icon={busIcon}>
                    <Popup>
                      <strong>{s.name}</strong>
                      <br />
                      Updated {relativeTime(s.positionAt as string, now)}
                    </Popup>
                  </Marker>
                ))}
                <FitToBuses points={points} version={fitVersion} />
              </MapContainer>
              {running.length > 1 && (
                <button className="btn-quiet absolute right-3 top-3 z-[500] !px-4 !py-2 shadow" onClick={() => setFitVersion((v) => v + 1)}>
                  Show all buses
                </button>
              )}
            </div>
          ) : (
            <div className="mb-6 rounded-tile border border-dashed border-line px-6 py-10 text-center">
              <Bus className="mx-auto h-10 w-10 text-muted" aria-hidden />
              <p className="mt-3 font-display text-2xl font-semibold">No bus is sharing its location</p>
              <p className="mx-auto mt-2 max-w-md text-muted">
                The map appears as soon as a driver starts sharing from their phone.
              </p>
            </div>
          )}

          <ul className="grid gap-3 md:grid-cols-2">
            {shuttles.map((s) => (
              <li key={s.id} className="flex items-start gap-4 rounded-tile border border-line bg-surface p-5">
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${s.live ? "bg-low/15 text-low" : "bg-sunken text-muted"}`}
                >
                  <Bus className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="text-xl font-semibold leading-snug">{s.name}</h3>
                  {s.route && <p className="text-sm text-muted">{s.route}</p>}
                  <p className="mt-2 text-sm font-semibold">
                    {s.live ? (
                      <span className="text-low">Running, updated {relativeTime(s.positionAt as string, now)}</span>
                    ) : (
                      <span className="text-muted">Not sharing location</span>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
