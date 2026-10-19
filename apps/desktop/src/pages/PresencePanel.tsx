import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PAUSE_MESSAGES, usePostureMonitor } from "@/posture/posture-monitor";
import { usePose } from "@/pose/use-pose";
import { useSession } from "@/posture/session-writer";
import { cn } from "@/lib/utils";

function useNow(): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function minutes(ms: number): string {
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return m ? `${m} min ${s} s` : `${s} s`;
}

/** At the desk or away, sitting time and breaks (Phase 10). */
export default function PresencePanel() {
  const { presence, pauseReason, monitor } = usePostureMonitor();
  const { state: pose } = usePose();
  const session = useSession().current;
  const now = useNow();

  useEffect(() => monitor.start(), [monitor]);

  const status = pauseReason
    ? { label: PAUSE_MESSAGES[pauseReason], dot: "bg-muted-foreground" }
    : presence.away
      ? { label: "Away", dot: "bg-muted-foreground" }
      : { label: "At the desk", dot: "bg-good" };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle className="text-base">Presence</CardTitle>
          <CardDescription>
            Away after 10 s out of view. 5 min away counts as a break and resets the sitting timer.
          </CardDescription>
        </div>
        <span
          className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-semibold"
          data-testid="presence-status"
        >
          <span className={cn("size-2 rounded-full", status.dot)} />
          {status.label}
        </span>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">Sitting for</dt>
            <dd className="text-lg font-bold tabular-nums" data-testid="presence-sitting">
              {minutes(presence.sittingMs)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">Away for</dt>
            <dd className="text-lg font-bold tabular-nums">
              {presence.away && presence.awaySince !== null
                ? minutes(now - presence.awaySince)
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">Breaks</dt>
            <dd className="text-lg font-bold tabular-nums">
              {presence.breaks}
              {presence.lastBreakAt !== null && (
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  last {minutes(now - presence.lastBreakAt)} ago
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">Analysing</dt>
            <dd className="text-lg font-bold tabular-nums">{pose.fps} fps</dd>
          </div>
        </dl>
        <p className="mt-4 border-t pt-3 text-sm" data-testid="session-line">
          <span className="font-semibold">Session: </span>
          {session ? (
            <span className="text-muted-foreground tabular-nums">
              since{" "}
              {new Date(session.startedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              · active {minutes(session.activeMs)} · away {minutes(session.awayMs)}
              {session.avgScore !== null && ` · avg score ${Math.round(session.avgScore)}`}
            </span>
          ) : (
            <span className="text-muted-foreground">
              No session. One starts when you sit down and ends after 30 min away.
            </span>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
