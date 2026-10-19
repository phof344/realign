import { describe, expect, it } from "vitest";
import type { Landmark } from "@realign/shared-types";
import { LandmarkSmoother } from "./landmarks";
import { OneEuroFilter } from "./one-euro";

const FRAME_MS = 1000 / 15;

/** Deterministic noise in [-amp, amp]. */
function noise(i: number, amp: number) {
  return ((Math.sin(i * 12.9898) * 43758.5453) % 1) * amp;
}

function stdDev(xs: number[]) {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

describe("OneEuroFilter", () => {
  it("passes the first sample through unchanged", () => {
    expect(new OneEuroFilter().filter(0.42, 0)).toBe(0.42);
  });

  it("removes most of the jitter when sitting still", () => {
    const f = new OneEuroFilter();
    const raw: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 300; i++) {
      const r = 0.5 + noise(i, 0.005); // ≈ MediaPipe landmark jitter at rest
      const o = f.filter(r, i * FRAME_MS);
      if (i > 30) {
        raw.push(r);
        out.push(o);
      }
    }
    expect(stdDev(out)).toBeLessThan(stdDev(raw) * 0.5);
  });

  it("follows a real movement within about half a second", () => {
    const f = new OneEuroFilter();
    for (let i = 0; i < 30; i++) f.filter(0.5, i * FRAME_MS);
    let out = 0;
    for (let i = 30; i < 38; i++) out = f.filter(0.6, i * FRAME_MS); // step up, 8 frames ≈ 0.53 s
    expect(out).toBeGreaterThan(0.59);
  });

  it("forgets its history on reset", () => {
    const f = new OneEuroFilter();
    f.filter(0.1, 0);
    f.reset();
    expect(f.filter(0.9, 100)).toBe(0.9);
  });
});

describe("LandmarkSmoother", () => {
  const lm = (x: number, visibility = 0.9): Landmark => ({ x, y: x, z: 0, visibility });

  it("flags landmarks below the visibility threshold", () => {
    const s = new LandmarkSmoother();
    const out = s.smooth([lm(0.5, 0.9), lm(0.5, 0.2)], 0)!;
    expect(out.map((l) => l.visible)).toEqual([true, false]);
  });

  it("returns null and resets when nobody is in view", () => {
    const s = new LandmarkSmoother();
    s.smooth([lm(0.1)], 0);
    s.smooth([lm(0.1)], FRAME_MS);
    expect(s.smooth(null, 2 * FRAME_MS)).toBeNull();
    // A new person is not blended with the previous one.
    expect(s.smooth([lm(0.9)], 3 * FRAME_MS)![0]!.x).toBe(0.9);
  });

  it("smooths each landmark independently", () => {
    const s = new LandmarkSmoother();
    s.smooth([lm(0.2), lm(0.8)], 0);
    const out = s.smooth([lm(0.2), lm(0.8)], FRAME_MS)!;
    expect(out[0]!.x).toBeCloseTo(0.2);
    expect(out[1]!.x).toBeCloseTo(0.8);
  });
});
