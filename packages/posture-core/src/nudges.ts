import type { PostureState } from "@realign/shared-types";
import { ISSUE_INFO, type Issue } from "./thresholds";

/**
 * The nudge ladder (docs/design/user-flows.md §3, brand.md §6). Pure: feed it the posture state,
 * focus state and settings on every update; it returns what to show, play or log.
 *
 *   Poor (classifier already waited 30 s) → 1 tray tint (the tray colour, always on)
 *     +20 s → 2 edge glow → +40 s → 3 quiet toast → +60 s → 4 soft chime
 *   Fixed → glow fades, cooldown. Never blurs, dims or steals focus.
 */

export type FocusState = "ok" | "fullscreen" | "presentation" | "dnd" | "locked";

export type GlowIntensity = "soft" | "medium" | "strong";
export const GLOW_ALPHA: Record<GlowIntensity, number> = { soft: 0.35, medium: 0.55, strong: 0.75 };

export interface NudgeSettings {
  glow: boolean;
  toast: boolean;
  /** Off by default (brand.md §6). */
  chime: boolean;
  intensity: GlowIntensity;
  /** Manual focus mode: glow only, no toasts or sound. */
  focusMode: boolean;
  quietHours: { enabled: boolean; start: string; end: string }; // "HH:MM", may wrap midnight
}

export const DEFAULT_NUDGE_SETTINGS: NudgeSettings = {
  glow: true,
  toast: true,
  chime: false,
  intensity: "medium",
  focusMode: false,
  quietHours: { enabled: false, start: "22:00", end: "07:00" },
};

export interface NudgeTiming {
  glowAfterMs: number;
  toastAfterMs: number;
  chimeAfterMs: number;
  /** Still poor this long into an episode → logged as ignored. */
  ignoredAfterMs: number;
  /** After fixing posture, the next episode stays tray-only for this long. */
  cooldownMs: number;
  /** Minimum gap between any two nudge toasts. */
  toastGapMs: number;
  /** Good posture this long earns a "Nice!"… */
  praiseAfterMs: number;
  /** …at most this often. */
  praiseGapMs: number;
}

export const DEFAULT_NUDGE_TIMING: NudgeTiming = {
  glowAfterMs: 20_000,
  toastAfterMs: 40_000,
  chimeAfterMs: 60_000,
  ignoredAfterMs: 180_000,
  cooldownMs: 180_000,
  toastGapMs: 300_000,
  praiseAfterMs: 600_000,
  praiseGapMs: 3_600_000,
};

export interface NudgeContext {
  /** Wall-clock epoch ms. */
  t: number;
  state: PostureState;
  issue: Issue | null;
  focus: FocusState;
  /** Minutes since local midnight, for quiet hours. */
  localMinutes: number;
}

export type NudgeAction =
  | { type: "glow"; on: boolean; alpha: number }
  | { type: "toast"; kind: "nudge" | "praise"; title: string; body: string }
  | { type: "chime" }
  | { type: "log"; firedAt: number; outcome: "fixed" | "ignored" };

function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function inQuietHours(q: NudgeSettings["quietHours"], localMinutes: number): boolean {
  if (!q.enabled) return false;
  const start = parseHm(q.start);
  const end = parseHm(q.end);
  return start <= end
    ? localMinutes >= start && localMinutes < end
    : localMinutes >= start || localMinutes < end; // wraps midnight
}

export class NudgeLadder {
  private episodeStart: number | null = null;
  private firstFiredAt: number | null = null;
  private loggedIgnored = false;
  private glowOn = false;
  private toasted = false;
  private chimed = false;
  private cooldownUntil = 0;
  private lastToastAt = -Infinity;
  private goodSince: number | null = null;
  private lastPraiseAt = -Infinity;

  constructor(private readonly timing: NudgeTiming = DEFAULT_NUDGE_TIMING) {}

  get glowing(): boolean {
    return this.glowOn;
  }

