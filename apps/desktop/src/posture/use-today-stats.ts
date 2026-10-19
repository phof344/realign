import { useEffect, useState } from "react";
import { localDay } from "@/db/client";
import { todayRepo, type TodayStats } from "@/db/repos";
import { currentSessionId } from "./session-writer";

const REFRESH_MS = 30_000;

/**
 * Today's saved figures (posture minutes, sessions, reminders), reloaded every 30 s and at
 * midnight. Live values (score, current session) come from the engines, not from here.
 */
export function useTodayStats(): TodayStats | null {
  const [stats, setStats] = useState<TodayStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      todayRepo.stats(localDay(), currentSessionId()).then(
        (s) => {
          if (!cancelled) setStats(s);
        },
        (e: unknown) => console.error("Loading today's stats failed", e),
      );
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return stats;
}
