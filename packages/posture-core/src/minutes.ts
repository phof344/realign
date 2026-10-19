import type { PostureState } from "@realign/shared-types";
import type { Issue } from "./thresholds";

/** One stored minute (ROADMAP §6 `posture_minutes`). Never per frame. */
export interface MinuteRecord {
  /** Start of the minute, epoch ms. */
  minuteStart: number;
  /** Time-weighted average score while at the desk; null if never scored. */
  avgScore: number | null;
  /** State that took up most of the minute. */
  state: "good" | "drifting" | "poor" | "away";
  goodS: number;
  driftingS: number;
  poorS: number;
  awayS: number;
  /** Issue present for the most time, if any. */
  dominantIssue: Issue | null;
}

type Counted = MinuteRecord["state"];
const COUNTED: readonly Counted[] = ["good", "drifting", "poor", "away"];
/** Gaps longer than this (app suspended, PC asleep) aren't credited to the previous state. */
const MAX_STEP_MS = 5_000;

/**
 * Folds a stream of classifier snapshots into one record per wall-clock minute.
 * Paused time isn't counted; a minute that was entirely paused produces no record.
 */
export class MinuteAggregator {
  private minute: number | null = null;
  private lastT: number | null = null;
  private last: { state: PostureState; score: number | null; issue: Issue | null } | null = null;
  private ms: Record<Counted, number> = { good: 0, drifting: 0, poor: 0, away: 0 };
  private scoreSum = 0;
  private scoreMs = 0;
  private issueMs = new Map<Issue, number>();

  /** Feed one snapshot (`t` = wall-clock epoch ms). Returns the finished minute when one ends. */
  push(
    t: number,
    state: PostureState,
    score: number | null,
    issue: Issue | null,
  ): MinuteRecord | null {
    let done: MinuteRecord | null = null;
    const minute = Math.floor(t / 60_000) * 60_000;

    if (this.last && this.lastT !== null) {
      // Credit the time since the previous snapshot to the previous state, split at minute edges.
      const from = this.lastT;
      const to = Math.min(t, from + MAX_STEP_MS);
      const edge = (this.minute ?? minute) + 60_000;
      this.credit(Math.max(0, Math.min(to, edge) - from));
      if (to > edge || minute !== this.minute) {
        done = this.finish();
        if (to > edge) this.credit(Math.min(to - edge, 60_000));
      }
    } else if (this.minute !== null && minute !== this.minute) {
      done = this.finish();
    }

    this.minute = minute;
    this.lastT = t;
    this.last = { state, score, issue };
    return done;
  }

  /** Finish the current minute early (app closing). */
  flush(): MinuteRecord | null {
    return this.finish();
  }

  private credit(ms: number): void {
    const l = this.last;
    if (!l || ms <= 0 || l.state === "paused") return;
    this.ms[l.state] += ms;
    if (l.state !== "away" && l.score !== null) {
      this.scoreSum += l.score * ms;
      this.scoreMs += ms;
    }
    if (l.issue) this.issueMs.set(l.issue, (this.issueMs.get(l.issue) ?? 0) + ms);
  }

  private finish(): MinuteRecord | null {
    const total = COUNTED.reduce((a, k) => a + this.ms[k], 0);
    const start = this.minute;
    let record: MinuteRecord | null = null;
    if (start !== null && total >= 1000) {
      const state = COUNTED.reduce(
        (best, k) => (this.ms[k] > this.ms[best] ? k : best),
        COUNTED[0]!,
      );
      let dominantIssue: Issue | null = null;
      let best = 0;
      for (const [issue, ms] of this.issueMs) {
        if (ms > best) {
          dominantIssue = issue;
          best = ms;
        }
      }
      const s = (k: Counted) => Math.round(this.ms[k] / 1000);
      record = {
        minuteStart: start,
        avgScore: this.scoreMs ? this.scoreSum / this.scoreMs : null,
        state,
        goodS: s("good"),
        driftingS: s("drifting"),
        poorS: s("poor"),
        awayS: s("away"),
        dominantIssue,
      };
    }
    this.ms = { good: 0, drifting: 0, poor: 0, away: 0 };
    this.scoreSum = 0;
    this.scoreMs = 0;
    this.issueMs = new Map();
    return record;
  }
}