  update(ctx: NudgeContext, settings: NudgeSettings): NudgeAction[] {
    const out: NudgeAction[] = [];
    const tm = this.timing;
    // Fullscreen, presenting, Do-Not-Disturb, locked or quiet hours: tray tint only.
    const blocked = ctx.focus !== "ok" || inQuietHours(settings.quietHours, ctx.localMinutes);
    const alpha = GLOW_ALPHA[settings.intensity];

    const glow = (on: boolean) => {
      if (on === this.glowOn) return;
      this.glowOn = on;
      out.push({ type: "glow", on, alpha });
    };
    const fired = () => {
      this.firstFiredAt ??= ctx.t;
    };

    if (ctx.state === "poor") {
      this.goodSince = null;
      this.episodeStart ??= ctx.t;
      const elapsed = ctx.t - this.episodeStart;
      const allowed = !blocked && ctx.t >= this.cooldownUntil;
      const loud = allowed && !settings.focusMode; // toasts and sound

      if (allowed && settings.glow && elapsed >= tm.glowAfterMs) {
        glow(true);
        fired();
      } else if (!allowed || !settings.glow) {
        glow(false); // e.g. a fullscreen game just started
      }

      const toastFree = ctx.t - this.lastToastAt >= tm.toastGapMs;
      if (loud && settings.toast && !this.toasted && toastFree && elapsed >= tm.toastAfterMs) {
        const info = ctx.issue ? ISSUE_INFO[ctx.issue] : null;
        out.push({
          type: "toast",
          kind: "nudge",
          title: info?.tip ?? "Sit tall, you've got this ✨",
          body: info
            ? `${info.label} for a while. A small fix now saves your neck later.`
            : "You've been slouching for a while.",
        });
        this.toasted = true;
        this.lastToastAt = ctx.t;
        fired();
      }

      if (loud && settings.chime && !this.chimed && elapsed >= tm.chimeAfterMs) {
        out.push({ type: "chime" });
        this.chimed = true;
        fired();
      }

      if (this.firstFiredAt !== null && !this.loggedIgnored && elapsed >= tm.ignoredAfterMs) {
        out.push({ type: "log", firedAt: this.firstFiredAt, outcome: "ignored" });
        this.loggedIgnored = true;
      }
      return out;
    }

    // ---- not poor: end any episode ----
    if (this.episodeStart !== null) {
      glow(false);
      const fixed = ctx.state === "good" || ctx.state === "drifting";
      if (this.firstFiredAt !== null && !this.loggedIgnored && fixed) {
        out.push({ type: "log", firedAt: this.firstFiredAt, outcome: "fixed" });
      }
      if (this.firstFiredAt !== null) this.cooldownUntil = ctx.t + tm.cooldownMs;
      this.episodeStart = null;
      this.firstFiredAt = null;
      this.loggedIgnored = false;
      this.toasted = false;
      this.chimed = false;
    } else {
      glow(false);
    }

    // ---- praise for a good streak ----
    if (ctx.state === "good") {
      this.goodSince ??= ctx.t;
      const earned = ctx.t - this.goodSince >= tm.praiseAfterMs;
      const due = ctx.t - this.lastPraiseAt >= tm.praiseGapMs;
      if (earned && due && !blocked && settings.toast && !settings.focusMode) {
        out.push({
          type: "toast",
          kind: "praise",
          title: "Nice! 10 minutes of great posture ✨",
          body: "Keep it going.",
        });
        this.lastPraiseAt = ctx.t;
        this.goodSince = ctx.t;
      }
    } else if (ctx.state !== "drifting") {
      this.goodSince = null; // away/paused breaks the streak; drifting only pauses it
    }
    return out;
  }

  /** Turn everything off (app pausing, settings changed). */
  reset(): NudgeAction[] {
    const out: NudgeAction[] = this.glowOn ? [{ type: "glow", on: false, alpha: 0 }] : [];
    this.glowOn = false;
    this.episodeStart = null;
    this.firstFiredAt = null;
    this.loggedIgnored = false;
    this.toasted = false;
    this.chimed = false;
    return out;
  }
}
