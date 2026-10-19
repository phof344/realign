import type { Baseline, PostureState } from "@realign/shared-types";
import { relativeToBaseline } from "./calibration";
import type { FrameMetrics } from "./metrics";
import { deviations, ISSUE_WEIGHT, ISSUES, type Issue, type Limits } from "./thresholds";

export type Level = "good" | "drifting" | "poor";
const RANK: Record<Level, number> = { good: 0, drifting: 1, poor: 2 };

export interface ClassifierOptions {
  limits: Limits;
  /** A worse level must hold this long before the state changes (ROADMAP: default 30 s). */
  minDurationMs: number;
  /** A better level must hold this long before the state improves. */
  recoverMs: number;
  /** To count as better, deviation must drop below this share of the limit (hysteresis). */
  recoveryFactor: number;
  /** Nobody in view this long → "away". */
  awayMs: number;
  /** Score smoothing time constant. */
  scoreTauMs: number;
}

export const DEFAULT_CLASSIFIER: Omit<ClassifierOptions, "limits"> = {
  minDurationMs: 30_000,
  recoverMs: 3_000,
  recoveryFactor: 0.8,
  awayMs: 10_000,
  scoreTauMs: 5_000,
};

export interface ClassifierSnapshot {
  state: PostureState;
  /** When the current state began. */
  since: number;
  /** Smoothed 0–100 posture score; null until the first measured frame. */
  score: number | null;
  /** Level of this frame alone, before durations and hysteresis. */
  rawLevel: Level | null;
  /** The issue to talk about, if any is past its drifting limit. */
  dominantIssue: Issue | null;
  /** Deviation ÷ poor limit per issue: 1 = at the poor line. */
  severities: Record<Issue, number | null>;
}

export type ClassifierEvent =
  | { type: "stateChanged"; from: PostureState; to: PostureState; at: number }
  | { type: "scoreUpdated"; score: number; at: number }
  | { type: "issueDetected"; issue: Issue; severity: number; at: number };

const NO_SEVERITY = Object.fromEntries(ISSUES.map((i) => [i, null])) as Record<Issue, null>;

/**
 * Turns windowed posture metrics into a state, a score and a dominant issue.
 *
 * - Worsening needs the worse level to persist for `minDurationMs` without a break,
 *   so a brief slouch (reaching for a pen) never counts.
 * - Improving needs deviations below `recoveryFactor` × the limit for `recoverMs`, so the state
 *   doesn't flicker when you sit right on a boundary.
 */
export class PostureClassifier {
  private opts: ClassifierOptions;
  private snap: ClassifierSnapshot;
  private readonly listeners = new Set<(e: ClassifierEvent) => void>();
  private driftSince: number | null = null;
  private poorSince: number | null = null;
  private betterSince: number | null = null;
  private absentSince: number | null = null;
  private lastScoreAt: number | null = null;
  private emittedScore: number | null = null;

  constructor(
    private baseline: Baseline,
    opts: Partial<ClassifierOptions> & { limits: Limits },
    now = 0,
  ) {
    this.opts = { ...DEFAULT_CLASSIFIER, ...opts };
    this.snap = {
      state: "good",
      since: now,
      score: null,
      rawLevel: null,
      dominantIssue: null,
      severities: NO_SEVERITY,
    };
  }

  get snapshot(): ClassifierSnapshot {
    return this.snap;
  }

