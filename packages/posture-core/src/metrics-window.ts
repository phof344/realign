import type { FrameMetrics } from "./metrics";

type NumericKey = Exclude<keyof FrameMetrics, "present">;
const NUMERIC_KEYS: readonly NumericKey[] = [
  "shoulderSpan",
  "neckDrop",
  "shoulderTiltDeg",
  "headRollDeg",
  "headYaw",
];

export interface WindowedMetrics extends FrameMetrics {
  /** Share of frames in the window with someone present (0–1). */
  presentRatio: number;
  /** Frames in the window. */
  samples: number;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Rolling median of each metric over the last few seconds. A median ignores one-off spikes
 * (a hand in front of the face) that a mean would smear across the whole window.
 */
export class MetricsWindow {
  private entries: { t: number; m: FrameMetrics }[] = [];

  constructor(private readonly spanMs = 3000) {}

  push(timestamp: number, metrics: FrameMetrics): WindowedMetrics {
    this.entries.push({ t: timestamp, m: metrics });
    const cutoff = timestamp - this.spanMs;
    while (this.entries.length && this.entries[0]!.t <= cutoff) this.entries.shift();
    return this.current();
  }

  current(): WindowedMetrics {
    const n = this.entries.length;
    const present = this.entries.filter((e) => e.m.present).length;
    const out = {
      present: n > 0 && present / n >= 0.5,
      presentRatio: n ? present / n : 0,
      samples: n,
    } as WindowedMetrics;
    for (const k of NUMERIC_KEYS) {
      out[k] = median(this.entries.map((e) => e.m[k]).filter((v): v is number => v !== null));
    }
    return out;
  }

  reset(): void {
    this.entries = [];
  }
}
