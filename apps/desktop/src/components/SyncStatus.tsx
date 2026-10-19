import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { devicesRepo } from "@/db/repos";
import { syncNow, useSync, type SyncPhase } from "@/sync/engine";
import { cn } from "@/lib/utils";

const PHASE: Record<SyncPhase, { label: string; dot: string }> = {
  "signed-out": { label: "Not syncing", dot: "bg-muted-foreground" },
  idle: { label: "Synced", dot: "bg-good" },
  syncing: { label: "Syncing…", dot: "bg-primary animate-pulse" },
  offline: { label: "Offline", dot: "bg-drifting" },
  error: { label: "Sync problem", dot: "bg-poor" },
  "other-account": { label: "Paused: another account's data", dot: "bg-poor" },
};

/** "3 min ago" with a clock that ticks, so render stays pure. */
function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

function ago(at: number, now: number): string {
  const min = Math.round((now - at) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(at).toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Sync state, "Sync now" and the PCs on this account (Phase 30). */
export function SyncCard() {
  const sync = useSync();
  const now = useNow();
  const p = PHASE[sync.phase];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Sync</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className={cn("size-2.5 rounded-full", p.dot)} />
            <span className="font-semibold" data-testid="sync-phase">
              {p.label}
            </span>
            {sync.lastSyncedAt && sync.phase !== "syncing" && (
              <span className="text-muted-foreground">· last {ago(sync.lastSyncedAt, now)}</span>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={sync.phase === "syncing" || sync.phase === "other-account"}
            onClick={() => void syncNow()}
          >
            Sync now
          </Button>
        </div>
        {sync.pending > 0 && sync.phase !== "syncing" && (
          <p className="text-xs text-muted-foreground">
            {sync.pending} change{sync.pending === 1 ? "" : "s"} waiting to upload.
          </p>
        )}
        {sync.message && (
          <p
            className={cn(
              "text-sm",
              sync.phase === "error" || sync.phase === "other-account"
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {sync.message}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Settings, calibrations, history, water and badges sync every few minutes. Video never
          leaves this PC; only the numbers do.
        </p>
      </CardContent>
    </Card>
  );
}

export function DevicesCard() {
  const { lastSyncedAt } = useSync();
  const now = useNow();
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof devicesRepo.list>>>([]);

  // Reload after each sync: another PC may have appeared.
  useEffect(() => {
    let cancelled = false;
    devicesRepo.list().then(
      (d) => {
        if (!cancelled) setDevices(d);
      },
      (e: unknown) => console.error("Loading devices failed", e),
    );
    return () => {
      cancelled = true;
    };
  }, [lastSyncedAt]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Your PCs</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">
                {d.name}
                {d.thisPc && (
                  <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                    This PC
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">
                {d.thisPc ? "now" : ago(d.lastSeen, now)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
