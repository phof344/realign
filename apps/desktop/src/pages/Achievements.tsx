import { useEffect, useState } from "react";
import { ACHIEVEMENTS, addDays, mondayOf, weeklySummary } from "@realign/posture-core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import StreakCard from "@/components/StreakCard";
import WeeklySummaryCard from "@/components/WeeklySummaryCard";
import { localDay } from "@/db/client";
import { markAchievementsSeen, useProgress } from "@/achievements/progress";
import { useAppStore, waterGoalMl } from "@/store/app-store";
import { cn } from "@/lib/utils";

/** Streak, weekly summary and badges (Phase 23). */
export default function Achievements() {
  const progress = useProgress();
  const hydration = useAppStore((s) => s.hydration);
  const [today] = useState(() => localDay());
  const [week, setWeek] = useState<"last" | "this">("last");

  // Opening the page counts as having seen every badge unlocked so far.
  useEffect(() => {
    if (progress.loaded) markAchievementsSeen();
  }, [progress.loaded, progress.unlocked]);

  const thisMonday = mondayOf(today);
  const summary = weeklySummary(
    progress.days,
    week === "last" ? addDays(thisMonday, -7) : thisMonday,
    progress.goal,
    waterGoalMl(hydration),
  );
  const unlockedCount = ACHIEVEMENTS.filter((a) => progress.unlocked.has(a.code)).length;

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Achievements</h1>
        <p className="text-sm text-muted-foreground">
          A day counts toward your streak when at least {progress.goal.goodPct}% of your monitored
          time is good posture. Days you don't study don't break it.
        </p>
      </div>

      <StreakCard />

      <div className="grid gap-2">
        <div
          className="inline-flex w-fit rounded-md bg-muted p-0.5 text-xs font-semibold"
          role="group"
          aria-label="Which week"
        >
          {(
            [
              ["last", "Last week"],
              ["this", "This week so far"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              className={cn(
                "rounded px-3 py-1",
                week === v ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
              onClick={() => setWeek(v)}
            >
              {label}
            </button>
          ))}
        </div>
        <WeeklySummaryCard summary={summary} streak={progress.streak.current} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Badges{" "}
            <span className="font-medium text-muted-foreground">
              {unlockedCount} of {ACHIEVEMENTS.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ACHIEVEMENTS.map((a) => {
            const at = progress.unlocked.get(a.code);
            const p = progress.facts ? a.progress(progress.facts) : 0;
            return (
              <div
                key={a.code}
                className={cn(
                  "grid content-start gap-1.5 rounded-lg p-3",
                  at ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
                )}
                data-testid={`badge-${a.code}`}
              >
                <span className={cn("text-2xl", !at && "opacity-40 grayscale")} aria-hidden="true">
                  {a.emoji}
                </span>
                <p className={cn("text-sm font-semibold", at && "text-foreground")}>{a.title}</p>
                <p className="text-xs">{a.description}</p>
                {at ? (
                  <p className="text-xs font-medium">
                    Unlocked{" "}
                    {new Date(at).toLocaleDateString([], { month: "short", day: "numeric" })}
                  </p>
                ) : (
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-background"
                    role="progressbar"
                    aria-label={`${a.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(p * 100)}
                  >
                    <div className="h-full bg-primary" style={{ width: `${p * 100}%` }} />
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </main>
  );
}
