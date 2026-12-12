import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorNotice } from "../components/PageHeader";
import { PlaceTile } from "../components/PlaceTile";
import { useAuth } from "../lib/auth";
import { FILTERS, matchesFilter, type PlaceFilter } from "../lib/format";
import { useLivePlaces } from "../lib/useLivePlaces";

export default function Home() {
  const { user } = useAuth();
  const { places, live, error, refetch } = useLivePlaces();
  const [filter, setFilter] = useState<PlaceFilter>("ALL");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(t);
  }, []);

  const visible = useMemo(() => (places ?? []).filter((p) => matchesFilter(p.type, filter)), [places, filter]);
  const reporting = (places ?? []).filter((p) => p.live && p.people !== null);
  const total = reporting.reduce((n, p) => n + (p.people ?? 0), 0);

  return (
    <div>
      <div className="mb-8 max-w-3xl">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-sunken px-3 py-1.5 text-sm font-semibold" role="status">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${live ? "animate-pulse-dot bg-low" : "bg-empty"}`} />
          {live ? "Live" : "Reconnecting"}
        </p>
        <h1 className="text-5xl font-semibold leading-[1.02] sm:text-6xl">Right now on campus</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">
          {reporting.length > 0 ? (
            <>
              Campus cameras count <span className="num font-semibold text-ink">{total}</span>{" "}
              {total === 1 ? "person" : "people"} across {reporting.length} {reporting.length === 1 ? "place" : "places"} right now.
              Counts update every few seconds.
            </>
          ) : places && places.length > 0 ? (
            "Waiting for the cameras to send their first counts."
          ) : (
            "Every number here comes from campus cameras counting people. Nothing is estimated."
          )}
        </p>
      </div>

      {!user && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-tile bg-accent px-6 py-5 text-accent-ink">
          <p className="max-w-md text-[17px] font-semibold leading-snug">
            Sign in for lost and found, events and the shuttle map.
          </p>
          <div className="flex gap-2">
            <Link to="/register" className="btn bg-accent-ink text-accent hover:opacity-90">
              Create account
            </Link>
            <Link to="/login" className="btn bg-white/15 text-accent-ink hover:bg-white/25">
              Sign in
            </Link>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter places">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              filter === f.id ? "bg-ink text-bg" : "bg-sunken text-muted hover:text-ink"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && !places && <ErrorNotice message={error} onRetry={() => void refetch()} />}

      {places === null && !error && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading places">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-[15rem] animate-pulse rounded-tile bg-sunken" />
          ))}
        </ul>
      )}

      {places !== null && places.length === 0 && (
        <EmptyState
          title="No places yet"
          action={
            user?.role === "ADMIN" ? (
              <Link to="/admin" className="btn-primary">
                Add the first place
              </Link>
            ) : undefined
          }
        >
          {user?.role === "ADMIN"
            ? "Add the mess, canteen, library and study rooms that have a camera. Each one gets a camera key for the camera counter."
            : "Your campus admin hasn't added any places yet. Check back soon."}
        </EmptyState>
      )}

      {places !== null && places.length > 0 && visible.length === 0 && (
        <EmptyState title="Nothing in this group">Try another filter.</EmptyState>
      )}

      {visible.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <PlaceTile key={p.id} place={p} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}
