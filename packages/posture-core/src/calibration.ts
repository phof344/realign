import type { Baseline, SmoothedLandmark } from "@realign/shared-types";
import { distance } from "./geometry";
import { LM } from "./landmarks";
import type { FrameMetrics } from "./metrics";

// ---------------------------------------------------------------------------------------------
// Framing check: is the camera set up well enough to calibrate?
// ---------------------------------------------------------------------------------------------

export type FramingCheckId = "shoulders" | "head" | "distance" | "lighting" | "cameraHeight";

export interface FramingCheck {
  id: FramingCheckId;
  label: string;
  /** "fail" blocks calibration; "warn" is advice. */
  status: "ok" | "warn" | "fail";
  /** What to do about it, in the brand voice. Empty when ok. */
  tip: string;
}

export interface FramingInput {
  landmarks: readonly SmoothedLandmark[] | null;
  aspect: number;
  /** Mean frame brightness 0–255, or null if unknown. */
  luma: number | null;
}

const EDGE = 0.03; // landmarks closer than this to the frame edge are treated as cut off

function inFrame(p: SmoothedLandmark | undefined): boolean {
  return Boolean(p?.visible && p.x > EDGE && p.x < 1 - EDGE && p.y > EDGE && p.y < 1 - EDGE);
}

export function checkFraming({ landmarks, aspect, luma }: FramingInput): FramingCheck[] {
  const ls = landmarks?.[LM.leftShoulder];
  const rs = landmarks?.[LM.rightShoulder];
  const nose = landmarks?.[LM.nose];
  const shouldersOk = inFrame(ls) && inFrame(rs);
  const headOk = inFrame(nose);
  const span =
    shouldersOk && ls && rs
      ? distance({ x: ls.x * aspect, y: ls.y }, { x: rs.x * aspect, y: rs.y })
      : null;

  const checks: FramingCheck[] = [
    {
      id: "shoulders",
      label: "Shoulders in frame",
      status: shouldersOk ? "ok" : "fail",
      tip: shouldersOk ? "" : "Sit back a little or tilt the screen down so both shoulders show.",
    },
    {
      id: "head",
      label: "Head in frame",
      status: headOk ? "ok" : "fail",
      tip: headOk ? "" : "Your head is out of view. Tilt the screen back a little.",
    },
    {
      id: "distance",
      label: "Distance",
      status: span === null ? "warn" : span < 0.2 || span > 0.85 ? "warn" : "ok",
      tip:
        span === null
          ? "Waiting for your shoulders."
          : span < 0.2
            ? "You're quite far away. Move a little closer."
            : span > 0.85
              ? "You're very close to the camera. Sit back a little."
              : "",
    },
  ];

  if (luma !== null) {
    checks.push({
      id: "lighting",
      label: "Lighting",
      status: luma < 50 || luma > 215 ? "warn" : "ok",
      tip:
        luma < 50
          ? "It's quite dark. Turn on a light in front of you."
          : luma > 215
            ? "The image is very bright. Avoid a window right behind you."
            : "",
    });
  }

  // A laptop camera below eye level puts the face high in the frame.
  const low = headOk && nose ? nose.y < 0.22 : false;
  checks.push({
    id: "cameraHeight",
    label: "Camera height",
    status: low ? "warn" : "ok",
    tip: low ? "Your camera is below eye level. Raise your laptop a little if you can." : "",
  });

  return checks;
}

export const framingReady = (checks: readonly FramingCheck[]) =>
  checks.every((c) => c.status !== "fail");

// ---------------------------------------------------------------------------------------------
// Hold recorder: "sit comfortably tall and hold for 5 seconds".
// ---------------------------------------------------------------------------------------------

export type HoldStatus =
  | { phase: "holding"; progress: number }
  | { phase: "restarted"; reason: "not-present" | "moving"; progress: 0 }
  | { phase: "done"; progress: 1; baseline: Baseline };

export interface HoldOptions {
  holdMs: number;
  /** Relative change in neck drop or shoulder span that counts as moving and restarts the hold. */
  maxDrift: number;
  /** Minimum frames needed for a trustworthy median. */
  minSamples: number;
}

export const DEFAULT_HOLD: HoldOptions = { holdMs: 5000, maxDrift: 0.15, minSamples: 10 };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

