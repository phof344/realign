import { LandmarkSmoother } from "@realign/posture-core";
import type { PoseFrame } from "@realign/shared-types";
import type { CameraStatus } from "@/camera/camera-service";
import { FrameTicker, type FpsMode } from "@/camera/frame-ticker";
import type { Delegate, FromWorker, ToWorker } from "./protocol";

export type PoseStatus = "off" | "loading" | "running" | "error";

export interface PoseState {
  status: PoseStatus;
  delegate: Delegate | null;
  /** True when the GPU failed and the CPU delegate took over. */
  fellBack: boolean;
  loadMs: number | null;
  warmupMs: number | null;
  /** Average model time per frame over the last ~second. */
  inferenceMs: number | null;
  /** Analysed frames in the last second. */
  fps: number;
  personDetected: boolean;
  error: string | null;
}

/** What the engine needs from the camera (CameraService satisfies this). */
export interface FrameSource {
  readonly video: unknown;
  getState(): { status: CameraStatus };
  subscribe(listener: (s: { status: CameraStatus }) => void): () => void;
}

export interface WorkerLike {
  postMessage(msg: ToWorker, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  terminate(): void;
}

export interface PoseEngineOptions {
  camera: FrameSource;
  createWorker: () => WorkerLike;
  /** Snapshot the current video frame, or null if none is ready yet. */
  grab: (video: unknown) => Promise<ImageBitmap> | null;
  wasmBase: string;
  modelUrl: string;
  delegate?: Delegate;
  mode?: FpsMode;
  now?: () => number;
  /** How often the stats in `PoseState` refresh. */
  statsIntervalMs?: number;
}

const OFF: PoseState = {
  status: "off",
  delegate: null,
  fellBack: false,
  loadMs: null,
  warmupMs: null,
  inferenceMs: null,
  fps: 0,
  personDetected: false,
  error: null,
};

/**
 * Feeds camera frames to the pose worker and publishes smoothed landmarks.
 * Runs while the camera is live; at most one frame is in flight, so a slow
 * model drops frames instead of building a queue.
 */
/** The rate the app asks for; "stable" and "away" are temporary overrides on top of it. */
export type UserMode = Exclude<FpsMode, "away" | "stable">;

export class PoseEngine {
  private state: PoseState = OFF;
  private readonly stateListeners = new Set<(s: PoseState) => void>();
  private readonly frameListeners = new Set<(f: PoseFrame) => void>();
  private readonly smoother = new LandmarkSmoother();
  private readonly ticker: FrameTicker;
  private readonly now: () => number;
  private worker: WorkerLike | null = null;
  private ready = false;
  private busy = false;
  private unsubscribeCamera: (() => void) | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private recentResults: number[] = [];
  private recentInference: number[] = [];
  private lastPerson = false;
  private preferredMode: UserMode;
  private away = false;
  private stable = false;

  constructor(private readonly opts: PoseEngineOptions) {
    this.now = opts.now ?? (() => performance.now());
    this.preferredMode = opts.mode === "background" ? "background" : "foreground";
    this.ticker = new FrameTicker({
      onFrame: (t) => this.grabFrame(t),
      mode: opts.mode,
      now: this.now,
    });
  }

  getState = (): PoseState => this.state;

  subscribe = (listener: (s: PoseState) => void): (() => void) => {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  };

  /** Every analysed frame, smoothed. The stream the posture metrics (Phase 7) build on. */
  onLandmarks(listener: (frame: PoseFrame) => void): () => void {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }

  /** Load the model (once) and analyse frames whenever the camera is live. */
  start(): void {
    if (this.worker) return;
    this.set({ ...OFF, status: "loading" });
    const worker = this.opts.createWorker();
    worker.onmessage = (e) => this.handle(e.data);
    worker.postMessage({
      type: "init",
      wasmBase: this.opts.wasmBase,
      modelUrl: this.opts.modelUrl,
      delegate: this.opts.delegate ?? "GPU",
    });
    this.worker = worker;
    this.unsubscribeCamera = this.opts.camera.subscribe(() => this.syncTicker());
    this.statsTimer = setInterval(() => this.publishStats(), this.opts.statsIntervalMs ?? 500);
  }

