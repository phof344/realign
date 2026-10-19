/**
 * Who's at the desk, and for how long: drives "away", the sitting timer and break detection.
 * Pure and clock-agnostic: feed it timestamps and presence, read the snapshot and events.
 */

export interface PresenceOptions {
  /** Unseen this long → away. */
  awayMs: number;
  /** Seen again this long while away → returned (ignores a hand or someone walking past). */
  returnMs: number;
  /** An absence at least this long counts as a break and resets the sitting timer. */
  breakMs: number;
}

export const DEFAULT_PRESENCE: PresenceOptions = {
  awayMs: 10_000,
  returnMs: 2_000,
  breakMs: 5 * 60_000,
};

export interface PresenceSnapshot {
  away: boolean;
  /** When the current away spell started (first unseen frame), or null. */
  awaySince: number | null;
  /** Continuous sitting time since the last break. Pauses while away; resets after a break. */
  sittingMs: number;
  /** When the last break ended, or null if none yet. */
  lastBreakAt: number | null;
  breaks: number;
}

export type PresenceEvent =
  | { type: "away"; at: number }
  | { type: "returned"; at: number; awayMs: number }
  | { type: "breakTaken"; at: number; awayMs: number };

export class PresenceTracker {
  private snap: PresenceSnapshot = {
    away: false,
    awaySince: null,
    sittingMs: 0,
    lastBreakAt: null,
    breaks: 0,
  };
  private readonly opts: PresenceOptions;
  private readonly listeners = new Set<(e: PresenceEvent) => void>();
  private lastT: number | null = null;
  private unseenSince: number | null = null;
  private seenSince: number | null = null;
  private suspended = false;

  constructor(opts: Partial<PresenceOptions> = {}) {
    this.opts = { ...DEFAULT_PRESENCE, ...opts };
  }

  get snapshot(): PresenceSnapshot {
    return this.snap;
  }

  on(listener: (e: PresenceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Camera off or busy: stop counting. Time while suspended isn't sitting time. */
  suspend(): void {
    this.suspended = true;
    this.lastT = null;
    this.unseenSince = null;
    this.seenSince = null;
  }

  resume(): void {
    this.suspended = false;
  }

  push(t: number, present: boolean): PresenceSnapshot {
    if (this.suspended) return this.snap;
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;

    if (!this.snap.away) {
      if (present) {
        this.unseenSince = null;
        this.set({ sittingMs: this.snap.sittingMs + dt });
      } else {
        this.unseenSince ??= t;
        // Brief gaps (looking down, reaching for something) still count as sitting.
        if (t - this.unseenSince < this.opts.awayMs) {
          this.set({ sittingMs: this.snap.sittingMs + dt });
        } else {
          // The unseen spell was the start of the absence: don't count it as sitting.
          this.set({
            away: true,
            awaySince: this.unseenSince,
            sittingMs: Math.max(0, this.snap.sittingMs - (t - this.unseenSince - dt)),
          });
          this.emit({ type: "away", at: t });
        }
      }
      return this.snap;
    }

    // Away: wait for a steady return.
    if (!present) {
      this.seenSince = null;
      return this.snap;
    }
    this.seenSince ??= t;
    if (t - this.seenSince < this.opts.returnMs) return this.snap;

    const awayMs = this.seenSince - (this.snap.awaySince ?? this.seenSince);
    const isBreak = awayMs >= this.opts.breakMs;
    this.set({
      away: false,
      awaySince: null,
      sittingMs: isBreak ? 0 : this.snap.sittingMs,
      lastBreakAt: isBreak ? t : this.snap.lastBreakAt,
      breaks: this.snap.breaks + (isBreak ? 1 : 0),
    });
    this.seenSince = null;
    this.unseenSince = null;
    if (isBreak) this.emit({ type: "breakTaken", at: t, awayMs });
    this.emit({ type: "returned", at: t, awayMs });
    return this.snap;
  }

  private set(patch: Partial<PresenceSnapshot>): void {
    this.snap = { ...this.snap, ...patch };
  }

  private emit(e: PresenceEvent): void {
    for (const l of this.listeners) l(e);
  }
}
