import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAppStore, waterGoalMl, waterToday } from "@/store/app-store";

const CUPS = [150, 250, 500];

/** Minutes since the last drink, refreshed every minute. */
function useMinutesSince(at: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return at === null ? null : Math.max(0, Math.floor((now - at) / 60_000));
}

/** Today's water: progress ring and one-click cups (Phase 17). */
export default function WaterCard() {
  const app = useAppStore();
  const ml = waterToday(app);
  const goal = waterGoalMl(app.hydration);
  const share = Math.min(ml / goal, 1);
  const since = useMinutesSince(app.lastWaterAt);
  const r = 34;
  const c = 2 * Math.PI * r;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-5">
        <div className="relative size-24 shrink-0">
          <svg
            viewBox="0 0 80 80"
            className="size-full -rotate-90"
            role="img"
            aria-label={`${ml} of ${goal} ml`}
          >
            <circle cx="40" cy="40" r={r} fill="none" stroke="var(--muted)" strokeWidth="8" />
            <circle
              cx="40"
              cy="40"
              r={r}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - share)}
              className="transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <span className="absolute inset-0 grid place-content-center text-center leading-tight">
            <span className="text-lg font-bold tabular-nums">{(ml / 1000).toFixed(2)}</span>
            <span className="text-[11px] text-muted-foreground">
              of {(goal / 1000).toFixed(1)} L
            </span>
          </span>
        </div>
        <div className="grid min-w-0 gap-2">
          <div>
            <p className="font-semibold">Water</p>
            <p className="text-xs text-muted-foreground" data-testid="water-since">
              {ml >= goal
                ? "Goal reached today 💧"
                : since === null
                  ? "Nothing logged yet today."
                  : `Last drink ${since === 0 ? "just now" : `${since} min ago`}.`}{" "}
              Ctrl+Alt+W logs {app.hydration.cupMl} ml from anywhere.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {CUPS.map((cup) => (
              <Button
                key={cup}
                size="sm"
                variant={cup === app.hydration.cupMl ? "default" : "outline"}
                onClick={() => app.logWater(cup)}
              >
                + {cup} ml
              </Button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
