import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import {
  DEFAULT_NUDGE_SETTINGS,
  GLOW_ALPHA,
  NudgeLadder,
  type FocusState,
  type NudgeAction,
  type NudgeSettings,
} from "@realign/posture-core";
import type { PostureState } from "@realign/shared-types";
import { remindersRepo, settingsRepo } from "@/db/repos";
import { postureMonitor } from "@/posture/posture-monitor";
import { useAppStore } from "@/store/app-store";
import { playChime } from "./chime";

const SETTINGS_KEY = "nudges";
const TICK_MS = 1000;
const FOCUS_POLL_MS = 2000;

export interface NudgeState {
  settings: NudgeSettings;
  focus: FocusState;
  glowing: boolean;
}

/**
 * Runs the nudge ladder: once a second it reads the posture state, the Windows focus state and
 * the settings, then shows/hides the glow, sends toasts, plays the chime and logs outcomes.
 */
class NudgeManager {
  private state: NudgeState = { settings: DEFAULT_NUDGE_SETTINGS, focus: "ok", glowing: false };
  private readonly listeners = new Set<() => void>();
  private readonly outcomeListeners = new Set<(outcome: "fixed" | "ignored") => void>();
  private readonly ladder = new NudgeLadder();
  private started = false;

  getState = (): NudgeState => this.state;

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  /** A nudge ended: posture fixed, or the nudge was ignored (alpha survey, Phase 27). */
  onOutcome(l: (outcome: "fixed" | "ignored") => void): () => void {
    this.outcomeListeners.add(l);
    return () => this.outcomeListeners.delete(l);
  }

  async hydrate(): Promise<void> {
    const saved = await settingsRepo.get<Partial<NudgeSettings>>(SETTINGS_KEY);
    this.set({ settings: { ...DEFAULT_NUDGE_SETTINGS, ...saved } });
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    const pollFocus = () =>
      invoke<FocusState>("focus_state").then(
        (focus) => {
          if (focus !== this.state.focus) this.set({ focus });
        },
        () => {},
      );
    void pollFocus();
    setInterval(pollFocus, FOCUS_POLL_MS);

    setInterval(() => this.tick(), TICK_MS);
  }

  updateSettings(patch: Partial<NudgeSettings>): void {
    const settings = { ...this.state.settings, ...patch };
    this.set({ settings });
    settingsRepo
      .set(SETTINGS_KEY, settings)
      .catch((e: unknown) => console.error("Saving nudge settings failed", e));
  }

  /** Show the glow for a few seconds (Settings, onboarding preview). */
  previewGlow(ms = 3500): void {
    const alpha = GLOW_ALPHA[this.state.settings.intensity];
    void invoke("set_glow", { on: true, alpha });
    setTimeout(() => {
      // Don't switch off a real nudge that started during the preview.
      if (!this.ladder.glowing) void invoke("set_glow", { on: false, alpha });
    }, ms);
  }

  async testToast(): Promise<void> {
    await this.toast("Chin back a little 🙂", "This is what a Re:Align nudge looks like.");
  }

  // ---- internals ----

  private tick(): void {
    const m = postureMonitor.getState();
    const paused = Boolean(useAppStore.getState().pausedUntil) || Boolean(m.pauseReason);
    const state: PostureState = paused || !m.snapshot ? "paused" : m.snapshot.state;
    const now = new Date();
    const actions = this.ladder.update(
      {
        t: now.getTime(),
        state,
        issue: m.snapshot?.dominantIssue ?? null,
        focus: this.state.focus,
        localMinutes: now.getHours() * 60 + now.getMinutes(),
      },
      this.state.settings,
    );
    actions.forEach((a) => this.run(a));
    if (this.ladder.glowing !== this.state.glowing) this.set({ glowing: this.ladder.glowing });
  }

  private run(a: NudgeAction): void {
    switch (a.type) {
      case "glow":
        invoke("set_glow", { on: a.on, alpha: a.alpha }).catch((e: unknown) =>
          console.error("Glow failed", e),
        );
        return;
      case "toast":
        void this.toast(a.title, a.body);
        return;
      case "chime":
        playChime().catch(() => {});
        return;
      case "log":
        remindersRepo
          .log("nudge", a.firedAt, a.outcome)
          .catch((e: unknown) => console.error("Logging nudge failed", e));
        for (const l of this.outcomeListeners) l(a.outcome);
        return;
    }
  }

  private async toast(title: string, body: string): Promise<void> {
    try {
      let granted = await isPermissionGranted();
      if (!granted) granted = (await requestPermission()) === "granted";
      if (granted) sendNotification({ title, body });
    } catch (e) {
      console.error("Notification failed", e);
    }
  }

  private set(patch: Partial<NudgeState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }
}

export const nudgeManager = new NudgeManager();

export function useNudges(): NudgeState & { nudges: NudgeManager } {
  const state = useSyncExternalStore(nudgeManager.subscribe, nudgeManager.getState);
  return { ...state, nudges: nudgeManager };
}
