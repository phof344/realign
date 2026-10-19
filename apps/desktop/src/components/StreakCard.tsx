import { Link } from "react-router";
import { MIN_STREAK_MINUTES } from "@realign/posture-core";
import { Card, CardContent } from "@/components/ui/card";
import { useProgress } from "@/achievements/progress";

/** Today's streak and progress toward the day's good-posture goal (Phase 23). */
export default function StreakCard() {
  const { loaded, streak, goal, unlocked } = useProgress();
  if (!loaded) return null;

  const pct = streak.todayShare === null ? null : Math.round(streak.todayShare * 100);
  const minutesLeft = Math.max(0, Math.ceil(MIN_STREAK_MINUTES - streak.todayMinutes));
  const line = streak.todayMet
    ? `Today's goal reached: ${pct}% good. Nice.`
    : minutesLeft > 0
      ? `Today counts after ${minutesLeft} more monitored minute${minutesLeft === 1 ? "" : "s"}.`
      : `${pct}% good so far; the goal is ${goal.goodPct}%.`;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">
            {streak.current ? "🔥" : "🌱"}
          </span>
          <div>
            <p className="font-semibold" data-testid="streak-current">
              {streak.current ? `${streak.current}-day streak` : "Start a streak today"}
            </p>
            <p className="text-xs text-muted-foreground">
              Best {streak.best} · goal {goal.goodPct}% good posture
            </p>
          </div>
        </div>
        <div className="grid min-w-48 flex-1 gap-1.5">
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Good posture today"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct ?? 0}
          >
            <div
              className={streak.todayMet ? "h-full bg-good" : "h-full bg-primary"}
              style={{ width: `${Math.min(100, ((pct ?? 0) / goal.goodPct) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">{line}</p>
        </div>
        <Link to="/achievements" className="text-sm font-semibold text-primary hover:underline">
          {unlocked.size} badge{unlocked.size === 1 ? "" : "s"} →
        </Link>
      </CardContent>
    </Card>
  );
}
