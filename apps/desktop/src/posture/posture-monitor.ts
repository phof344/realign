import { useSyncExternalStore } from "react";
import {
  computeFrameMetrics,
  limitsFor,
  MetricsWindow,
  PostureClassifier,
  PresenceTracker,
  StabilityTracker,
  type ClassifierEvent,
  type PresenceEvent,
  type PresenceSnapshot,
  type ClassifierSnapshot,
  type Issue,
  type Sensitivity,
} from "@realign/posture-core";
import type { Calibration } from "@realign/shared-types";
import { getCameraService } from "@/camera/use-camera";
import { settingsRepo } from "@/db/repos";
import { getPoseEngine } from "@/pose/use-pose";
import { calibrationStore } from "./calibration-store";

export interface PostureSettings {
  sensitivity: Sensitivity;
  /** How long a slouch must last before the state worsens ("Wait before nudging"). */
  minDurationMs: number;
  /** Issues switched off in Settings (e.g. head turn for people with a second monitor). */
  ignoredIssues: Issue[];
}

/** Key in the SQLite `settings` table. */
export const POSTURE_SETTINGS_KEY = "posture";
export const DEFAULT_POSTURE_SETTINGS: PostureSettings = {
  sensitivity: "balanced",
  minDurationMs: 30_000,
  ignoredIssues: [],
};

/** Why monitoring is on hold, in the user's terms. */
export type PauseReason =
  "camera-off" | "camera-in-use" | "camera-problem" | "pc-locked" | "screen-off";

/** Holds that come from Windows rather than the camera (Phase 24). */
export type SystemHold = Extract<PauseReason, "pc-locked" | "screen-off">;

export const PAUSE_MESSAGES: Record<PauseReason, string> = {
  "camera-off": "Paused — camera off",
  "camera-in-use": "Paused — camera in use",
  "camera-problem": "Paused — camera problem",
  "pc-locked": "Paused — PC locked",
  "screen-off": "Paused — screen off",
};

export interface MonitorState {
  /** Null until a calibration exists. */
  snapshot: ClassifierSnapshot | null;
  /** At the desk or away, sitting time and breaks (works without a calibration). */
  presence: PresenceSnapshot;
  /** Set while monitoring is on hold because of the camera. */
  pauseReason: PauseReason | null;
  calibration: Calibration | null;
  settings: PostureSettings;
  /** Recent state changes and issues (newest first), for the debug page. */
  log: (Exclude<ClassifierEvent, { type: "scoreUpdated" }> | PresenceEvent)[];
}

/**
 * Runs the posture classifier for the whole app: pose frames → 3 s metrics window →
 * classifier judged against the active calibration. One instance, always on while the camera is.
 */
class PostureMonitor {
  private state: MonitorState;
  private readonly listeners = new Set<() => void>();
  private readonly eventListeners = new Set<(e: ClassifierEvent) => void>();
  private readonly window = new MetricsWindow(3000);
  private readonly presence = new PresenceTracker();
  private readonly stability = new StabilityTracker();
  private readonly presenceListeners = new Set<(e: PresenceEvent) => void>();
  private readonly frameListeners = new Set<(s: MonitorState) => void>();
  private classifier: PostureClassifier | null = null;
  private started = false;
  private dirty = false;
  private systemHold: SystemHold | null = null;
  private resync: (() => void) | null = null;

  constructor() {
    this.state = {
      snapshot: null,
      presence: this.presence.snapshot,
      pauseReason: "camera-off",
      calibration: null,
      settings: DEFAULT_POSTURE_SETTINGS,
      log: [],
    };
  }

  getState = (): MonitorState => this.state;

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  /** Every classifier event (incl. scoreUpdated). The nudge system (Phase 15) listens here. */
  onEvent(l: (e: ClassifierEvent) => void): () => void {
    this.eventListeners.add(l);
    return () => this.eventListeners.delete(l);
  }

  /** Away / returned / break events. Sessions (Phase 14) and break reminders (Phase 16) listen here. */
  onPresence(l: (e: PresenceEvent) => void): () => void {
    this.presenceListeners.add(l);
    return () => this.presenceListeners.delete(l);
  }

