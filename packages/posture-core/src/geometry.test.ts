import { describe, expect, it } from "vitest";
import { distance, lineTiltDeg, midpoint } from "./geometry";

describe("distance", () => {
  it("measures a 3-4-5 triangle", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe("midpoint", () => {
  it("averages both coordinates", () => {
    expect(midpoint({ x: 0, y: 2 }, { x: 4, y: 6 })).toEqual({ x: 2, y: 4 });
  });
});

describe("lineTiltDeg", () => {
  it("is 0 for level shoulders", () => {
    expect(lineTiltDeg({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 })).toBe(0);
  });

  it("is negative when the right end is higher (image y points down)", () => {
    expect(lineTiltDeg({ x: 0, y: 0 }, { x: 1, y: -1 })).toBeCloseTo(-45);
  });

  it("does not depend on point order", () => {
    const a = { x: 0.3, y: 0.52 };
    const b = { x: 0.7, y: 0.48 };
    expect(lineTiltDeg(a, b)).toBeCloseTo(lineTiltDeg(b, a));
  });
});
