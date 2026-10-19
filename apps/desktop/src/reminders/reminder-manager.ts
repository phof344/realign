import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  DEFAULT_REMINDER_SETTINGS,
  inQuietHours,
  ReminderScheduler,
  type ReminderAction,
  type ReminderKind,
  type ReminderSettings,
} from "@realign/posture-core";
import { remindersRepo, settingsRepo } from "@/db/repos";
import { nudgeManager } from "@/nudges/nudge-manager";
import { postureMonitor } from "@/posture/posture-monitor";
import type { ReminderActionPayload, ReminderPayload } from "@/reminder/protocol";
import { useAppStore, waterGoalMl, waterToday } from "@/store/app-store";

const SETTINGS_KEY = "reminders";
const TICK_MS = 1000;
const minutes = (ms: number) => Math.round(ms / 60_000);

function payloadFor(kind: ReminderKind, s: ReminderSettings): ReminderPayload {
  if (kind === "water") {
    const app = useAppStore.getState();
    const left = Math.max(0, waterGoalMl(app.hydration) - waterToday(app));
    return {
      kind,
      title: "Sip some water 💧",
      body: `${(left / 1000).toFixed(1)} L to go today. A glass now keeps the afternoon slump away.`,
      waterMl: app.hydration.cupMl,
    };
  }
  if (kind === "break") {
    return {
      kind,
      title: `Time for a ${minutes(s.break.breakMs)}-min break 🧘`,
      body: `You've been sitting for ${minutes(s.break.everyMs)} minutes. Stand up, stretch, grab some water.`,
      offerStretch: s.stretchesInBreaks,
    };
  }
  return {
    kind,
    title: "Rest your eyes 👀",
    body: "Look at something about 6 m away until the timer ends.",
    countdownS: Math.round(s.eye.restMs / 1000),
  };
}

function logError(what: string) {
  return (e: unknown) => console.error(`${what} failed`, e);
}

/**
 * Break and 20-20-20 reminders: decides when (ReminderScheduler), shows the corner card,
 * and logs every answer to reminders_log.
 */
class ReminderManager {
  private settings: ReminderSettings = DEFAULT_REMINDER_SETTINGS;
  private readonly scheduler = new ReminderScheduler();
  private readonly listeners = new Set<() => void>();
  private started = false;
  /** The corner card is showing a reminder (the alpha survey waits until it's free). */
  cardVisible = false;

  getSettings = (): ReminderSettings => this.settings;

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  async hydrate(): Promise<void> {
    const saved = await settingsRepo.get<Partial<ReminderSettings>>(SETTINGS_KEY);
    this.settings = { ...DEFAULT_REMINDER_SETTINGS, ...saved };
    this.notify();
  }

  updateSettings(patch: Partial<ReminderSettings>): void {
    this.settings = { ...this.settings, ...patch };
    settingsRepo.set(SETTINGS_KEY, this.settings).catch(logError("Saving reminder settings"));
    this.notify();
  }

  /** A finished (or abandoned) guided stretch. */
  logStretch(startedAt: number, completed: boolean): void {
    remindersRepo
      .log("stretch", startedAt, completed ? "done" : "dismissed")
      .catch(logError("Logging stretch"));
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    setInterval(() => this.tick(), TICK_MS);

    postureMonitor.onPresence((e) => {
      if (e.type === "breakTaken") this.run(this.scheduler.breakTaken(e.at, this.settings));
    });

    void listen<ReminderActionPayload>("reminder-action", ({ payload }) => {
      const t = Date.now();
      if (payload.action === "water") {
        useAppStore.getState().logWater();
        this.run(this.scheduler.respond(payload.kind, "done", t, this.settings));
        return;
      }
      if (payload.action === "stretch") {
        // Starting a stretch counts as taking the break.
        this.run(this.scheduler.respond(payload.kind, "done", t, this.settings));
        void invoke("open_main", { route: "/stretches?start=quick" });
        return;
      }
      this.run(this.scheduler.respond(payload.kind, payload.action, t, this.settings));
    });
  }

  // ---- internals ----

  private tick(): void {
    const m = postureMonitor.getState();
    const app = useAppStore.getState();
    const nudge = nudgeManager.getState();
    const now = new Date();
    const localMinutes = now.getHours() * 60 + now.getMinutes();
    const paused = Boolean(app.pausedUntil) || Boolean(m.pauseReason);
    const blocked =
      paused || nudge.focus !== "ok" || inQuietHours(nudge.settings.quietHours, localMinutes);

    this.run(
      this.scheduler.update(
        {
          t: now.getTime(),
          present: !paused && !m.presence.away,
          sittingMs: m.presence.sittingMs,
          blocked,
          water: {
            lastLoggedAt: app.lastWaterAt,
            belowGoal: waterToday(app) < waterGoalMl(app.hydration),
          },
        },
        this.settings,
      ),
    );
  }

  private run(actions: ReminderAction[]): void {
    for (const a of actions) {
      if (a.type === "show") {
        this.cardVisible = true;
        invoke("show_reminder", { payload: payloadFor(a.kind, this.settings) }).catch(
          logError("Showing reminder"),
        );
      } else if (a.type === "hide") {
        this.cardVisible = false;
        invoke("hide_reminder").catch(logError("Hiding reminder"));
      } else {
        remindersRepo.log(a.kind, a.firedAt, a.action).catch(logError("Logging reminder"));
      }
    }
  }

  private notify(): void {
    for (const l of this.listeners) l();
  }
}

export const reminderManager = new ReminderManager();

export function useReminderSettings(): { settings: ReminderSettings; reminders: ReminderManager } {
  const settings = useSyncExternalStore(reminderManager.subscribe, reminderManager.getSettings);
  return { settings, reminders: reminderManager };
}
