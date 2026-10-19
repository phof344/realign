// Adaptive frame rate (Phase 24): once posture has held steady for a while, the app can look
// less often. Any sign of change (a frame that disagrees with the state, a state change or a
// score swing) makes it look at full rate again straight away.

import type { PostureState } from "@realign/shared-types";
import type { Level } from "./classifier";

export interface StabilityOptions {
  /** How long things must hold steady before dropping the rate. */
  settleMs: number;
  /** Score movement (points) that counts as a change. */
  scoreBand: number;
}

export const DEFAULT_STABILITY: StabilityOptions = { settleMs: 45_000, scoreBand: 6 };

export interface StabilityInput {
  state: PostureState;
  score: number | null;
  /** This frame's own level, before durations; null when nothing was measured. */
  rawLevel: Level | null;
}

const JUDGED: ReadonlySet<PostureState> = new Set(["good", "drifting", "poor"]);

export class StabilityTracker {
  private readonly opts: StabilityOptions;
  private steadySince: number | null = null;
  private state: PostureState | null = null;
  private anchor: number | null = null;
  private stable = false;

  constructor(opts: Partial<StabilityOptions> = {}) {
    this.opts = { ...DEFAULT_STABILITY, ...opts };
  }

  get isStable(): boolean {
    return this.stable;
  }

  /** Feed one classifier snapshot; returns whether the rate may be lowered. */
  push(t: number, s: StabilityInput): boolean {
    const steady =
      JUDGED.has(s.state) &&
      s.state === this.state &&
      s.rawLevel === s.state &&
      s.score !== null &&
      this.anchor !== null &&
      Math.abs(s.score - this.anchor) <= this.opts.scoreBand;

    if (!steady) {
      this.state = s.state;
      this.anchor = s.score;
      this.steadySince = JUDGED.has(s.state) && s.rawLevel === s.state ? t : null;
      this.stable = false;
      return false;
    }
    this.steadySince ??= t;
    this.stable = t - this.steadySince >= this.opts.settleMs;
    return this.stable;
  }

  reset(): void {
    this.steadySince = null;
    this.state = null;
    this.anchor = null;
    this.stable = false;
  }
}
