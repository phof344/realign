import { MinuteAggregator, type MinuteRecord } from "@realign/posture-core";
import { postureRepo } from "@/db/repos";
import { postureMonitor } from "./posture-monitor";

let started = false;

function save(r: MinuteRecord | null): void {
  if (!r) return;
  // Sessions arrive in Phase 14; until then minutes aren't linked to one.
  postureRepo
    .insertMinute({ ...r, sessionId: null })
    .catch((e: unknown) => console.error("Saving posture minute failed", e));
}

/** Writes one `posture_minutes` row per monitored minute (never per frame). */
export function startMinuteWriter(): void {
  if (started) return;
  started = true;
  const agg = new MinuteAggregator();

  postureMonitor.onFrame((m) => {
    const s = m.snapshot;
    if (!s) return; // not calibrated: nothing to judge yet
    save(agg.push(Date.now(), s.state, s.score, s.dominantIssue));
  });

  // Keep the partial minute when the app closes.
  window.addEventListener("beforeunload", () => save(agg.flush()));
}
