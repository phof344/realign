import { ISSUE_INFO } from "@realign/posture-core";
import { Card, CardContent } from "@/components/ui/card";
import WaterCard from "@/components/WaterCard";
import { usePostureMonitor } from "@/posture/posture-monitor";
import { statusFor } from "@/store/app-controller";
import { useAppStore } from "@/store/app-store";

/** Minimal Today screen until the real dashboard (Phase 20). */
export default function Today() {
  const monitor = usePostureMonitor();
  const app = useAppStore();
  const { label } = statusFor(monitor, app);
  const s = monitor.snapshot;
  const issue = s?.dominantIssue;
  const sittingMin = Math.floor(monitor.presence.sittingMs / 60_000);

  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Today</h1>
        <p className="text-sm text-muted-foreground">The full dashboard arrives in Phase 20.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Right now</span>
            <span className="text-lg font-bold">{label}</span>
            {issue && (
              <span className="text-sm text-muted-foreground">{ISSUE_INFO[issue].tip}</span>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Posture score</span>
            <span className="text-3xl font-extrabold tabular-nums">
              {s?.score != null ? Math.round(s.score) : "—"}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1">
            <span className="text-xs font-semibold text-muted-foreground">Sitting for</span>
            <span className="text-3xl font-extrabold tabular-nums">
              {sittingMin}
              <span className="ml-1 text-sm font-medium text-muted-foreground">min</span>
            </span>
          </CardContent>
        </Card>
      </div>
      <WaterCard />
    </main>
  );
}
