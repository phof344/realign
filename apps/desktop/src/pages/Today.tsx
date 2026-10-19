import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { addDays, ISSUE_INFO, mondayOf, weeklySummary, type Issue } from "@realign/posture-core";
import type { PostureState } from "@realign/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import CameraPreview from "@/components/CameraPreview";
import StreakCard from "@/components/StreakCard";
import TipsForYou from "@/components/TipsForYou";
import WaterCard from "@/components/WaterCard";
import WeeklySummaryCard from "@/components/WeeklySummaryCard";
import { dismissWeekly, useProgress } from "@/achievements/progress";
import { localDay } from "@/db/client";
import type { TodayMinute } from "@/db/repos";
import { usePostureMonitor } from "@/posture/posture-monitor";
import { useSession } from "@/posture/session-writer";
import { useTodayStats } from "@/posture/use-today-stats";
import { statusFor } from "@/store/app-controller";
import { useAppStore, waterGoalMl } from "@/store/app-store";
import { cn } from "@/lib/utils";

const STATE_COLOR: Record<PostureState, string> = {
  good: "var(--good)",
  drifting: "var(--drifting)",
  poor: "var(--poor)",
  away: "var(--muted-foreground)",
  paused: "var(--muted-foreground)",
};
const STATE_PILL: Record<PostureState, string> = {
  good: "Good posture right now",
  drifting: "Drifting a little",
  poor: "Time to sit tall",
  away: "Away from the desk",
  paused: "Paused",
};

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function hm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

function ScoreRing({ score, color }: { score: number | null; color: string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-44">
      <svg viewBox="0 0 168 168" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="84" cy="84" r={r} fill="none" stroke="var(--muted)" strokeWidth="14" />
        <circle
          cx="84"
          cy="84"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (score ?? 0) / 100)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span
          className="text-5xl leading-none font-extrabold tabular-nums"
          data-testid="today-score"
        >
          {score === null ? "—" : Math.round(score)}
        </span>
        <span className="text-xs text-muted-foreground">posture score</span>
      </div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <Card>
      <CardContent className="grid gap-1">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <span className="text-2xl font-bold tabular-nums">
          {value}
          {unit && <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>}
        </span>
      </CardContent>
    </Card>
  );
}