  stop(): void {
    this.ticker.stop();
    this.unsubscribeCamera?.();
    this.unsubscribeCamera = null;
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = null;
    this.worker?.postMessage({ type: "close" });
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.busy = false;
    this.smoother.reset();
    this.set(OFF);
  }

  /** Foreground / background rate. While away, the change applies once the person is back. */
  setMode(mode: UserMode): void {
    this.preferredMode = mode;
    this.applyMode();
  }

  /** The chosen foreground/background mode (not the temporary away mode). */
  get mode(): UserMode {
    return this.preferredMode;
  }

  /** Nobody at the desk: drop to the away rate until they return (saves power). */
  setAway(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.applyMode();
  }

  /** Posture has held steady: look less often until something changes (Phase 24). */
  setStable(stable: boolean): void {
    if (stable === this.stable) return;
    this.stable = stable;
    this.applyMode();
  }

  /** The rate in use right now, including temporary overrides. */
  get effectiveMode(): FpsMode {
    return this.ticker.mode;
  }

  // ---- internals ----

  private applyMode(): void {
    this.ticker.setMode(this.away ? "away" : this.stable ? "stable" : this.preferredMode);
  }

  private handle(msg: FromWorker): void {
    switch (msg.type) {
      case "ready":
        this.ready = true;
        this.set({
          status: "running",
          delegate: msg.delegate,
          fellBack: msg.fellBack,
          loadMs: msg.loadMs,
          warmupMs: msg.warmupMs,
        });
        this.syncTicker();
        break;
      case "result": {
        this.busy = false;
        const t = this.now();
        this.recentResults.push(t);
        this.recentInference.push(msg.inferenceMs);
        if (this.recentInference.length > 15) this.recentInference.shift();
        const frame: PoseFrame = {
          timestamp: msg.timestamp,
          landmarks: this.smoother.smooth(msg.landmarks, msg.timestamp),
          inferenceMs: msg.inferenceMs,
          aspect: msg.aspect,
        };
        this.lastPerson = frame.landmarks !== null;
        for (const l of this.frameListeners) l(frame);
        break;
      }
      case "error":
        this.busy = false;
        this.ticker.stop();
        this.set({ status: "error", error: msg.message });
        break;
    }
  }

  /** Run the ticker exactly while the model is ready and the camera is live. */
  private syncTicker(): void {
    const live = this.opts.camera.getState().status === "live";
    if (this.ready && live && this.state.status === "running") {
      this.ticker.start();
    } else {
      this.ticker.stop();
      if (!live) this.smoother.reset();
    }
  }

  private grabFrame(t: number): boolean {
    if (!this.worker || !this.ready || this.busy) return false;
    const pending = this.opts.grab(this.opts.camera.video);
    if (!pending) return false;
    this.busy = true;
    const worker = this.worker;
    pending.then(
      (bitmap) => {
        if (this.worker !== worker) {
          bitmap.close(); // stopped while grabbing
          return;
        }
        worker.postMessage({ type: "frame", bitmap, timestamp: t }, [bitmap]);
      },
      () => {
        this.busy = false; // frame not available (e.g. camera just paused)
      },
    );
    return true;
  }

  private publishStats(): void {
    const t = this.now();
    this.recentResults = this.recentResults.filter((r) => t - r < 1000);
    const inf = this.recentInference;
    this.set({
      fps: this.recentResults.length,
      inferenceMs: inf.length ? inf.reduce((a, b) => a + b, 0) / inf.length : null,
      personDetected: this.lastPerson,
    });
  }

  private set(patch: Partial<PoseState>): void {
    const next = { ...this.state, ...patch };
    const changed = (Object.keys(next) as (keyof PoseState)[]).some(
      (k) => next[k] !== this.state[k],
    );
    if (!changed) return;
    this.state = next;
    for (const l of this.stateListeners) l(this.state);
  }
}