  on(listener: (e: ClassifierEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** New calibration or sensitivity: keep the state, judge future frames by the new limits. */
  configure(baseline: Baseline, opts: Partial<ClassifierOptions>): void {
    this.baseline = baseline;
    this.opts = { ...this.opts, ...opts };
  }

  pause(at: number): void {
    this.transition("paused", at);
    this.resetTimers();
  }

  resume(at: number): void {
    if (this.snap.state === "paused") {
      this.transition("good", at);
      this.resetTimers();
    }
  }

  push(t: number, m: FrameMetrics): ClassifierSnapshot {
    if (this.snap.state === "paused") return this.snap;

    // ---- presence ----
    if (!m.present) {
      this.absentSince ??= t;
      if (t - this.absentSince >= this.opts.awayMs && this.snap.state !== "away") {
        this.transition("away", t);
        this.resetTimers();
      }
      return this.snap;
    }
    this.absentSince = null;
    if (this.snap.state === "away") {
      this.transition("good", t);
      this.resetTimers();
    }

    // ---- per-issue severity ----
    const dev = deviations(relativeToBaseline(m, this.baseline));
    const { limits } = this.opts;
    const severities = {} as Record<Issue, number | null>;
    let raw: Level = "good";
    let recovery: Level = "good";
    for (const i of ISSUES) {
      const d = dev[i];
      severities[i] = d === null ? null : d / limits[i].poor;
      if (d === null) continue;
      raw = worse(raw, levelOf(d, limits[i], 1));
      recovery = worse(recovery, levelOf(d, limits[i], this.opts.recoveryFactor));
    }

    // ---- worsening: must persist without a break ----
    this.driftSince = RANK[raw] >= 1 ? (this.driftSince ?? t) : null;
    this.poorSince = raw === "poor" ? (this.poorSince ?? t) : null;
    const cur = this.levelState();
    const held = (since: number | null) => since !== null && t - since >= this.opts.minDurationMs;
    if (RANK[cur] < 2 && held(this.poorSince)) this.transition("poor", t);
    else if (RANK[cur] < 1 && held(this.driftSince)) this.transition("drifting", t);

    // ---- improving: clearly better for a moment ----
    const now = this.levelState();
    if (RANK[recovery] < RANK[now]) {
      this.betterSince ??= t;
      if (t - this.betterSince >= this.opts.recoverMs) {
        this.transition(recovery, t);
        this.betterSince = null;
      }
    } else {
      this.betterSince = null;
    }

    // ---- score + dominant issue ----
    const score = this.updateScore(t, severities);
    const dominant = dominantIssue(dev, severities, limits);
    if (dominant && dominant !== this.snap.dominantIssue) {
      this.emit({ type: "issueDetected", issue: dominant, severity: severities[dominant]!, at: t });
    }
    this.snap = { ...this.snap, score, rawLevel: raw, dominantIssue: dominant, severities };
    return this.snap;
  }

  // ---- internals ----

  private levelState(): Level {
    const s = this.snap.state;
    return s === "drifting" || s === "poor" ? s : "good";
  }

  private updateScore(t: number, sev: Record<Issue, number | null>): number {
    const weighted = ISSUES.map((i) => (sev[i] ?? 0) * ISSUE_WEIGHT[i]);
    const max = Math.max(...weighted);
    const combined = max + 0.25 * (weighted.reduce((a, b) => a + b, 0) - max);
    const frame = 100 * (1 - Math.min(combined, 1.5) / 1.5);

    const prev = this.snap.score;
    const dt = this.lastScoreAt === null ? 0 : t - this.lastScoreAt;
    this.lastScoreAt = t;
    const score =
      prev === null ? frame : prev + (1 - Math.exp(-dt / this.opts.scoreTauMs)) * (frame - prev);

    const rounded = Math.round(score);
    if (rounded !== this.emittedScore) {
      this.emittedScore = rounded;
      this.emit({ type: "scoreUpdated", score: rounded, at: t });
    }
    return score;
  }

  private transition(to: PostureState, at: number): void {
    const from = this.snap.state;
    if (from === to) return;
    this.snap = { ...this.snap, state: to, since: at };
    this.emit({ type: "stateChanged", from, to, at });
  }

  private resetTimers(): void {
    this.driftSince = null;
    this.poorSince = null;
    this.betterSince = null;
    this.absentSince = null;
  }

  private emit(e: ClassifierEvent): void {
    for (const l of this.listeners) l(e);
  }
}

function levelOf(dev: number, limit: { drift: number; poor: number }, factor: number): Level {
  if (dev >= limit.poor * factor) return "poor";
  if (dev >= limit.drift * factor) return "drifting";
  return "good";
}

function worse(a: Level, b: Level): Level {
  return RANK[a] >= RANK[b] ? a : b;
}

/** Highest weighted severity among issues past their drifting limit. */
function dominantIssue(
  dev: Record<Issue, number | null>,
  sev: Record<Issue, number | null>,
  limits: Limits,
): Issue | null {
  let best: Issue | null = null;
  let bestScore = 0;
  for (const i of ISSUES) {
    const d = dev[i];
    if (d === null || d < limits[i].drift) continue;
    const s = (sev[i] ?? 0) * ISSUE_WEIGHT[i];
    if (s > bestScore) {
      best = i;
      bestScore = s;
    }
  }
  return best;
}
