import type { Calibration } from "@realign/shared-types";
import type { RelativeMetrics } from "./calibration";

/** Posture problems Re:Align can name. Order = tie-break priority for the dominant issue. */
export type Issue = "forwardHead" | "leanIn" | "shoulderTilt" | "headTilt" | "headTurn";
export const ISSUES: readonly Issue[] = [
  "forwardHead",
  "leanIn",
  "shoulderTilt",
  "headTilt",
  "headTurn",
];

/** What to call each issue and the one-line fix (brand voice, docs/design/brand.md §7). */
export const ISSUE_INFO: Record<Issue, { label: string; tip: string }> = {
  forwardHead: { label: "Head forward", tip: "Chin back a little 🙂" },
  leanIn: { label: "Leaning in", tip: "Sit back from the screen a little" },
  shoulderTilt: { label: "Leaning to one side", tip: "Level your shoulders" },
  headTilt: { label: "Head tilted", tip: "Straighten your head" },
  headTurn: { label: "Head turned", tip: "Face your screen" },
};

export type Sensitivity = "relaxed" | "balanced" | "strict";

/** Multiplier on every limit: relaxed lets you deviate more before anything changes. */
export const SENSITIVITY_SCALE: Record<Sensitivity, number> = {
  relaxed: 1.4,
  balanced: 1,
  strict: 0.7,
};

/** How far from the calibration (in the issue's own unit) counts as drifting / poor. */
export interface Limit {
  drift: number;
  poor: number;
}
export type Limits = Record<Issue, Limit>;

/**
 * Balanced defaults. Units: forwardHead = drop in neck-drop ratio (0.15 = 15% lower),
 * leanIn = rise in shoulder-span ratio, tilts = degrees, headTurn = yaw change.
 * First guesses; tuned against labelled recordings in Phase 11.
 */
export const DEFAULT_LIMITS: Limits = {
  forwardHead: { drift: 0.15, poor: 0.3 },
  leanIn: { drift: 0.1, poor: 0.25 },
  shoulderTilt: { drift: 5, poor: 10 },
  headTilt: { drift: 8, poor: 15 },
  headTurn: { drift: 0.3, poor: 0.6 },
};

/** Less weight = counts less toward the score and the dominant issue (looking at a 2nd monitor is normal). */
export const ISSUE_WEIGHT: Record<Issue, number> = {
  forwardHead: 1,
  leanIn: 0.9,
  shoulderTilt: 0.8,
  headTilt: 0.7,
  headTurn: 0.5,
};

/** How far each issue is from the calibration, in its own unit (always ≥ 0, null if unknown). */
export function deviations(r: RelativeMetrics): Record<Issue, number | null> {
  return {
    forwardHead: r.neckDropRatio === null ? null : Math.max(0, 1 - r.neckDropRatio),
    leanIn: r.leanIn === null ? null : Math.max(0, r.leanIn - 1),
    shoulderTilt: r.shoulderTiltDelta === null ? null : Math.abs(r.shoulderTiltDelta),
    headTilt: r.headRollDelta === null ? null : Math.abs(r.headRollDelta),
    headTurn: r.headYawDelta === null ? null : Math.abs(r.headYawDelta),
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Limits for one person: the sensitivity preset, adjusted by their recorded slouch sample.
 * Issues in `ignored` (switched off in Settings) get infinite limits, so they never count.
 * With a slouch sample, "poor" sits 70% of the way to *their* slouch and "drifting" 35%,
 * so someone whose slouch is subtle on camera still gets caught.
 */
export function limitsFor(
  calibration: Calibration,
  sensitivity: Sensitivity,
  ignored: readonly Issue[] = [],
): Limits {
  const scale = SENSITIVITY_SCALE[sensitivity];
  const limits = Object.fromEntries(ISSUES.map((i) => [i, { ...DEFAULT_LIMITS[i] }])) as Limits;
  const { baseline, slouch } = calibration;

  if (slouch) {
    const neckGap = 1 - slouch.neckDrop / baseline.neckDrop;
    if (neckGap > 0.08) {
      limits.forwardHead = {
        drift: clamp(neckGap * 0.35, 0.06, 0.2),
        poor: clamp(neckGap * 0.7, 0.12, 0.4),
      };
    }
    const spanGap = slouch.shoulderSpan / baseline.shoulderSpan - 1;
    if (spanGap > 0.05) {
      limits.leanIn = {
        drift: clamp(spanGap * 0.35, 0.05, 0.15),
        poor: clamp(spanGap * 0.7, 0.1, 0.35),
      };
    }
  }

  for (const k of ISSUES) {
    limits[k] = ignored.includes(k)
      ? { drift: Infinity, poor: Infinity }
      : { drift: limits[k].drift * scale, poor: limits[k].poor * scale };
  }
  return limits;
}
