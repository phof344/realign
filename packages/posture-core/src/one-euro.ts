/**
 * One Euro filter (Casiez, Roussel & Vogel, CHI 2012): a low-pass filter whose cutoff rises
 * with speed. Slow movement is smoothed heavily (no jitter when you sit still); fast movement
 * gets through with little lag.
 */
export interface OneEuroOptions {
  /** Cutoff at rest, Hz. Lower = smoother but laggier. */
  minCutoff: number;
  /** How much the cutoff rises per unit/s of speed. Higher = less lag on fast moves. */
  beta: number;
  /** Cutoff for the speed estimate itself, Hz. */
  dCutoff: number;
}

// Tuned for normalized (0–1) coordinates at 5–15 fps; revisited with real data in Phase 11.
export const DEFAULT_ONE_EURO: OneEuroOptions = { minCutoff: 0.5, beta: 2.0, dCutoff: 1.0 };

function alpha(cutoffHz: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
}

export class OneEuroFilter {
  private prevValue: number | null = null;
  private prevSpeed = 0;
  private prevTime = 0;

  constructor(private readonly opts: OneEuroOptions = DEFAULT_ONE_EURO) {}

  /** Filter one sample. `timeMs` must increase between calls. */
  filter(value: number, timeMs: number): number {
    if (this.prevValue === null) {
      this.prevValue = value;
      this.prevTime = timeMs;
      return value;
    }
    const dt = Math.max((timeMs - this.prevTime) / 1000, 1e-3);
    const speed = (value - this.prevValue) / dt;
    const smoothSpeed = this.prevSpeed + alpha(this.opts.dCutoff, dt) * (speed - this.prevSpeed);
    const cutoff = this.opts.minCutoff + this.opts.beta * Math.abs(smoothSpeed);
    const out = this.prevValue + alpha(cutoff, dt) * (value - this.prevValue);

    this.prevValue = out;
    this.prevSpeed = smoothSpeed;
    this.prevTime = timeMs;
    return out;
  }

  reset(): void {
    this.prevValue = null;
    this.prevSpeed = 0;
  }
}
