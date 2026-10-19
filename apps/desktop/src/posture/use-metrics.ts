import { useEffect, useRef, useState } from "react";
import { computeFrameMetrics, MetricsWindow, type WindowedMetrics } from "@realign/posture-core";
import { getPoseEngine } from "@/pose/use-pose";

export interface MetricsSnapshot {
  current: WindowedMetrics | null;
  /** One entry per UI update, oldest first, covering about `historySeconds`. */
  history: WindowedMetrics[];
}

/**
 * Live posture metrics: every pose frame → per-frame metrics → 3 s rolling median.
 * React updates are throttled to `updatesPerSecond` so the page doesn't re-render at 15 fps.
 */
export function useMetrics({ updatesPerSecond = 5, historySeconds = 30 } = {}): MetricsSnapshot {
  const [snapshot, setSnapshot] = useState<MetricsSnapshot>({ current: null, history: [] });
  const latest = useRef<WindowedMetrics | null>(null);

  useEffect(() => {
    const window = new MetricsWindow(3000);
    const off = getPoseEngine().onLandmarks((frame) => {
      latest.current = window.push(
        frame.timestamp,
        computeFrameMetrics(frame.landmarks, frame.aspect),
      );
    });
    const max = updatesPerSecond * historySeconds;
    const timer = setInterval(() => {
      const cur = latest.current;
      if (!cur) return;
      setSnapshot((s) => ({ current: cur, history: [...s.history, cur].slice(-max) }));
    }, 1000 / updatesPerSecond);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [updatesPerSecond, historySeconds]);

  return snapshot;
}
