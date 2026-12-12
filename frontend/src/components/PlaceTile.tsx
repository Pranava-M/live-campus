import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { LEVELS, TYPE_LABELS } from "../lib/format";
import type { PlaceStatus } from "../lib/types";
import { Gauge } from "./Gauge";

interface Props {
  place: PlaceStatus;
  signedIn: boolean;
  here: boolean;
  busy: boolean;
  onCheckIn: (p: PlaceStatus) => void;
  onLeave: () => void;
}

export function PlaceTile({ place, signedIn, here, busy, onCheckIn, onLeave }: Props) {
  const meta = LEVELS[place.level];
  return (
    <motion.li
      layout
      transition={{ type: "spring", stiffness: 380, damping: 36 }}
      className={`flex gap-5 rounded-tile border bg-surface p-5 ${here ? "border-accent ring-2 ring-accent/20" : "border-line"}`}
    >
      <Gauge level={place.level} percent={place.percent} count={place.checkedIn} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-muted">{TYPE_LABELS[place.type]}</p>
        <h3 className="truncate text-2xl font-semibold leading-tight">{place.name}</h3>
        {place.location && <p className="truncate text-sm text-muted">{place.location}</p>}

        <div className="mt-auto pt-4">
          <p className="flex items-baseline gap-2">
            <span className="num text-5xl font-semibold leading-none">{place.checkedIn}</span>
            <span className="text-sm text-muted">checked in</span>
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm">
            <span
              aria-hidden
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: `rgb(var(${meta.cssVar}))` }}
            />
            <span className="font-semibold">{meta.label}</span>
            {place.capacity !== null && (
              <span className="text-muted">
                {place.percent}% of {place.capacity} seats
              </span>
            )}
          </p>

          <div className="mt-4">
            {!signedIn ? (
              <Link to="/login" className="btn-quiet w-full sm:w-auto">
                Sign in to check in
              </Link>
            ) : here ? (
              <button className="btn-quiet w-full sm:w-auto" onClick={onLeave} disabled={busy}>
                Leave {place.name}
              </button>
            ) : (
              <button className="btn-primary w-full sm:w-auto" onClick={() => onCheckIn(place)} disabled={busy}>
                I'm here
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.li>
  );
}
