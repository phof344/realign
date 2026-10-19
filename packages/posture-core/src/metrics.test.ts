import { describe, expect, it } from "vitest";
import type { SmoothedLandmark } from "@realign/shared-types";
import { LM } from "./landmarks";
import { computeFrameMetrics, leanInRatio } from "./metrics";
import { MetricsWindow } from "./metrics-window";

const ASPECT = 4 / 3; // 640×480

type Pt = [x: number, y: number];
type Named = Partial<Record<keyof typeof LM, Pt>>;

/**
 * An upright person facing the camera, in *physical* units (image heights), centred at x = 2/3.
 * The camera isn't mirrored, so the person's left shoulder is on the image's right.
 */
const UPRIGHT: Named = {
  nose: [0.667, 0.4],
  leftEyeOuter: [0.7, 0.37],
  rightEyeOuter: [0.633, 0.37],
  leftEar: [0.73, 0.4],
  rightEar: [0.603, 0.4],
  leftShoulder: [0.85, 0.7],
  rightShoulder: [0.483, 0.7],
};
const SPAN = 0.85 - 0.483;

/** Build 33 landmarks in MediaPipe's normalized space (x ÷ aspect). */
function pose(overrides: Named = {}, hidden: (keyof typeof LM)[] = []): SmoothedLandmark[] {
  const pts = { ...UPRIGHT, ...overrides };
  const out: SmoothedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    visibility: 0,
    visible: false,
  }));
  for (const [name, p] of Object.entries(pts) as [keyof typeof LM, Pt][]) {
    const vis = hidden.includes(name) ? 0.2 : 0.95;
    out[LM[name]] = { x: p[0] / ASPECT, y: p[1], z: 0, visibility: vis, visible: vis >= 0.5 };
  }
  return out;
}

/** Scale the whole upright pose around its centre, as if the person moved closer. */
function closer(factor: number): Named {
  const c: Pt = [0.667, 0.55];
  return Object.fromEntries(
    Object.entries(UPRIGHT).map(([k, [x, y]]) => [
      k,
      [c[0] + (x - c[0]) * factor, c[1] + (y - c[1]) * factor],
    ]),
  );
}

const deg = (rise: number, run: number) => (Math.atan(rise / run) * 180) / Math.PI;

describe("computeFrameMetrics", () => {
  it("measures an upright pose", () => {
    const m = computeFrameMetrics(pose(), ASPECT);
    expect(m.present).toBe(true);
    expect(m.shoulderSpan).toBeCloseTo(SPAN);
    expect(m.neckDrop).toBeCloseTo(0.3 / SPAN);
    expect(m.shoulderTiltDeg).toBeCloseTo(0);
    expect(m.headRollDeg).toBeCloseTo(0);
    expect(m.headYaw).toBeCloseTo(0, 2);
  });

  it("neck drop shrinks when slouching (head sinks toward the shoulders)", () => {
    const upright = computeFrameMetrics(pose(), ASPECT).neckDrop!;
    const slouched = computeFrameMetrics(pose({ nose: [0.667, 0.5] }), ASPECT).neckDrop!;
    expect(slouched).toBeCloseTo(0.2 / SPAN);
    expect(slouched).toBeLessThan(upright * 0.75);
  });

  it("leaning in grows the shoulder span but not neck drop", () => {
    const base = computeFrameMetrics(pose(), ASPECT);
    const near = computeFrameMetrics(pose(closer(1.2)), ASPECT);
    expect(near.shoulderSpan! / base.shoulderSpan!).toBeCloseTo(1.2);
    expect(near.neckDrop).toBeCloseTo(base.neckDrop!);
    expect(leanInRatio(near.shoulderSpan, base.shoulderSpan!)).toBeCloseTo(1.2);
  });

  it("measures shoulder tilt in true degrees, corrected for the 4:3 frame", () => {
    const m = computeFrameMetrics(pose({ rightShoulder: [0.483, 0.75] }), ASPECT);
    const truth = deg(0.05, SPAN); // ≈ 7.8°
    expect(Math.abs(m.shoulderTiltDeg!)).toBeCloseTo(truth, 1);
    // Without the aspect correction this would read ≈ 10.3°.
    expect(Math.abs(Math.abs(m.shoulderTiltDeg!) - deg(0.05, SPAN / ASPECT))).toBeGreaterThan(2);
  });

  it("measures head roll from the ears", () => {
    const m = computeFrameMetrics(pose({ leftEar: [0.73, 0.43] }), ASPECT);
    expect(Math.abs(m.headRollDeg!)).toBeCloseTo(deg(0.03, 0.73 - 0.603), 1);
  });

  it("falls back to the eyes for head roll when the ears are hidden", () => {
    const m = computeFrameMetrics(pose({}, ["leftEar", "rightEar"]), ASPECT);
    expect(m.headRollDeg).toBeCloseTo(0);
  });

  it("reports head yaw when the nose moves off the ear midpoint", () => {
    const yaw = (noseX: number) =>
      computeFrameMetrics(pose({ nose: [noseX, 0.4] }), ASPECT).headYaw!;
    const step = 0.03 / (0.73 - 0.603); // nose moves 0.03 across a 0.127-wide head
    expect(yaw(0.697) - yaw(0.667)).toBeCloseTo(step, 3);
    expect(yaw(0.637) - yaw(0.667)).toBeCloseTo(-step, 3);
  });

  it("returns nulls rather than guesses when the shoulders are hidden", () => {
    const m = computeFrameMetrics(pose({}, ["leftShoulder", "rightShoulder"]), ASPECT);
    expect(m).toMatchObject({
      present: false,
      shoulderSpan: null,
      neckDrop: null,
      shoulderTiltDeg: null,
    });
    expect(m.headRollDeg).toBeCloseTo(0); // the head is still measurable
  });

  it("reports nobody present without landmarks", () => {
    expect(computeFrameMetrics(null, ASPECT).present).toBe(false);
  });
});

describe("MetricsWindow", () => {
  const m = (neckDrop: number | null, present = true) => ({
    present,
    neckDrop,
    shoulderSpan: 0.37,
    shoulderTiltDeg: 0,
    headRollDeg: 0,
    headYaw: 0,
  });

  it("ignores a one-frame spike", () => {
    const w = new MetricsWindow(3000);
    for (let i = 0; i < 9; i++) w.push(i * 200, m(0.8));
    const out = w.push(1800, m(0.1)); // e.g. a hand in front of the face
    expect(out.neckDrop).toBeCloseTo(0.8);
  });

  it("follows a sustained change once it fills most of the window", () => {
    const w = new MetricsWindow(3000);
    for (let i = 0; i < 15; i++) w.push(i * 200, m(0.8));
    let out = w.current();
    for (let i = 15; i < 25; i++) out = w.push(i * 200, m(0.55));
    expect(out.neckDrop).toBeCloseTo(0.55);
  });

  it("drops samples older than the window", () => {
    const w = new MetricsWindow(3000);
    w.push(0, m(0.1));
    const out = w.push(3500, m(0.8));
    expect(out.samples).toBe(1);
    expect(out.neckDrop).toBe(0.8);
  });

  it("skips missing values and tracks presence", () => {
    const w = new MetricsWindow(3000);
    w.push(0, m(0.8));
    w.push(200, m(null, false));
    const out = w.push(400, m(null, false));
    expect(out.neckDrop).toBe(0.8);
    expect(out.presentRatio).toBeCloseTo(1 / 3);
    expect(out.present).toBe(false);
  });
});
