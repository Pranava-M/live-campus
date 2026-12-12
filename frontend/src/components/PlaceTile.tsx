import { motion } from "framer-motion";
import { Cctv } from "lucide-react";
import { LEVELS, relativeTime, TYPE_LABELS } from "../lib/format";
import type { PlaceStatus } from "../lib/types";
import { Gauge } from "./Gauge";

export function PlaceTile({ place, now }: { place: PlaceStatus; now: number }) {
  const meta = LEVELS[place.level];
  return (
    <motion.li
      layout
      transition={{ type: "spring", stiffness: 380, damping: 36 }}
      className="flex gap-5 rounded-tile border border-line bg-surface p-5"
    >
      <Gauge level={place.level} percent={place.percent} people={place.people} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-muted">{TYPE_LABELS[place.type]}</p>
        <h3 className="truncate text-2xl font-semibold leading-tight">{place.name}</h3>
        {place.location && <p className="truncate text-sm text-muted">{place.location}</p>}

        <div className="mt-auto pt-4">
          {place.live && place.people !== null ? (
            <>
              <p className="flex items-baseline gap-2">
                <span className="num text-5xl font-semibold leading-none">{place.people}</span>
                <span className="text-sm text-muted">{place.people === 1 ? "person here" : "people here"}</span>
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: `rgb(var(${meta.cssVar}))` }} />
                <span className="font-semibold">{meta.label}</span>
                {place.capacity !== null && (
                  <span className="text-muted">
                    {place.percent}% of {place.capacity} seats
                  </span>
                )}
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <Cctv className="h-3.5 w-3.5" aria-hidden /> Camera count, {relativeTime(place.countAt as string, now)}
              </p>
            </>
          ) : (
            <>
              <p className="num text-5xl font-semibold leading-none text-muted" aria-hidden>
                –
              </p>
              <p className="mt-2 text-sm font-semibold">No camera data</p>
              <p className="mt-1 text-sm text-muted">The camera hasn't sent a count in the last 2 minutes.</p>
            </>
          )}
        </div>
      </div>
    </motion.li>
  );
}
