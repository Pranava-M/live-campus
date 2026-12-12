import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Gauge, gaugeFill } from "./Gauge";

describe("gaugeFill", () => {
  it("uses the percentage when a capacity is set", () => {
    expect(gaugeFill(40, 8)).toBe(40);
    expect(gaugeFill(150, 8)).toBe(100);
  });
  it("shows activity only when there is no capacity", () => {
    expect(gaugeFill(null, 0)).toBe(0);
    expect(gaugeFill(null, 4)).toBe(20);
    expect(gaugeFill(null, 50)).toBe(100);
  });
});

describe("Gauge", () => {
  it("describes the level and count for screen readers", () => {
    render(<Gauge level="BUSY" percent={80} count={32} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("Busy, 32 checked in");
  });
});
