import type { Level, PlaceType } from "./types";

export interface LevelMeta {
  label: string;
  /** CSS variable holding the colour of this level, e.g. "--lvl-low". */
  cssVar: string;
  hint: string;
}

export const LEVELS: Record<Level, LevelMeta> = {
  NO_DATA: { label: "No camera data", cssVar: "--lvl-empty", hint: "The camera hasn't reported in the last 2 minutes" },
  EMPTY: { label: "Empty", cssVar: "--lvl-empty", hint: "The camera sees nobody" },
  LOW: { label: "Light", cssVar: "--lvl-low", hint: "Plenty of space" },
  MODERATE: { label: "Filling up", cssVar: "--lvl-moderate", hint: "About half full" },
  BUSY: { label: "Busy", cssVar: "--lvl-busy", hint: "Hard to find a seat" },
  FULL: { label: "Full", cssVar: "--lvl-full", hint: "At or over capacity" },
  ACTIVE: { label: "Active", cssVar: "--accent", hint: "No capacity set for this place" },
};

export const TYPE_LABELS: Record<PlaceType, string> = {
  MESS: "Mess",
  CANTEEN: "Canteen",
  LIBRARY: "Library",
  STUDY_ROOM: "Study room",
  OTHER: "Other",
};

export type PlaceFilter = "ALL" | "FOOD" | "STUDY" | "OTHER";

export const FILTERS: { id: PlaceFilter; label: string }[] = [
  { id: "ALL", label: "Everything" },
  { id: "FOOD", label: "Food" },
  { id: "STUDY", label: "Study" },
  { id: "OTHER", label: "Other" },
];

export function matchesFilter(type: PlaceType, filter: PlaceFilter): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "FOOD":
      return type === "MESS" || type === "CANTEEN";
    case "STUDY":
      return type === "LIBRARY" || type === "STUDY_ROOM";
    case "OTHER":
      return type === "OTHER";
  }
}

/** "34 min", "1 h 5 min", or "under a minute". */
export function timeLeft(expiresAt: string, now: number = Date.now()): string {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "now";
  const mins = Math.ceil(ms / 60000);
  if (mins < 1) return "under a minute";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export function eventDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

export function eventTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Value for <input type="datetime-local"> in the user's own time zone. */
export function toLocalInput(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}
