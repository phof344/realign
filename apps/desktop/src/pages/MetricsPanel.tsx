import { relativeToBaseline, type WindowedMetrics } from "@realign/posture-core";
import type { Baseline } from "@realign/shared-types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCalibrations } from "@/posture/calibration-store";
import { useMetrics } from "@/posture/use-metrics";

type Row = {
  key: string;
  label: string;
  hint: string;
  value: (m: WindowedMetrics) => number | null;
  format: (v: number) => string;
};

/** Small line chart of the last 30 s, scaled to its own range. */
function Sparkline({ values }: { values: (number | null)[] }) {
  const pts = values
    .map((v, i) => [i, v] as const)
    .filter((p): p is [number, number] => p[1] !== null);
  if (pts.length < 2) return <div className="h-8 w-40 rounded bg-muted" />;
  const ys = pts.map((p) => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = (hi - lo) * 0.15 || 0.01;
  const W = 160;
  const H = 32;
  const x = (i: number) => (i / Math.max(values.length - 1, 1)) * W;
  const y = (v: number) => H - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * H;
  const d = pts
    .map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join("");
  const [li, lv] = pts[pts.length - 1]!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-40 overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke="var(--primary)" strokeWidth={1.75} strokeLinejoin="round" />
      <circle cx={x(li)} cy={y(lv)} r={2.5} fill="var(--primary)" />
    </svg>
  );
}

const signed = (v: number, digits: number, unit = "") =>
  `${v > 0 ? "+" : ""}${v.toFixed(digits)}${unit}`;

/** Rows when no calibration exists: raw values. */
const RAW_ROWS: Row[] = [
  {
    key: "neckDrop",
    label: "Neck drop",
    hint: "Falls when you slouch or push your head forward",
    value: (m) => m.neckDrop,
    format: (v) => v.toFixed(2),
  },
  {
    key: "leanIn",
    label: "Shoulder span",
    hint: "Grows when you move closer to the screen",
    value: (m) => m.shoulderSpan,
    format: (v) => v.toFixed(2),
  },
  {
    key: "shoulderTilt",
    label: "Shoulder tilt",
    hint: "Moves away from 0 when you lean to one side",
    value: (m) => m.shoulderTiltDeg,
    format: (v) => `${v.toFixed(1)}°`,
  },
  {
    key: "headRoll",
    label: "Head roll",
    hint: "Moves away from 0 when you tilt your head",
    value: (m) => m.headRollDeg,
    format: (v) => `${v.toFixed(1)}°`,
  },
  {
    key: "headYaw",
    label: "Head turn",
    hint: "Moves away from 0 when you look to the side",
    value: (m) => m.headYaw,
    format: (v) => v.toFixed(2),
  },
];

/** Rows relative to the active calibration: what the classifier (Phase 9) will judge. */
function relativeRows(b: Baseline): Row[] {
  const rel = (m: WindowedMetrics) => relativeToBaseline(m, b);
  return [
    {
      key: "neckDrop",
      label: "Neck drop",
      hint: "1.00× = as calibrated. Lower = slouching or head forward",
      value: (m) => rel(m).neckDropRatio,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: "leanIn",
      label: "Lean-in",
      hint: "1.00× = as calibrated. Higher = closer to the screen",
      value: (m) => rel(m).leanIn,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: "shoulderTilt",
      label: "Shoulder tilt",
      hint: "Degrees away from your calibrated shoulders",
      value: (m) => rel(m).shoulderTiltDelta,
      format: (v) => signed(v, 1, "°"),
    },
    {
      key: "headRoll",
      label: "Head roll",
      hint: "Degrees away from your calibrated head position",
      value: (m) => rel(m).headRollDelta,
      format: (v) => signed(v, 1, "°"),
    },
    {
      key: "headYaw",
      label: "Head turn",
      hint: "Change since calibration. ± = looking to a side",
      value: (m) => rel(m).headYawDelta,
      format: (v) => signed(v, 2),
    },
  ];
}

/** Live readout of every posture metric, relative to the active calibration when there is one. */
export default function MetricsPanel() {
  const { current, history } = useMetrics();
  const { active } = useCalibrations();
  const rows = active ? relativeRows(active.baseline) : RAW_ROWS;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle className="text-base">Posture metrics</CardTitle>
          <CardDescription>
            {active
              ? `Compared with your "${active.name}" calibration. 3-second rolling median.`
              : "Raw values. Calibrate to compare with your own good posture."}
          </CardDescription>
        </div>
        <span className="text-sm" data-testid="metric-present">
          {current
            ? current.present
              ? `Present · ${Math.round(current.presentRatio * 100)}%`
              : "Nobody at the desk"
            : "Waiting for frames"}
        </span>
      </CardHeader>
      <CardContent className="grid gap-1">
        {rows.map((r) => {
          const v = current ? r.value(current) : null;
          return (
            <div
              key={r.key}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b py-2 last:border-b-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">{r.label}</p>
                <p className="truncate text-xs text-muted-foreground">{r.hint}</p>
              </div>
              <span
                className="w-16 text-right text-lg font-bold tabular-nums"
                data-testid={`metric-${r.key}`}
              >
                {v === null ? "—" : r.format(v)}
              </span>
              <Sparkline values={history.map(r.value)} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
