import type { PostureState } from "@realign/shared-types";

/**
 * Study sessions: start when someone sits down, end after a long absence (or pause, or when the
 * app quits). Pure and clock-agnostic: feed wall-clock timestamps, read events and stats.
 */

export interface SessionOptions {
  /** Away / paused / no frames this long ends the session, back-dated to when they left. */
  endAfterMs: number;
  /** Gaps between present frames longer than this count as away time, not active time. */
  maxActiveStepMs: number;
}

export const DEFAULT_SESSION: SessionOptions = { endAfterMs: 30 * 60_000, maxActiveStepMs: 5_000 };

export interface SessionStats {
  startedAt: number;
  endedAt: number | null;
  /** Time at the desk being monitored. */
  activeMs: number;
  /** Absences inside the session (not the final one that ended it). */
  awayMs: number;
  goodMs: number;
  driftingMs: number;
  poorMs: number;
  /** Time-weighted average score, or null if never scored (e.g. not calibrated). */
  avgScore: number | null;
}

export type SessionEvent =
  { type: "started"; at: number } | { type: "ended"; at: number; stats: SessionStats };

export interface SessionInput {
  /** Someone at the desk and being monitored (not away, not paused). */
  present: boolean;
  /** Posture state, if a calibration exists. */
  state: PostureState | null;
  score: number | null;
}

export class SessionTracker {
  private readonly opts: SessionOptions;
  private open: (SessionStats & { scoreSum: number; scoreMs: number }) | null = null;
  /** Last time someone was present and monitored. */
  private lastActive = 0;

  constructor(opts: Partial<SessionOptions> = {}) {
    this.opts = { ...DEFAULT_SESSION, ...opts };
  }

  /** The running session, or null between sessions. */
  get current(): SessionStats | null {
    return this.open ? this.stats(this.open) : null;
  }

  /** Feed one frame's worth of state. Returns any session start/end it caused. */
  push(t: number, input: SessionInput): SessionEvent[] {
    const events: SessionEvent[] = [];
    const ended = this.tick(t);
    if (ended) events.push(ended);

    if (!input.present) return events;

    if (!this.open) {
      this.open = {
        startedAt: t,
        endedAt: null,
        activeMs: 0,
        awayMs: 0,
        goodMs: 0,
        driftingMs: 0,
        poorMs: 0,
        avgScore: null,
        scoreSum: 0,
        scoreMs: 0,
      };
      this.lastActive = t;
      events.push({ type: "started", at: t });
      return events;
    }

    const gap = Math.max(0, t - this.lastActive);
    if (gap > this.opts.maxActiveStepMs) {
      this.open.awayMs += gap; // they were away (or paused) and came back
    } else {
      this.open.activeMs += gap;
      if (input.state === "good") this.open.goodMs += gap;
      else if (input.state === "drifting") this.open.driftingMs += gap;
      else if (input.state === "poor") this.open.poorMs += gap;
      if (
        input.score !== null &&
        (input.state === "good" || input.state === "drifting" || input.state === "poor")
      ) {
        this.open.scoreSum += input.score * gap;
        this.open.scoreMs += gap;
      }
    }
    this.lastActive = t;
    return events;
  }

  /**
   * Call regularly even without frames (camera paused, PC asleep): ends the session once nobody
   * has been active for `endAfterMs`, back-dated to the last active moment.
   */
  tick(t: number): SessionEvent | null {
    if (!this.open || t - this.lastActive < this.opts.endAfterMs) return null;
    return this.end(this.lastActive);
  }

  /** End now (app quitting). The session ends at the last active moment. */
  close(): SessionEvent | null {
    return this.open ? this.end(this.lastActive) : null;
  }

  private end(at: number): SessionEvent {
    const s = this.stats(this.open!);
    this.open = null;
    return { type: "ended", at, stats: { ...s, endedAt: at } };
  }

  private stats(o: NonNullable<SessionTracker["open"]>): SessionStats {
    return {
      startedAt: o.startedAt,
      endedAt: o.endedAt,
      activeMs: o.activeMs,
      awayMs: o.awayMs,
      goodMs: o.goodMs,
      driftingMs: o.driftingMs,
      poorMs: o.poorMs,
      avgScore: o.scoreMs ? o.scoreSum / o.scoreMs : null,
    };
  }
}
