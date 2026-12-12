import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorNotice } from "../components/PageHeader";
import { PlaceTile } from "../components/PlaceTile";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { FILTERS, matchesFilter, timeLeft, type PlaceFilter } from "../lib/format";
import { useToast } from "../lib/toast";
import type { CheckInInfo, PlaceStatus } from "../lib/types";
import { useLivePlaces } from "../lib/useLivePlaces";

export default function Home() {
  const { user } = useAuth();
  const toast = useToast();
  const { places, live, error, refetch } = useLivePlaces();
  const [filter, setFilter] = useState<PlaceFilter>("ALL");
  const [current, setCurrent] = useState<CheckInInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!user) {
      setCurrent(null);
      return;
    }
    api<CheckInInfo | undefined>("/api/me/check-in")
      .then((c) => setCurrent(c ?? null))
      .catch(() => setCurrent(null));
  }, [user]);

  // A check-in fades out on its own after its time is up.
  const activeCurrent = current && new Date(current.expiresAt).getTime() > now ? current : null;

  const checkIn = useCallback(
    async (p: PlaceStatus) => {
      setBusy(true);
      try {
        const info = await api<CheckInInfo>(`/api/places/${p.id}/check-in`, { method: "POST" });
        setCurrent(info);
        toast(`You're checked in at ${p.name}.`);
      } catch (e) {
        toast(errorMessage(e), "error");
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );

  const leave = useCallback(async () => {
    setBusy(true);
    try {
      await api("/api/me/check-in", { method: "DELETE" });
      setCurrent(null);
      toast("You've left. Thanks for keeping the numbers honest.");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }, [toast]);

  const visible = useMemo(() => (places ?? []).filter((p) => matchesFilter(p.type, filter)), [places, filter]);
  const total = (places ?? []).reduce((n, p) => n + p.checkedIn, 0);

  return (
    <div>
      <div className="mb-8 max-w-3xl">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-sunken px-3 py-1.5 text-sm font-semibold" role="status">
          <span
            aria-hidden
            className={`h-2.5 w-2.5 rounded-full ${live ? "animate-pulse-dot bg-low" : "bg-empty"}`}
          />
          {live ? "Live" : "Reconnecting"}
        </p>
        <h1 className="text-5xl font-semibold leading-[1.02] sm:text-6xl">Right now on campus</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">
          {places && places.length > 0 ? (
            <>
              <span className="num font-semibold text-ink">{total}</span> {total === 1 ? "student has" : "students have"}{" "}
              checked in. Counts come from check-ins, so the real crowd is usually bigger.
            </>
          ) : (
            "Every number here comes from students checking in. Nothing is estimated."
          )}
        </p>
      </div>

      {!user && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-tile bg-accent px-6 py-5 text-accent-ink">
          <p className="max-w-md text-[17px] font-semibold leading-snug">
            Check in where you are and help everyone else pick a quieter table.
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

      {activeCurrent && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-accent/40 bg-accent/10 px-5 py-4"
        >
          <p>
            You're at <strong>{activeCurrent.place.name}</strong>. Your check-in ends in{" "}
            <strong>{timeLeft(activeCurrent.expiresAt, now)}</strong>.
          </p>
          <button className="btn-quiet !py-2" onClick={leave} disabled={busy}>
            Leave
          </button>
        </motion.div>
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
            <li key={i} className="h-[17rem] animate-pulse rounded-tile bg-sunken" />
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
            ? "Add your mess, canteen, library and study rooms. Each one gets a QR code students can scan."
            : "Your campus admin hasn't added any places yet. Check back soon."}
        </EmptyState>
      )}

      {places !== null && places.length > 0 && visible.length === 0 && (
        <EmptyState title="Nothing in this group">Try another filter.</EmptyState>
      )}

      {visible.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <PlaceTile
              key={p.id}
              place={p}
              signedIn={!!user}
              here={activeCurrent?.place.id === p.id}
              busy={busy}
              onCheckIn={checkIn}
              onLeave={leave}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
