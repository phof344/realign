import { useEffect, useState, useSyncExternalStore } from "react";
import {
  EMPTY_FEEDBACK,
  HIDE_FOR,
  recommend,
  type Feedback,
  type FeedbackState,
  type InsightFacts,
  type Recommendation,
} from "@realign/posture-core";
import { localDay } from "@/db/client";
import { insightsRepo, settingsRepo } from "@/db/repos";

const KEY = "recommendations";
const REFRESH_MS = 10 * 60_000;
const WINDOW_DAYS = 7;

// ---- feedback store (hidden-until and answers, saved in SQLite) ----

let feedback: FeedbackState = EMPTY_FEEDBACK;
const listeners = new Set<() => void>();

function setFeedback(next: FeedbackState): void {
  feedback = next;
  for (const l of listeners) l();
  settingsRepo.set(KEY, next).catch((e: unknown) => console.error("Saving tip feedback failed", e));
}

export async function hydrateRecommendations(): Promise<void> {
  feedback = { ...EMPTY_FEEDBACK, ...(await settingsRepo.get<FeedbackState>(KEY)) };
}

/** "Helped" / "Not for me" — hides the tip for a while and remembers the answer. */
export function answerTip(id: string, answer: Feedback): void {
  setFeedback({
    hiddenUntil: { ...feedback.hiddenUntil, [id]: Date.now() + HIDE_FOR[answer] },
    answers: { ...feedback.answers, [id]: answer },
  });
}

/** Dismiss without an answer: hidden for a week. */
export function dismissTip(id: string): void {
  setFeedback({
    ...feedback,
    hiddenUntil: { ...feedback.hiddenUntil, [id]: Date.now() + HIDE_FOR.dismissed },
  });
}

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + by);
  return localDay(d.getTime());
}

/** Top tips for the last 7 days of data, refreshed every 10 minutes and after any answer. */
export function useRecommendations(limit = 3): Recommendation[] {
  const fb = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => feedback,
  );
  const [facts, setFacts] = useState<InsightFacts | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      const to = localDay();
      insightsRepo.facts(shiftDay(to, -(WINDOW_DAYS - 1)), to).then(
        (f) => {
          if (cancelled) return;
          setFacts(f);
          setNow(Date.now());
        },
        (e: unknown) => console.error("Loading insights failed", e),
      );
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  // `fb` changes when the user answers, so the list updates straight away (an answered tip's
  // hidden-until time is in the future, so comparing against the last load time is enough).
  return facts ? recommend(facts, fb, now, limit) : [];
}
