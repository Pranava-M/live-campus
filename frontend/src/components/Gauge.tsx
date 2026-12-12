import { motion, useReducedMotion } from "framer-motion";
import { LEVELS } from "../lib/format";
import type { Level } from "../lib/types";

interface Props {
  level: Level;
  /** 0-100 when the place has a capacity. */
  percent: number | null;
  /** People the camera counted, or null when there is no recent count. */
  people: number | null;
  className?: string;
}

/** Without a capacity the tube shows activity only: 20 people fill it. No count means empty. */
export function gaugeFill(percent: number | null, people: number | null): number {
  if (people === null) return 0;
  if (percent !== null) return Math.max(0, Math.min(100, percent));
  return Math.max(0, Math.min(100, people * 5));
}

/** A glass tube that fills with water as the camera counts more people. */
export function Gauge({ level, percent, people, className = "" }: Props) {
  const reduce = useReducedMotion();
  const fill = gaugeFill(percent, people);
  const meta = LEVELS[level];

  return (
    <div
      role="img"
      aria-label={people === null ? meta.label : `${meta.label}, ${people} ${people === 1 ? "person" : "people"}`}
      className={`relative h-44 w-14 shrink-0 overflow-hidden rounded-full bg-sunken ring-1 ring-line ${className}`}
      style={{ color: `rgb(var(${meta.cssVar}))` }}
    >
      <motion.div
        className="absolute inset-x-0 bottom-0"
        initial={{ height: "0%" }}
        animate={{ height: `${fill}%` }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 17 }}
      >
        {fill > 0 && <div className="wave absolute inset-x-0 -top-[8px] animate-drift" />}
        <div className="h-full w-full bg-current opacity-95" />
      </motion.div>
      {/* tick marks at 25, 50 and 75 percent */}
      {[25, 50, 75].map((t) => (
        <span
          key={t}
          aria-hidden
          className="absolute right-2 h-px w-3 bg-ink/20"
          style={{ bottom: `${t}%` }}
        />
      ))}
    </div>
  );
}
