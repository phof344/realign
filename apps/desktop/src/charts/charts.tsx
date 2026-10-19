// Small SVG charts for History (Phase 21). One series each, brand tokens only, so light and dark
// both work. Specs: columns <= 24px with 4px rounded data-ends, 2px lines, 8px end markers with a
// 2px surface ring, hairline solid grid, hover/focus tooltips that never gate a value.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HEAT_STEPS, niceTicks } from "./scale";

/** Width of a container, kept up to date. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md"
      style={{ left: x, top: y - 8 }}
      role="status"
    >
      {children}
    </div>
  );
}

export interface Point {
  key: string;
  /** Short axis label. */
  label: string;
  value: number | null;
  /** Tooltip heading (e.g. full date). */
  title: string;
}

const PAD = { top: 16, right: 12, bottom: 24, left: 40 };

/** Column chart: magnitude per category (one series). */
export function ColumnChart({
  data,
  max,
  format,
  height = 200,
  footer,
}: {
  data: Point[];
  /** Axis top; defaults to a nice value above the data. */
  max?: number;
  format: (v: number) => string;
  height?: number;
  /** Optional extra row under each column (e.g. break counts), rendered as text. */
  footer?: (p: Point, i: number) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const dataMax = Math.max(0, ...data.map((d) => d.value ?? 0));
  const ticks = niceTicks(max ?? dataMax);
  const top = ticks[ticks.length - 1]!;
  const footerH = footer ? 18 : 0;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom - footerH;
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.min(24, Math.max(4, band * 0.6));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const lastIdx = data.map((d) => d.value !== null).lastIndexOf(true);
  // Label only a few x-axis categories when crowded.
  const every = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44)));

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
              />
              <text
                x={PAD.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {format(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            const v = d.value ?? 0;
            const h = Math.max(0, y(0) - y(v));
            const r = Math.min(4, h, barW / 2);
            const x0 = cx - barW / 2;
            const yTop = y(0) - h;
            // Rounded data-end, square at the baseline.
            const path = `M${x0},${y(0)} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + barW - r} Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r} V${y(0)} Z`;
            return (
              <g key={d.key}>
                {d.value !== null && h > 0 && (
                  <path
                    d={path}
                    fill="var(--primary)"
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {i === lastIdx && d.value !== null && (
                  <text
                    x={cx}
                    y={yTop - 6}
                    textAnchor="middle"
                    className="fill-foreground text-[11px] font-semibold tabular-nums"
                  >
                    {format(d.value)}
                  </text>
                )}
                {i % every === 0 && (
                  <text
                    x={cx}
                    y={PAD.top + plotH + 16}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    {d.label}
                  </text>
                )}
                {footer && (
                  <text
                    x={cx}
                    y={height - 4}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px] tabular-nums"
                  >
                    {footer(d, i)}
                  </text>
                )}
                {/* Hit target: the whole band, taller than the mark. */}
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.title}: ${d.value === null ? "no data" : format(d.value)}`}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <Tooltip x={PAD.left + band * hover + band / 2} y={y(data[hover]!.value ?? 0)}>
          <span className="block font-semibold tabular-nums">
            {data[hover]!.value === null ? "No data" : format(data[hover]!.value!)}
          </span>
          <span className="text-muted-foreground">{data[hover]!.title}</span>
        </Tooltip>
      )}
    </div>
  );
}

/** Line chart: one series over time, with a crosshair that snaps to the nearest point. */
export function LineChart({
  data,
  min = 0,
  max = 100,
  format,
  height = 200,
}: {
  data: Point[];
  min?: number;
  max?: number;
  format: (v: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(max - min).map((t) => t + min);
  const top = ticks[ticks.length - 1]!;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - ((v - min) / (top - min)) * plotH;
  const pts = data
    .map((d, i) => [i, d.value] as const)
    .filter((p): p is [number, number] => p[1] !== null);
  const line = pts
    .map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join("");
  const area = pts.length
    ? `${line} L${x(pts[pts.length - 1]![0])},${y(min)} L${x(pts[0]![0])},${y(min)} Z`
    : "";
  const last = pts[pts.length - 1];
  const every = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44)));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    let bestD = Infinity;
    data.forEach((_, i) => {
      const d = Math.abs(x(i) - PAD.left - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best);
  };

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
              />
              <text
                x={PAD.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {format(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text
                key={d.key}
                x={x(i)}
                y={PAD.top + plotH + 16}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {d.label}
              </text>
            ) : null,
          )}
          {area && <path d={area} fill="var(--primary)" opacity={0.1} />}
          {line && (
            <path
              d={line}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--muted-foreground)"
              strokeWidth={1}
            />
          )}
          {last && (
            <>
              <circle
                cx={x(last[0])}
                cy={y(last[1])}
                r={4}
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth={2}
              />
              <text
                x={x(last[0])}
                y={y(last[1]) - 10}
                textAnchor="middle"
                className="fill-foreground text-[11px] font-semibold tabular-nums"
              >
                {format(last[1])}
              </text>
            </>
          )}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            tabIndex={0}
            aria-label="Score trend; use the table view for exact values"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(data.length - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? 0) - 1));
              if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? 0) + 1));
            }}
          />
        </svg>
      )}
      {hover !== null && data[hover] && (
        <Tooltip x={x(hover)} y={y(data[hover]!.value ?? min)}>
          <span className="block font-semibold tabular-nums">
            {data[hover]!.value === null ? "No data" : format(data[hover]!.value!)}
          </span>
          <span className="text-muted-foreground">{data[hover]!.title}</span>
        </Tooltip>
      )}
    </div>
  );
}

/** Horizontal bars for ranking (e.g. most common issue). Labels and values in text tokens. */
export function BarList({
  items,
}: {
  items: { key: string; label: string; value: number; display: string }[];
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid gap-2.5">
      {items.map((i) => (
        <li
          key={i.key}
          className="grid grid-cols-[8rem_minmax(0,1fr)_auto] items-center gap-3 text-sm"
        >
          <span className="truncate">{i.label}</span>
          <span className="h-3 rounded-r-[4px] bg-muted" title={`${i.label}: ${i.display}`}>
            <span
              className="block h-full rounded-r-[4px] bg-primary"
              style={{ width: `${(i.value / max) * 100}%` }}
            />
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">{i.display}</span>
        </li>
      ))}
    </ul>
  );
}

/** A share against 100% (reminder follow-through): same-hue track, filled to the ratio. */
export function Meter({
  label,
  ratio,
  detail,
}: {
  label: string;
  ratio: number | null;
  detail: string;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {ratio === null ? "—" : `${Math.round(ratio * 100)}%`}
        </span>
      </div>
      <div
        className="h-2 rounded-full bg-secondary"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ratio === null ? undefined : Math.round(ratio * 100)}
        aria-label={label}
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${(ratio ?? 0) * 100}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </div>
  );
}

/** Calendar heatmap: weeks as columns (Mon–Sun rows), cell colour = average score that day. */
export function CalendarHeatmap({
  scores,
  weeks = 12,
  today = new Date(),
}: {
  /** Average score per local day (YYYY-MM-DD). */
  scores: Map<string, number>;
  weeks?: number;
  today?: Date;
}) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const CELL = 14;
  const GAP = 2;
  const LEFT = 28;
  // Start on the Monday `weeks - 1` weeks before this week's Monday.
  const monday = new Date(today);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - (weeks - 1) * 7);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const step = (score: number) => HEAT_STEPS[Math.min(4, Math.max(0, Math.floor(score / 20)))]!;

  const cells: ReactNode[] = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + w * 7 + d);
      if (date > today) continue;
      const key = iso(date);
      const score = scores.get(key);
      const x = LEFT + w * (CELL + GAP);
      const y = d * (CELL + GAP);
      const text = `${date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}: ${
        score === undefined ? "no data" : `average score ${Math.round(score)}`
      }`;
      cells.push(
        <rect
          key={key}
          x={x}
          y={y}
          width={CELL}
          height={CELL}
          rx={3}
          fill={score === undefined ? "var(--muted)" : step(score)}
          tabIndex={0}
          aria-label={text}
          onPointerEnter={() => setHover({ x: x + CELL / 2, y, text })}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover({ x: x + CELL / 2, y, text })}
          onBlur={() => setHover(null)}
        />,
      );
    }
  }
  const width = LEFT + weeks * (CELL + GAP);
  const height = 7 * (CELL + GAP);

  return (
    <div className="grid gap-2">
      <div className="relative w-fit max-w-full overflow-x-auto">
        <svg width={width} height={height} className="block">
          {["Mon", "Wed", "Fri"].map((l, i) => (
            <text
              key={l}
              x={0}
              y={i * 2 * (CELL + GAP) + CELL - 3}
              className="fill-muted-foreground text-[10px]"
            >
              {l}
            </text>
          ))}
          {cells}
        </svg>
        {hover && (
          <Tooltip x={hover.x} y={hover.y}>
            {hover.text}
          </Tooltip>
        )}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>Lower score</span>
        {HEAT_STEPS.map((c) => (
          <i key={c} className="block size-3 rounded-[3px]" style={{ background: c }} />
        ))}
        <span>Higher</span>
        <i className="ml-3 block size-3 rounded-[3px] bg-muted" />
        <span>No data</span>
      </div>
    </div>
  );
}
