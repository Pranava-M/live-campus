import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Gauge } from "../components/Gauge";
import { ErrorNotice } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";
import { LEVELS, TYPE_LABELS } from "../lib/format";
import type { CheckInInfo, PlaceStatus } from "../lib/types";

/** Where a printed QR code lands: confirm the place, then check in. */
export default function CheckInByCode() {
  const { code = "" } = useParams();
  const [place, setPlace] = useState<PlaceStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<CheckInInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<PlaceStatus>(`/api/places/by-code/${encodeURIComponent(code)}`, { auth: false })
      .then(setPlace)
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "This QR code isn't active. Ask the campus admin for a new one."
            : errorMessage(e),
        ),
      );
  }, [code]);

  async function checkIn() {
    setBusy(true);
    try {
      setDone(await api<CheckInInfo>(`/api/places/by-code/${encodeURIComponent(code)}/check-in`, { method: "POST" }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md pt-4 md:pt-12">
      {error && <ErrorNotice message={error} />}
      {place && !done && (
        <div className="rounded-tile border border-line bg-surface p-6">
          <div className="flex gap-5">
            <Gauge level={place.level} percent={place.percent} count={place.checkedIn} />
            <div>
              <p className="text-sm text-muted">{TYPE_LABELS[place.type]}</p>
              <h1 className="text-3xl font-semibold leading-tight">{place.name}</h1>
              {place.location && <p className="text-muted">{place.location}</p>}
              <p className="mt-4">
                <span className="num text-4xl font-semibold">{place.checkedIn}</span>{" "}
                <span className="text-muted">checked in, {LEVELS[place.level].label.toLowerCase()}</span>
              </p>
            </div>
          </div>
          <button className="btn-primary mt-6 w-full !py-3.5 text-base" onClick={checkIn} disabled={busy}>
            I'm here
          </button>
          <p className="mt-3 text-center text-sm text-muted">
            Your check-in ends on its own after {place.ttlMinutes} minutes.
          </p>
        </div>
      )}
      {done && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-tile border border-line bg-surface p-8 text-center">
          <svg viewBox="0 0 52 52" className="mx-auto h-20 w-20 text-low" aria-hidden>
            <circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
            <path
              className="draw-check"
              d="M14 27l8 8 16-17"
              pathLength={1}
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <h1 className="mt-4 text-3xl font-semibold">You're at {done.place.name}</h1>
          <p className="mt-2 text-muted">Thanks. Everyone else can now see it's {LEVELS[done.place.level].label.toLowerCase()} here.</p>
          <Link to="/" className="btn-quiet mt-6">
            See the live view
          </Link>
        </motion.div>
      )}
    </div>
  );
}
