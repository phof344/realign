/**
 * Break and eye-rest reminders (ROADMAP Phase 16, user-flows §4). Pure: feed it presence and
 * whether reminding is allowed right now; it says when to show, hide and log.
 *
 * - Break: after `everyMs` of continuous sitting (the presence tracker's sitting timer).
 *   It's "done" when the person actually gets up long enough to count as a break.
 * - Eye rest (20-20-20): after `everyMs` at the desk, look ~6 m away for 20 s.
 * A due reminder that isn't allowed yet (fullscreen, quiet hours…) waits and shows later.
 */

export type ReminderKind = "break" | "eye";
export type ReminderResponse = "done" | "snoozed" | "dismissed";

export interface ReminderSettings {
  break: { enabled: boolean; everyMs: number; breakMs: number; snoozeMs: number };
  eye: { enabled: boolean; everyMs: number; restMs: number; snoozeMs: number };
  /** Offer a guided stretch from the break reminder. */
  stretchesInBreaks: boolean;
}

export const BREAK_PRESETS = {
  "50/10": { everyMs: 50 * 60_000, breakMs: 10 * 60_000 },
  "25/5": { everyMs: 25 * 60_000, breakMs: 5 * 60_000 },
} as const;

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  break: { enabled: true, ...BREAK_PRESETS["50/10"], snoozeMs: 10 * 60_000 },
  eye: { enabled: true, everyMs: 20 * 60_000, restMs: 20_000, snoozeMs: 5 * 60_000 },
  stretchesInBreaks: true,
};

export interface ReminderContext {
  t: number;
  /** At the desk (not away, not paused). */
  present: boolean;
  /** Continuous sitting time from the presence tracker (resets after a real break). */
  sittingMs: number;
  /** Reminding not allowed right now (fullscreen, presenting, DND, quiet hours, paused). */
  blocked: boolean;
}

export type ReminderAction =
  | { type: "show"; kind: ReminderKind; firedAt: number }
  | { type: "hide"; kind: ReminderKind }
  | { type: "log"; kind: ReminderKind | "stretch"; firedAt: number; action: ReminderResponse };

const MAX_STEP_MS = 5_000;

export class ReminderScheduler {
  /** Reminder currently on screen. */
  private showing: { kind: ReminderKind; firedAt: number } | null = null;
  /** Fired but waiting for an answer (may be temporarily hidden while blocked). */
  private pending: { kind: ReminderKind; firedAt: number } | null = null;
  private breakDueAtSitting: number;
  private breakSnoozeUntil = 0;
  private lastSitting = 0;
  private eyeMs = 0;
  private eyeSnoozeUntil = 0;
  private lastT: number | null = null;

  constructor(settings: ReminderSettings = DEFAULT_REMINDER_SETTINGS) {
    this.breakDueAtSitting = settings.break.everyMs;
  }

  /** What's on screen right now, if anything. */
  get current(): { kind: ReminderKind; firedAt: number } | null {
    return this.showing;
  }

  update(ctx: ReminderContext, s: ReminderSettings): ReminderAction[] {
    const out: ReminderAction[] = [];
    const dt = this.lastT === null ? 0 : Math.min(Math.max(0, ctx.t - this.lastT), MAX_STEP_MS);
    this.lastT = ctx.t;

    // A real break (sitting timer reset) re-arms the break reminder.
    if (ctx.sittingMs + 60_000 < this.lastSitting) this.breakDueAtSitting = s.break.everyMs;
    this.lastSitting = ctx.sittingMs;
    if (ctx.present) this.eyeMs += dt;

    // Blocked: hide what's showing; it comes back when allowed.
    if (ctx.blocked) {
      if (this.showing) out.push({ type: "hide", kind: this.showing.kind });
      this.showing = null;
      return out;
    }
    if (!ctx.present && !this.pending) return out;

    // Re-show a reminder that was hidden while blocked.
    if (this.pending && !this.showing) {
      this.showing = this.pending;
      out.push({ type: "show", ...this.pending });
      return out;
    }
    if (this.pending) return out;

    const breakDue =
      s.break.enabled && ctx.sittingMs >= this.breakDueAtSitting && ctx.t >= this.breakSnoozeUntil;
    const eyeDue = s.eye.enabled && this.eyeMs >= s.eye.everyMs && ctx.t >= this.eyeSnoozeUntil;

    // A break also rests the eyes, so it wins.
    const kind: ReminderKind | null = breakDue ? "break" : eyeDue ? "eye" : null;
    if (kind) {
      this.pending = { kind, firedAt: ctx.t };
      this.showing = this.pending;
      out.push({ type: "show", kind, firedAt: ctx.t });
    }
    return out;
  }

  /** The person answered the reminder card. */
  respond(
    kind: ReminderKind,
    response: ReminderResponse,
    t: number,
    s: ReminderSettings,
  ): ReminderAction[] {
    if (!this.pending || this.pending.kind !== kind) return [];
    const firedAt = this.pending.firedAt;
    const out: ReminderAction[] = [
      { type: "hide", kind },
      { type: "log", kind, firedAt, action: response },
    ];
    this.pending = null;
    this.showing = null;

    if (kind === "break") {
      if (response === "snoozed") this.breakSnoozeUntil = t + s.break.snoozeMs;
      // Skipped: remind again after another full interval of sitting.
      if (response === "dismissed") this.breakDueAtSitting = this.lastSitting + s.break.everyMs;
      if (response === "done") this.eyeMs = 0;
    } else {
      if (response === "snoozed") this.eyeSnoozeUntil = t + s.eye.snoozeMs;
      else this.eyeMs = 0;
    }
    return out;
  }

  /** The presence tracker saw a real break (away long enough). */
  breakTaken(t: number, s: ReminderSettings): ReminderAction[] {
    this.eyeMs = 0;
    this.breakDueAtSitting = s.break.everyMs;
    if (this.pending?.kind === "break") return this.respond("break", "done", t, s);
    if (this.pending?.kind === "eye") return this.respond("eye", "done", t, s);
    return [];
  }
}