/** Today's posture in 5-minute blocks, from the first monitored minute until now. */
function Timeline({ minutes }: { minutes: TodayMinute[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  if (!minutes.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Your posture timeline fills in as you study today.
      </p>
    );
  }
  const BLOCK = 5 * 60_000;
  const start = Math.floor(minutes[0]!.minuteStart / BLOCK) * BLOCK;
  const blocks: { t: number; state: TodayMinute["state"] | null }[] = [];
  let i = 0;
  for (let t = start; t <= now; t += BLOCK) {
    const counts = { good: 0, drifting: 0, poor: 0, away: 0 };
    while (i < minutes.length && minutes[i]!.minuteStart < t + BLOCK) counts[minutes[i++]!.state]++;
    const total = counts.good + counts.drifting + counts.poor + counts.away;
    const state = total
      ? (Object.keys(counts) as (keyof typeof counts)[]).reduce((a, b) =>
          counts[b] > counts[a] ? b : a,
        )
      : null;
    blocks.push({ t, state });
  }
  const time = (t: number) =>
    new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const mid = blocks[Math.floor(blocks.length / 2)]!.t;

  return (
    <div className="grid gap-1.5">
      <div
        className="flex h-4 gap-px overflow-hidden rounded-full"
        role="img"
        aria-label="Posture across today"
      >
        {blocks.map((b) => (
          <i
            key={b.t}
            className="flex-1"
            title={`${time(b.t)}: ${b.state ?? "not monitored"}`}
            style={{ background: b.state ? STATE_COLOR[b.state] : "var(--muted)" }}
          />
        ))}
      </div>
      <div className="flex justify-between font-mono text-xs text-muted-foreground">
        <span>{time(start)}</span>
        {blocks.length > 6 && <span>{time(mid)}</span>}
        <span>now</span>
      </div>
    </div>
  );
}

/** How many days into a new week last week's summary stays on Today (Mon–Wed). */
const WEEKLY_CARD_DAYS = 3;

/** Last week's summary at the start of a new week, until closed (Phase 23). */
function WeeklyCard() {
  const progress = useProgress();
  const hydration = useAppStore((s) => s.hydration);
  const [today] = useState(() => localDay());
  const thisMonday = mondayOf(today);
  const lastMonday = addDays(thisMonday, -7);
  if (
    !progress.loaded ||
    today >= addDays(thisMonday, WEEKLY_CARD_DAYS) ||
    progress.weeklyDismissed === lastMonday
  ) {
    return null;
  }
  const summary = weeklySummary(progress.days, lastMonday, progress.goal, waterGoalMl(hydration));
  if (!summary.daysMonitored) return null;
  return (
    <WeeklySummaryCard
      summary={summary}
      streak={progress.streak.current}
      title="Last week"
      onClose={() => dismissWeekly(lastMonday)}
    />
  );
}

/** Today dashboard (Phase 20, wireframe "Today"). */
export default function Today() {
  const navigate = useNavigate();
  const monitor = usePostureMonitor();
  const app = useAppStore();
  const session = useSession().current;
  const stats = useTodayStats();
  const [showCamera, setShowCamera] = useState(false);

  const snap = monitor.snapshot;
  const { label } = statusFor(monitor, app);
  const state: PostureState =
    app.pausedUntil || monitor.pauseReason ? "paused" : (snap?.state ?? "paused");
  const issue = snap?.dominantIssue ?? null;

  const sittingMin = (stats?.closedActiveMinutes ?? 0) + (session ? session.activeMs / 60_000 : 0);
  const judged = stats ? stats.goodS + stats.driftingS + stats.poorS : 0;
  const goodPct = judged ? Math.round((stats!.goodS / judged) * 100) : null;
  const topIssue = stats?.topIssue as Issue | null | undefined;

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{greeting()}</h1>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
            {session ? ` · studying for ${hm(session.activeMs / 60_000)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {app.pausedUntil ? (
            <Button variant="secondary" onClick={app.resume}>
              Resume
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => app.pauseFor(15 * 60_000)}>
              Pause 15 min
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/calibrations?new=1">Recalibrate</Link>
          </Button>
          <Button onClick={() => navigate("/stretches?start=quick")}>Start break</Button>
        </div>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="grid justify-items-center gap-3 text-center">
            {showCamera ? (
              <CameraPreview className="max-w-xs" />
            ) : (
              <ScoreRing score={snap?.score ?? null} color={STATE_COLOR[state]} />
            )}
            <span
              className="rounded-full px-3 py-1 text-sm font-bold text-status-foreground"
              style={{ background: STATE_COLOR[state] }}
              data-testid="today-state"
            >
              {snap ? STATE_PILL[state] : label}
            </span>
            {issue && state !== "good" && (
              <p className="text-sm font-medium">{ISSUE_INFO[issue].tip}</p>
            )}
            {topIssue && ISSUE_INFO[topIssue] && (
              <p className="text-sm text-muted-foreground">
                Most common slip today:{" "}
                <span className="font-semibold text-foreground">{ISSUE_INFO[topIssue].label}</span>
              </p>
            )}
            <Button size="sm" variant="ghost" onClick={() => setShowCamera((v) => !v)}>
              {showCamera ? "Show score" : "Show camera"}
            </Button>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-4">
          <Stat label="Sitting today" value={hm(sittingMin)} />
          <Stat
            label="Good posture"
            value={goodPct === null ? "—" : String(goodPct)}
            unit={goodPct === null ? undefined : "%"}
          />
          <Stat label="Breaks taken" value={String(stats?.breaksDone ?? 0)} />
          <Stat label="Eye rests" value={String(stats?.eyeRestsDone ?? 0)} />
        </div>
      </div>

      <StreakCard />

      <WeeklyCard />

      <TipsForYou />

      <WaterCard />

      <Card>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Today's posture</span>
            <span className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              {(["good", "drifting", "poor", "away"] as const).map((s) => (
                <span key={s} className="flex items-center gap-1.5 capitalize">
                  <i className={cn("size-2 rounded-full")} style={{ background: STATE_COLOR[s] }} />
                  {s}
                </span>
              ))}
            </span>
          </div>
          <Timeline minutes={stats?.minutes ?? []} />
        </CardContent>
      </Card>
    </main>
  );
}
