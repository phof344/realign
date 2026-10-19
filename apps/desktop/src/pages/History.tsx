import { useEffect, useState } from "react";
import { ISSUE_INFO, type Issue } from "@realign/posture-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarList,
  CalendarHeatmap,
  ColumnChart,
  LineChart,
  Meter,
  type Point,
} from "@/charts/charts";
import { localDay } from "@/db/client";
import { historyRepo, type DayRow, type HourRow } from "@/db/repos";
import { cn } from "@/lib/utils";

type Range = "day" | "week" | "month";
const RANGE_DAYS: Record<Range, number> = { day: 1, week: 7, month: 30 };
const HEATMAP_WEEKS = 12;

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + by);
  return localDay(d.getTime());
}

/** Every local day from `from` to `to`, inclusive. */
function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shiftDay(d, 1)) out.push(d);
  return out;
}

interface Totals {
  avgScore: number | null;
  goodPct: number | null;
  sittingMin: number;
  breaks: number;
}

function totals(rows: DayRow[]): Totals {
  let judged = 0;
  let good = 0;
  let scoreW = 0;
  let sitting = 0;
  let breaks = 0;
  for (const r of rows) {
    const j = r.goodS + r.driftingS + r.poorS;
    judged += j;
    good += r.goodS;
    if (r.avgScore !== null) scoreW += r.avgScore * j;
    sitting += r.activeMinutes;
    breaks += r.breaksDone;
  }
  return {
    avgScore: judged ? scoreW / judged : null,
    goodPct: judged ? (good / judged) * 100 : null,
    sittingMin: sitting,
    breaks,
  };
}

interface HistoryData {
  current: DayRow[];
  previous: DayRow[];
  hourly: HourRow[];
  issues: { issue: string; minutes: number }[];
  adherence: { type: string; done: number; total: number }[];
  heat: DayRow[];
  from: string;
  to: string;
}

