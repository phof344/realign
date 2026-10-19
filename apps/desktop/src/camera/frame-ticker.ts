/**
 * Frame-rate presets. Background runs while the window is hidden in the tray (docs/spikes.md,
 * Spike D); stable runs once posture has held steady for a while (Phase 24); away runs while
 * nobody is at the desk, just fast enough to notice them coming back.
 */
export const FPS_MODES = { foreground: 15, background: 5, stable: 2, away: 2 } as const;
export type FpsMode = keyof typeof FPS_MODES;

export interface FrameTickerOptions {
  /** Called once per tick. Return false when no frame was grabbed (e.g. video not ready yet). */
  onFrame: (now: number) => boolean | void;
  mode?: FpsMode;
  now?: () => number;
}

/**
 * Drives frame grabbing at a fixed rate. Uses setInterval, not requestAnimationFrame:
 * rAF stops entirely when the window is hidden, timers keep running (Phase 2, Spike C).
 */
export class FrameTicker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private currentMode: FpsMode;
  private readonly onFrame: FrameTickerOptions["onFrame"];
  private readonly now: () => number;
  /** Timestamps of grabbed frames in the last second, for the measured rate. */
  private recent: number[] = [];

  constructor(opts: FrameTickerOptions) {
    this.onFrame = opts.onFrame;
    this.currentMode = opts.mode ?? "foreground";
    this.now = opts.now ?? (() => performance.now());
  }

  get mode(): FpsMode {
    return this.currentMode;
  }

  get targetFps(): number {
    return FPS_MODES[this.currentMode];
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Frames actually grabbed during the last second. */
  get measuredFps(): number {
    this.prune(this.now());
    return this.recent.length;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 1000 / this.targetFps);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.recent = [];
  }

  setMode(mode: FpsMode): void {
    if (mode === this.currentMode) return;
    this.currentMode = mode;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 1000 / this.targetFps);
    }
  }

  private tick(): void {
    const t = this.now();
    if (this.onFrame(t) !== false) this.recent.push(t);
    this.prune(t);
  }

  private prune(t: number): void {
    while (this.recent.length && t - this.recent[0]! >= 1000) this.recent.shift();
  }
}