type Full = FrameMetrics & {
  shoulderSpan: number;
  neckDrop: number;
  shoulderTiltDeg: number;
  headRollDeg: number;
};

function usable(m: FrameMetrics): m is Full {
  return (
    m.present &&
    m.shoulderSpan !== null &&
    m.neckDrop !== null &&
    m.shoulderTiltDeg !== null &&
    m.headRollDeg !== null
  );
}

/**
 * Collects frames while the person holds still and turns them into a baseline (medians).
 * Leaving the frame or moving noticeably restarts the hold, so a fidget doesn't become "good posture".
 */
export class HoldRecorder {
  private samples: Full[] = [];
  private startedAt: number | null = null;

  constructor(private readonly opts: HoldOptions = DEFAULT_HOLD) {}

  push(timestamp: number, m: FrameMetrics): HoldStatus {
    if (!usable(m)) return this.restart("not-present");

    if (this.samples.length >= 3) {
      const nd = median(this.samples.map((s) => s.neckDrop));
      const sp = median(this.samples.map((s) => s.shoulderSpan));
      const drift = Math.max(Math.abs(m.neckDrop - nd) / nd, Math.abs(m.shoulderSpan - sp) / sp);
      if (drift > this.opts.maxDrift) return this.restart("moving");
    }

    this.startedAt ??= timestamp;
    this.samples.push(m);
    const elapsed = timestamp - this.startedAt;
    if (elapsed >= this.opts.holdMs && this.samples.length >= this.opts.minSamples) {
      return { phase: "done", progress: 1, baseline: this.baseline() };
    }
    return { phase: "holding", progress: Math.min(elapsed / this.opts.holdMs, 0.99) };
  }

  reset(): void {
    this.samples = [];
    this.startedAt = null;
  }

  private restart(reason: "not-present" | "moving"): HoldStatus {
    this.reset();
    return { phase: "restarted", reason, progress: 0 };
  }

  private baseline(): Baseline {
    const yaws = this.samples.map((s) => s.headYaw).filter((v): v is number => v !== null);
    return {
      shoulderSpan: median(this.samples.map((s) => s.shoulderSpan)),
      neckDrop: median(this.samples.map((s) => s.neckDrop)),
      shoulderTiltDeg: median(this.samples.map((s) => s.shoulderTiltDeg)),
      headRollDeg: median(this.samples.map((s) => s.headRollDeg)),
      headYaw: yaws.length ? median(yaws) : null,
    };
  }
}

// ---------------------------------------------------------------------------------------------
// Metrics relative to the baseline — what the classifier (Phase 9) works with.
// ---------------------------------------------------------------------------------------------

export interface RelativeMetrics {
  /** Current neck drop ÷ baseline. 1 = as calibrated, < 1 = slouching / head forward. */
  neckDropRatio: number | null;
  /** Current shoulder span ÷ baseline. > 1 = leaning toward the screen. */
  leanIn: number | null;
  /** Degrees away from the calibrated shoulder line. */
  shoulderTiltDelta: number | null;
  /** Degrees away from the calibrated head roll. */
  headRollDelta: number | null;
  /** Change in head turn since calibration. */
  headYawDelta: number | null;
}

export function relativeToBaseline(m: FrameMetrics, b: Baseline): RelativeMetrics {
  return {
    neckDropRatio: m.neckDrop !== null && b.neckDrop > 0 ? m.neckDrop / b.neckDrop : null,
    leanIn: m.shoulderSpan !== null && b.shoulderSpan > 0 ? m.shoulderSpan / b.shoulderSpan : null,
    shoulderTiltDelta: m.shoulderTiltDeg !== null ? m.shoulderTiltDeg - b.shoulderTiltDeg : null,
    headRollDelta: m.headRollDeg !== null ? m.headRollDeg - b.headRollDeg : null,
    headYawDelta: m.headYaw !== null && b.headYaw !== null ? m.headYaw - b.headYaw : null,
  };
}

/**
 * True when the current setup clearly differs from the calibrated one (camera moved, different
 * seat): shoulder span off by more than 40% while someone is present.
 */
export function baselineLooksOff(m: FrameMetrics, b: Baseline): boolean {
  if (!m.present || m.shoulderSpan === null) return false;
  const ratio = m.shoulderSpan / b.shoulderSpan;
  return ratio < 0.6 || ratio > 1.4;
}
