import { describe, expect, it } from "vitest";
import { LEVELS, matchesFilter, relativeTime, timeLeft, toLocalInput } from "./format";

describe("timeLeft", () => {
  const now = new Date("2026-12-12T10:00:00Z").getTime();
  it("reports minutes, hours and expiry", () => {
    expect(timeLeft("2026-12-12T10:34:00Z", now)).toBe("34 min");
    expect(timeLeft("2026-12-12T11:05:00Z", now)).toBe("1 h 5 min");
    expect(timeLeft("2026-12-12T12:00:00Z", now)).toBe("2 h");
    expect(timeLeft("2026-12-12T09:59:00Z", now)).toBe("now");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-12T10:00:00Z").getTime();
  it("describes how long ago something was posted", () => {
    expect(relativeTime("2026-12-12T09:59:40Z", now)).toBe("just now");
    expect(relativeTime("2026-12-12T09:30:00Z", now)).toBe("30 min ago");
    expect(relativeTime("2026-12-12T05:00:00Z", now)).toBe("5 h ago");
    expect(relativeTime("2026-12-11T09:00:00Z", now)).toBe("yesterday");
    expect(relativeTime("2026-12-09T10:00:00Z", now)).toBe("3 days ago");
  });
});

describe("filters and levels", () => {
  it("groups place types", () => {
    expect(matchesFilter("MESS", "FOOD")).toBe(true);
    expect(matchesFilter("CANTEEN", "FOOD")).toBe(true);
    expect(matchesFilter("LIBRARY", "FOOD")).toBe(false);
    expect(matchesFilter("STUDY_ROOM", "STUDY")).toBe(true);
    expect(matchesFilter("OTHER", "ALL")).toBe(true);
  });
  it("has a label and colour for every level the server can send", () => {
    for (const level of ["NO_DATA", "EMPTY", "LOW", "MODERATE", "BUSY", "FULL", "ACTIVE"] as const) {
      expect(LEVELS[level].label).not.toBe("");
      expect(LEVELS[level].cssVar.startsWith("--")).toBe(true);
    }
  });
  it("formats a date for datetime-local inputs", () => {
    expect(toLocalInput(new Date(2026, 11, 5, 9, 7))).toBe("2026-12-05T09:07");
  });
});