function useHistory(range: Range): { data: HistoryData | null; loading: boolean } {
  const [data, setData] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const to = localDay();
    const n = RANGE_DAYS[range];
    const from = shiftDay(to, -(n - 1));
    const prevTo = shiftDay(from, -1);
    const prevFrom = shiftDay(prevTo, -(n - 1));
    const heatFrom = shiftDay(to, -(HEATMAP_WEEKS * 7));
    void (async () => {
      setLoading(true);
      try {
        const [current, previous, hourly, issues, adherence, heat] = await Promise.all([
          historyRepo.daily(from, to),
          historyRepo.daily(prevFrom, prevTo),
          range === "day" ? historyRepo.hourly(to) : Promise.resolve([]),
          historyRepo.issues(from, to),
          historyRepo.adherence(from, to),
          historyRepo.daily(heatFrom, to),
        ]);
        if (!cancelled) setData({ current, previous, hourly, issues, adherence, heat, from, to });
      } catch (e) {
        console.error("Loading history failed", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [range]);

  return { data, loading };
}

function Delta({
  now,
  before,
  unit,
  label,
}: {
  now: number | null;
  before: number | null;
  unit: string;
  label: string;
}) {
  if (now === null || before === null)
    return <span className="text-xs text-muted-foreground">No earlier data</span>;
  const d = now - before;
  if (Math.abs(d) < 0.5)
    return <span className="text-xs text-muted-foreground">Same as {label}</span>;
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {d > 0 ? "▲" : "▼"} {Math.abs(Math.round(d))}
      {unit} vs {label}
    </span>
  );
}

function Tile({
  label,
  value,
  unit,
  delta,
}: {
  label: string;
  value: string;
  unit?: string;
  delta: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="grid gap-1">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <span className="text-2xl font-bold">
          {value}
          {unit && <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>}
        </span>
        {delta}
      </CardContent>
    </Card>
  );
}

const hm = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

const REMINDER_LABEL: Record<string, string> = {
  nudge: "Posture nudges fixed",
  break: "Breaks taken",
  eye: "Eye rests done",
  water: "Water reminders answered",
  stretch: "Stretch routines finished",
};

/** History & progress (Phase 21). */
export default function History() {
  const [range, setRange] = useState<Range>("week");
  const [table, setTable] = useState(false);
  const { data, loading } = useHistory(range);

  const prevLabel =
    range === "day" ? "yesterday" : range === "week" ? "last week" : "previous 30 days";
  const now = data ? totals(data.current) : null;
  const before = data ? totals(data.previous) : null;
  const empty = data !== null && data.heat.length === 0;

  // Fill every day (or hour) so gaps show as gaps.
  const byDay = new Map(data?.current.map((r) => [r.day, r]));
  const days = data ? daysBetween(data.from, data.to) : [];
  const dayLabel = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(
      [],
      range === "week" ? { weekday: "short" } : { day: "numeric" },
    );
  const dayTitle = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString([], {
      weekday: "long",
      month: "short",
      day: "numeric",
    });

  const goodSeries: Point[] =
    range === "day"
      ? Array.from({ length: 24 }, (_, h) => {
          const r = data?.hourly.find((x) => x.hour === h);
          return {
            key: String(h),
            label: `${h}:00`,
            value: r && r.judgedS ? (r.goodS / r.judgedS) * 100 : null,
            title: `${h}:00 – ${h + 1}:00`,
          };
        }).filter((_, i, all) => {
          // Trim empty hours before the first and after the last data point.
          const first = all.findIndex((x) => x.value !== null);
          const last = all.map((x) => x.value !== null).lastIndexOf(true);
          return first === -1 || (i >= first && i <= last);
        })
      : days.map((d) => {
          const r = byDay.get(d);
          const judged = r ? r.goodS + r.driftingS + r.poorS : 0;
          return {
            key: d,
            label: dayLabel(d),
            value: judged ? (r!.goodS / judged) * 100 : null,
            title: dayTitle(d),
          };
        });

  const scoreSeries: Point[] =
    range === "day"
      ? goodSeries.map((p) => {
          const r = data?.hourly.find((x) => String(x.hour) === p.key);
          return { ...p, value: r?.avgScore ?? null };
        })
      : days.map((d) => ({
          key: d,
          label: dayLabel(d),
          value: byDay.get(d)?.avgScore ?? null,
          title: dayTitle(d),
        }));

  const sittingSeries: Point[] = days.map((d) => ({
    key: d,
    label: dayLabel(d),
    value: byDay.has(d) ? (byDay.get(d)!.activeMinutes ?? 0) / 60 : null,
    title: dayTitle(d),
  }));

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">History</h1>
          <p className="text-sm text-muted-foreground">How your posture and habits are going.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md bg-muted p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Time range"
          >
            {(["day", "week", "month"] as Range[]).map((r) => (
              <button
                key={r}
                className={cn(
                  "rounded px-3 py-1 capitalize",
                  range === r ? "bg-card shadow-sm" : "text-muted-foreground",
                )}
                onClick={() => setRange(r)}
              >
                {r}
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={() => setTable((t) => !t)}>
            {table ? "Show charts" : "Show as table"}
          </Button>
        </div>
      </div>

      {empty ? (
        <Card>
          <CardContent className="grid gap-1 py-8 text-center">
            <p className="font-semibold">Your history starts today</p>
            <p className="text-sm text-muted-foreground">
              Charts fill in as you study with Re:Align running. Come back after a day or two.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className={cn("grid gap-4 transition-opacity", loading && data && "opacity-60")}>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Tile
              label="Average score"
              value={now?.avgScore == null ? "—" : String(Math.round(now.avgScore))}
              delta={
                <Delta
                  now={now?.avgScore ?? null}
                  before={before?.avgScore ?? null}
                  unit=" pts"
                  label={prevLabel}
                />
              }
            />
            <Tile
              label="Good posture"
              value={now?.goodPct == null ? "—" : String(Math.round(now.goodPct))}
              unit={now?.goodPct == null ? undefined : "%"}
              delta={
                <Delta
                  now={now?.goodPct ?? null}
                  before={before?.goodPct ?? null}
                  unit=" pts"
                  label={prevLabel}
                />
              }
            />
            <Tile
              label="Sitting"
              value={hm(now?.sittingMin ?? 0)}
              delta={
                <Delta
                  now={now ? now.sittingMin : null}
                  before={before?.sittingMin || null}
                  unit=" min"
                  label={prevLabel}
                />
              }
            />
            <Tile
              label="Breaks taken"
              value={String(now?.breaks ?? 0)}
              delta={
                <Delta
                  now={now ? now.breaks : null}
                  before={before ? before.breaks : null}
                  unit=""
                  label={prevLabel}
                />
              }
            />
          </div>

          {table ? (
            <Card>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 font-semibold">Day</th>
                      <th className="py-2 text-right font-semibold">Avg score</th>
                      <th className="py-2 text-right font-semibold">Good posture</th>
                      <th className="py-2 text-right font-semibold">Sitting</th>
                      <th className="py-2 text-right font-semibold">Breaks</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {days.map((d) => {
                      const r = byDay.get(d);
                      const judged = r ? r.goodS + r.driftingS + r.poorS : 0;
                      return (
                        <tr key={d} className="border-t">
                          <td className="py-2">{dayTitle(d)}</td>
                          <td className="py-2 text-right">
                            {r?.avgScore != null ? Math.round(r.avgScore) : "—"}
                          </td>
                          <td className="py-2 text-right">
                            {judged ? `${Math.round((r!.goodS / judged) * 100)}%` : "—"}
                          </td>
                          <td className="py-2 text-right">{r ? hm(r.activeMinutes) : "—"}</td>
                          <td className="py-2 text-right">{r ? r.breaksDone : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Good posture, % of monitored time {range === "day" ? "per hour" : "per day"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ColumnChart data={goodSeries} max={100} format={(v) => `${Math.round(v)}%`} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Average posture score</CardTitle>
                </CardHeader>
                <CardContent>
                  <LineChart data={scoreSeries} format={(v) => String(Math.round(v))} />
                </CardContent>
              </Card>

              {range !== "day" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Sitting time per day, with breaks taken below
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ColumnChart
                      data={sittingSeries}
                      format={(v) => `${Math.round(v * 10) / 10} h`}
                      footer={(p) => {
                        const b = byDay.get(p.key)?.breaksDone;
                        return b ? `${b}×` : "";
                      }}
                    />
                  </CardContent>
                </Card>
              )}
            </>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Most common issues</CardTitle>
              </CardHeader>
              <CardContent>
                {data?.issues.length ? (
                  <BarList
                    items={data.issues.map((i) => ({
                      key: i.issue,
                      label: ISSUE_INFO[i.issue as Issue]?.label ?? i.issue,
                      value: i.minutes,
                      display: `${i.minutes} min`,
                    }))}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No posture issues recorded in this period.
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Reminder follow-through</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {data?.adherence.length ? (
                  data.adherence.map((a) => (
                    <Meter
                      key={a.type}
                      label={REMINDER_LABEL[a.type] ?? a.type}
                      ratio={a.total ? a.done / a.total : null}
                      detail={`${a.done} of ${a.total}`}
                    />
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No reminders in this period yet.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Last {HEATMAP_WEEKS} weeks</CardTitle>
            </CardHeader>
            <CardContent>
              <CalendarHeatmap
                weeks={HEATMAP_WEEKS}
                scores={
                  new Map(
                    (data?.heat ?? [])
                      .filter((r) => r.avgScore !== null)
                      .map((r) => [r.day, r.avgScore!] as const),
                  )
                }
              />
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
