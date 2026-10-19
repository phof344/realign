// Scale helpers shared by the History charts.

/** Clean axis ticks from 0 to at least `max`. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}

/** 5-step sequential teal ramp (one hue, light → dark) mixed from the brand tokens. */
export const HEAT_STEPS = [20, 40, 60, 80, 100].map(
  (p) => `color-mix(in oklab, var(--primary) ${p}%, var(--card))`,
);
