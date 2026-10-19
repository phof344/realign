import { Button } from "@/components/ui/button";
import { installUpdate, snoozeUpdate, useUpdates } from "@/updates/updates";

/** "Update ready" strip at the top of the window; never interrupts (Phase 26). */
export default function UpdateBanner() {
  const { status, snoozed } = useUpdates();
  if (status.kind === "installing") {
    const pct = status.total ? Math.round((status.downloaded / status.total) * 100) : null;
    return (
      <div
        className="rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground"
        role="status"
      >
        Downloading Re:Align {status.info.version}
        {pct === null ? "…" : ` — ${pct}%.`} The app restarts when it's done.
      </div>
    );
  }
  if (status.kind !== "available" || snoozed === status.info.version) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground"
      role="status"
    >
      <span>
        Re:Align {status.info.version} is ready. Installing takes under a minute and restarts the
        app.
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={() => snoozeUpdate(status.info.version)}>
          Later
        </Button>
        <Button size="sm" onClick={() => void installUpdate()}>
          Install and restart
        </Button>
      </div>
    </div>
  );
}
