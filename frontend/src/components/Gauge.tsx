import { motion, useReducedMotion } from "framer-motion";
import { LEVELS } from "../lib/format";
import type { Level } from "../lib/types";

interface Props {
  level: Level;
  /** 0-100 when the place has a capacity. */
  percent: number | null;
  count: number;
  className?: string;
}

/** Without a capacity the tube shows activity only: 20 check-ins fills it. */
export function gaugeFill(percent: number | null, count: number): number {
  if (percent !== null) return Math.max(0, Math.min(100, percent));
  return Math.max(0, Math.min(100, count * 5));
}

/** A glass tube that fills with water as people check in. */
export function Gauge({ level, percent, count, className = "" }: Props) {
  const reduce = useReducedMotion();
  const fill = gaugeFill(percent, count);
  const meta = LEVELS[level];

  return (
    <div
      role="img"
      aria-label={`${meta.label}, ${count} checked in`}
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