  /** Every analysed frame (up to 15/s), unthrottled. The minute writer listens here. */
  onFrame(l: (s: MonitorState) => void): () => void {
    this.frameListeners.add(l);
    return () => this.frameListeners.delete(l);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    const pose = getPoseEngine();
    pose.start();
    this.useCalibration(calibrationStore.active);
    calibrationStore.subscribe(() => {
      if (calibrationStore.active !== this.state.calibration) {
        this.useCalibration(calibrationStore.active);
      }
    });

    // Away → drop to the low frame rate; back → normal rate. Nudge timers restart on return
    // (the classifier resets when leaving "away"), so coming back never triggers a burst.
    this.presence.on((e) => {
      if (e.type === "away") pose.setAway(true);
      if (e.type === "returned") pose.setAway(false);
      this.state = { ...this.state, log: [e, ...this.state.log].slice(0, 20) };
      for (const l of this.presenceListeners) l(e);
      this.dirty = true;
      this.flush();
    });

    pose.onLandmarks((frame) => {
      const metrics = computeFrameMetrics(frame.landmarks, frame.aspect);
      const windowed = this.window.push(frame.timestamp, metrics);
      const presence = this.presence.push(frame.timestamp, metrics.present);
      const snapshot = this.classifier?.push(frame.timestamp, windowed) ?? null;
      // Steady posture → analyse at 2 fps; any change → back to full rate (Phase 24).
      pose.setStable(
        snapshot !== null && !presence.away && this.stability.push(frame.timestamp, snapshot),
      );
      this.state = { ...this.state, presence, snapshot };
      for (const l of this.frameListeners) l(this.state);
      this.dirty = true;
    });

    // Camera off, busy (Zoom/Meet) or broken → everything pauses; live again → resume.
    // While busy, the camera service retries every 5 s, so this resumes on its own.
    const camera = getCameraService();
    const syncCamera = (s: ReturnType<typeof camera.getState>) => {
      const t = performance.now();
      const reason: PauseReason | null =
        this.systemHold ??
        (s.status === "live" || s.status === "starting"
          ? null
          : s.status === "error"
            ? s.error?.kind === "in-use"
              ? "camera-in-use"
              : "camera-problem"
            : "camera-off");
      if (reason === this.state.pauseReason) return;
      if (reason) {
        this.classifier?.pause(t);
        this.presence.suspend();
        this.window.reset();
        this.stability.reset();
        pose.setAway(false);
        pose.setStable(false);
      } else {
        this.classifier?.resume(t);
        this.presence.resume();
      }
      this.state = { ...this.state, pauseReason: reason };
      this.dirty = true;
      this.flush();
    };
    camera.subscribe(syncCamera);
    syncCamera(camera.getState());
    this.resync = () => syncCamera(camera.getState());

    // Frames arrive at up to 15/s; React only needs a few updates a second.
    setInterval(() => this.flush(), 250);
  }

  /**
   * PC locked or screen off: show that as the pause reason (the app controller pauses the
   * camera itself). Null when Windows is back to normal.
   */
  setSystemHold(hold: SystemHold | null): void {
    if (hold === this.systemHold) return;
    this.systemHold = hold;
    this.resync?.();
  }

  /** Load saved settings (at startup, before the UI renders). */
  async hydrate(): Promise<void> {
    const saved = await settingsRepo.get<Partial<PostureSettings>>(POSTURE_SETTINGS_KEY);
    this.state = { ...this.state, settings: { ...DEFAULT_POSTURE_SETTINGS, ...saved } };
    this.applyConfig();
  }

  updateSettings(patch: Partial<PostureSettings>): void {
    const settings = { ...this.state.settings, ...patch };
    settingsRepo
      .set(POSTURE_SETTINGS_KEY, settings)
      .catch((e: unknown) => console.error("Saving posture settings failed", e));
    this.state = { ...this.state, settings };
    this.applyConfig();
    this.dirty = true;
    this.flush();
  }

  // ---- internals ----

  private useCalibration(c: Calibration | null): void {
    this.state = { ...this.state, calibration: c };
    if (!c) {
      this.classifier = null;
      this.state = { ...this.state, snapshot: null };
    } else if (this.classifier) {
      this.applyConfig();
    } else {
      const { settings } = this.state;
      this.classifier = new PostureClassifier(
        c.baseline,
        {
          limits: limitsFor(c, settings.sensitivity, settings.ignoredIssues),
          minDurationMs: settings.minDurationMs,
        },
        performance.now(),
      );
      if (getCameraService().getState().status !== "live") this.classifier.pause(performance.now());
      this.classifier.on((e) => this.handleEvent(e));
      this.state = { ...this.state, snapshot: this.classifier.snapshot };
    }
    this.dirty = true;
    this.flush();
  }

  private applyConfig(): void {
    const c = this.state.calibration;
    if (!c || !this.classifier) return;
    const { sensitivity, minDurationMs } = this.state.settings;
    const { ignoredIssues } = this.state.settings;
    this.classifier.configure(c.baseline, {
      limits: limitsFor(c, sensitivity, ignoredIssues),
      minDurationMs,
    });
  }

  private handleEvent(e: ClassifierEvent): void {
    for (const l of this.eventListeners) l(e);
    if (e.type === "scoreUpdated") return;
    this.state = { ...this.state, log: [e, ...this.state.log].slice(0, 20) };
    this.dirty = true;
    if (e.type === "stateChanged") this.flush(); // state changes show up immediately
  }

  private flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    for (const l of this.listeners) l();
  }
}

export const postureMonitor = new PostureMonitor();

export function usePostureMonitor(): MonitorState & { monitor: PostureMonitor } {
  const state = useSyncExternalStore(postureMonitor.subscribe, postureMonitor.getState);
  return { ...state, monitor: postureMonitor };
}
