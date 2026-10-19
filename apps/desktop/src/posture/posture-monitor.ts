import { useSyncExternalStore } from "react";
import {
  computeFrameMetrics,
  limitsFor,
  MetricsWindow,
  PostureClassifier,
  type ClassifierEvent,
  type ClassifierSnapshot,
  type Sensitivity,
} from "@realign/posture-core";
import type { Calibration } from "@realign/shared-types";
import { getCameraService } from "@/camera/use-camera";
import { getPoseEngine } from "@/pose/use-pose";
import { calibrationStore } from "./calibration-store";

export interface PostureSettings {
  sensitivity: Sensitivity;
  /** How long a slouch must last before the state worsens ("Wait before nudging"). */
  minDurationMs: number;
}

const SETTINGS_KEY = "realign.posture.settings";
const DEFAULT_SETTINGS: PostureSettings = { sensitivity: "balanced", minDurationMs: 30_000 };

function loadSettings(): PostureSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export interface MonitorState {
  /** Null until a calibration exists. */
  snapshot: ClassifierSnapshot | null;
  calibration: Calibration | null;
  settings: PostureSettings;
  /** Recent state changes and issues (newest first), for the debug page. */
  log: Exclude<ClassifierEvent, { type: "scoreUpdated" }>[];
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
  private classifier: PostureClassifier | null = null;
  private started = false;
  private dirty = false;

  constructor() {
    this.state = { snapshot: null, calibration: null, settings: loadSettings(), log: [] };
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

    pose.onLandmarks((frame) => {
      const windowed = this.window.push(
        frame.timestamp,
        computeFrameMetrics(frame.landmarks, frame.aspect),
      );
      if (!this.classifier) return;
      this.state = { ...this.state, snapshot: this.classifier.push(frame.timestamp, windowed) };
      this.dirty = true;
    });

    // Camera off → paused; on again → resume.
    const camera = getCameraService();
    camera.subscribe((s) => {
      const t = performance.now();
      if (s.status === "live") this.classifier?.resume(t);
      else if (s.status === "paused" || s.status === "idle") {
        this.classifier?.pause(t);
        this.window.reset();
      }
    });

    // Frames arrive at up to 15/s; React only needs a few updates a second.
    setInterval(() => this.flush(), 250);
  }

  updateSettings(patch: Partial<PostureSettings>): void {
    const settings = { ...this.state.settings, ...patch };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Settings still apply for this session.
    }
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
        { limits: limitsFor(c, settings.sensitivity), minDurationMs: settings.minDurationMs },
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
    this.classifier.configure(c.baseline, { limits: limitsFor(c, sensitivity), minDurationMs });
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
