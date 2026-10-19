import { useEffect, useState } from "react";
import { ISSUE_INFO, ISSUES, limitsFor, type Sensitivity } from "@realign/posture-core";
import type { PostureState } from "@realign/shared-types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePostureMonitor } from "@/posture/posture-monitor";
import { cn } from "@/lib/utils";

const STATE_STYLE: Record<PostureState, { label: string; className: string }> = {
  good: { label: "Good", className: "bg-good text-status-foreground" },
  drifting: { label: "Drifting", className: "bg-drifting text-status-foreground" },
  poor: { label: "Poor", className: "bg-poor text-status-foreground" },
  away: { label: "Away", className: "bg-muted text-muted-foreground" },
  paused: { label: "Paused", className: "bg-muted text-muted-foreground" },
};

const WAIT_OPTIONS = [10, 20, 30, 45, 60];

/** Re-render once a second for "time in state". */
function useNow(): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** Live view of the posture classifier (Phase 9). */
export default function ClassifierPanel() {
  const { snapshot, calibration, settings, log, monitor } = usePostureMonitor();
  const now = useNow();

  useEffect(() => monitor.start(), [monitor]);

  if (!calibration || !snapshot) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Classifier</CardTitle>
          <CardDescription>
            Calibrate first. The classifier judges you against your calibration.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const limits = limitsFor(calibration, settings.sensitivity, settings.ignoredIssues);
  const shownIssues = ISSUES.filter((i) => !settings.ignoredIssues.includes(i));
  const style = STATE_STYLE[snapshot.state];
  const issue = snapshot.dominantIssue;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle className="text-base">Classifier</CardTitle>
          <CardDescription>
            Worse states need {settings.minDurationMs / 1000} s without a break. Improving needs 3
            s.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div
            className="inline-flex rounded-md bg-muted p-0.5 font-semibold"
            role="group"
            aria-label="Sensitivity"
          >
            {(["relaxed", "balanced", "strict"] as Sensitivity[]).map((s) => (
              <button
                key={s}
                className={cn(
                  "rounded px-2.5 py-1 capitalize",
                  settings.sensitivity === s ? "bg-card shadow-sm" : "text-muted-foreground",
                )}
                onClick={() => monitor.updateSettings({ sensitivity: s })}
              >
                {s}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Wait</span>
            <select
              id="classifier-wait"
              className="h-7 rounded-md border bg-card px-1.5"
              value={settings.minDurationMs / 1000}
              onChange={(e) =>
                monitor.updateSettings({ minDurationMs: Number(e.target.value) * 1000 })
              }
            >
              {WAIT_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s} s
                </option>
              ))}
            </select>
          </label>
        </div>
      </CardHeader>

      <CardContent className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="grid content-start gap-3">
          <div className="flex items-center gap-3">
            <span
              className={cn("rounded-full px-3 py-1 text-sm font-bold", style.className)}
              data-testid="classifier-state"
            >
              {style.label}
            </span>
            <span className="text-sm text-muted-foreground tabular-nums">
              for {duration(now - snapshot.since)}
            </span>
          </div>
          <p className="tabular-nums" data-testid="classifier-score">
            <span className="text-5xl font-extrabold">
              {snapshot.score === null ? "—" : Math.round(snapshot.score)}
            </span>
            <span className="ml-1 text-sm text-muted-foreground">score</span>
          </p>
          <p className="text-sm" data-testid="classifier-issue">
            {issue ? (
              <>
                <span className="font-semibold">{ISSUE_INFO[issue].label}</span>
                <span className="text-muted-foreground"> · "{ISSUE_INFO[issue].tip}"</span>
              </>
            ) : (
              <span className="text-muted-foreground">No issue right now</span>
            )}
          </p>

          <div className="grid gap-1 text-xs">
            <p className="font-semibold text-muted-foreground">Recent changes</p>
            {log.length === 0 && <p className="text-muted-foreground">Nothing yet.</p>}
            {log.slice(0, 6).map((e, i) => (
              <p key={`${e.at}-${i}`} className="text-muted-foreground tabular-nums">
                <span className="text-foreground">{duration(now - e.at)} ago</span> ·{" "}
                {e.type === "stateChanged"
                  ? `${STATE_STYLE[e.from].label} → ${STATE_STYLE[e.to].label}`
                  : e.type === "issueDetected"
                    ? `Issue: ${ISSUE_INFO[e.issue].label}`
                    : e.type === "away"
                      ? "Left the desk"
                      : e.type === "breakTaken"
                        ? `Break taken (${duration(e.awayMs)})`
                        : `Back after ${duration(e.awayMs)}`}
              </p>
            ))}
          </div>
        </div>

        <div className="grid content-start gap-2.5">
          {shownIssues.map((i) => {
            const sev = snapshot.severities[i];
            const driftMark = limits[i].drift / limits[i].poor; // share of the poor line
            const level =
              sev === null ? "none" : sev >= 1 ? "poor" : sev >= driftMark ? "drifting" : "good";
            const MAX = 1.5;
            return (
              <div key={i} className="grid gap-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">{ISSUE_INFO[i].label}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {sev === null ? "—" : `${Math.round(sev * 100)}% of poor`}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-200",
                      level === "poor"
                        ? "bg-poor"
                        : level === "drifting"
                          ? "bg-drifting"
                          : "bg-good",
                    )}
                    style={{ width: `${Math.min(sev ?? 0, MAX) * (100 / MAX)}%` }}
                  />
                  {/* drifting and poor lines */}
                  <span
                    className="absolute inset-y-0 w-px bg-foreground/40"
                    style={{ left: `${(driftMark * 100) / MAX}%` }}
                  />
                  <span
                    className="absolute inset-y-0 w-px bg-foreground/70"
                    style={{ left: `${100 / MAX}%` }}
                  />
                </div>
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">
            Thin line = drifting, thick line = poor
            {calibration.slouch ? " (tuned to your slouch sample)" : ""}.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
