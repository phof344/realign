import { useSyncExternalStore } from "react";
import {
  addDays,
  computeStreak,
  DEFAULT_STREAK_GOAL,
  earnedAchievements,
  mondayOf,
  weekShare,
  type AchievementFacts,
  type DayFacts,
  type StreakGoal,
  type StreakInfo,
} from "@realign/posture-core";
import { localDay } from "@/db/client";
import { achievementsRepo, settingsRepo } from "@/db/repos";
import { calibrationStore } from "@/posture/calibration-store";
import { useAppStore, waterGoalMl } from "@/store/app-store";

const GOAL_KEY = "streak_goal";
const SEEN_KEY = "achievements_seen";
const WEEKLY_KEY = "weekly_card_dismissed";
/** Choices for the daily good-posture goal (percent). */
export const GOAL_OPTIONS = [50, 60, 70, 80, 90] as const;

const REFRESH_MS = 5 * 60_000;
/** Earliest day queried: all history (minute rows are kept for 12 months). */
const FIRST_DAY = "2000-01-01";

export interface ProgressState {
  loaded: boolean;
  goal: StreakGoal;
  days: DayFacts[];
  streak: StreakInfo;
  facts: AchievementFacts | null;
  /** code → unlock time (epoch ms). */
  unlocked: ReadonlyMap<string, number>;
  /** Codes the user has already looked at on the Achievements page. */
  seen: ReadonlySet<string>;
  /** Unlocked while the app was running, waiting for their quiet toast. */
  toasts: readonly string[];
  /** Monday of the last week whose summary card was closed on Today. */
  weeklyDismissed: string | null;
}

const EMPTY_STREAK: StreakInfo = {
  current: 0,
  best: 0,
  todayMet: false,
  todayShare: null,
  todayMinutes: 0,
};

let state: ProgressState = {
  loaded: false,
  goal: DEFAULT_STREAK_GOAL,
  days: [],
  streak: EMPTY_STREAK,
  facts: null,
  unlocked: new Map(),
  seen: new Set(),
  toasts: [],
  weeklyDismissed: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<ProgressState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function save(p: Promise<unknown>, what: string): void {
  p.catch((e: unknown) => console.error(`Saving ${what} failed`, e));
}

export function useProgress(): ProgressState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Load the goal, unlocked badges and what's been seen (at startup, before the UI renders). */
export async function hydrateProgress(): Promise<void> {
  const [goal, seen, unlocked, weeklyDismissed] = await Promise.all([
    settingsRepo.get<Partial<StreakGoal>>(GOAL_KEY),
    settingsRepo.get<string[]>(SEEN_KEY),
    achievementsRepo.unlocked(),
    settingsRepo.get<string>(WEEKLY_KEY),
  ]);
  state = {
    ...state,
    goal: { ...DEFAULT_STREAK_GOAL, ...goal },
    seen: new Set(seen ?? []),
    unlocked,
    weeklyDismissed,
  };
}

let refreshing: Promise<void> | null = null;
let firstRefresh = true;

/**
 * Recompute streak and badges from saved data and unlock anything newly earned. Badges earned
 * while the app was closed unlock quietly; ones earned while it runs get a small toast.
 */
export function refreshProgress(): Promise<void> {
  refreshing ??= (async () => {
    try {
      const today = localDay();
      const days = await achievementsRepo.days(FIRST_DAY, today);
      const streak = computeStreak(days, today, state.goal);
      const lastWeek = addDays(mondayOf(today), -7);
      const inWeek = (from: string) =>
        days.filter((d) => d.day >= from && d.day <= addDays(from, 6));
      const facts: AchievementFacts = {
        days,
        streak,
        goal: state.goal,
        calibrations: Math.max(
          calibrationStore.getState().calibrations.length,
          state.unlocked.has("first-calibration") ? 1 : 0,
        ),
        waterGoalMl: waterGoalMl(useAppStore.getState().hydration),
        weekShare: weekShare(inWeek(lastWeek)),
        prevWeekShare: weekShare(inWeek(addDays(lastWeek, -7))),
      };

      const fresh = earnedAchievements(facts).filter((c) => !state.unlocked.has(c));
      const unlocked = new Map(state.unlocked);
      const now = Date.now();
      for (const code of fresh) {
        unlocked.set(code, now);
        save(achievementsRepo.unlock(code, now), "achievement");
      }
      set({
        loaded: true,
        days,
        streak,
        facts,
        unlocked,
        toasts: firstRefresh ? state.toasts : [...state.toasts, ...fresh],
      });
      firstRefresh = false;
    } catch (e) {
      console.error("Refreshing streaks and achievements failed", e);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export function setStreakGoal(goodPct: number): void {
  const goal = { ...state.goal, goodPct };
  set({ goal });
  save(settingsRepo.set(GOAL_KEY, goal), "streak goal");
  void refreshProgress();
}

/** Called by the Achievements page: everything unlocked so far counts as seen. */
export function markAchievementsSeen(): void {
  if ([...state.unlocked.keys()].every((c) => state.seen.has(c))) return;
  const seen = new Set([...state.seen, ...state.unlocked.keys()]);
  set({ seen });
  save(settingsRepo.set(SEEN_KEY, [...seen]), "seen achievements");
}

export function dismissToast(code: string): void {
  set({ toasts: state.toasts.filter((c) => c !== code) });
}

/** Close the weekly card on Today for the week starting `weekStart`. */
export function dismissWeekly(weekStart: string): void {
  set({ weeklyDismissed: weekStart });
  save(settingsRepo.set(WEEKLY_KEY, weekStart), "weekly card");
}

let started = false;
let soon: ReturnType<typeof setTimeout> | null = null;

/** Refresh shortly after something that could earn a badge (debounced). */
function refreshSoon(): void {
  if (soon) clearTimeout(soon);
  soon = setTimeout(() => void refreshProgress(), 3000);
}

/** Refresh at startup, every 5 minutes, and soon after a calibration or a drink. */
export function startProgress(): void {
  if (started) return;
  started = true;
  void refreshProgress();
  setInterval(() => void refreshProgress(), REFRESH_MS);
  calibrationStore.subscribe(refreshSoon);
  useAppStore.subscribe((s, prev) => {
    if (s.water !== prev.water || s.hydration !== prev.hydration) refreshSoon();
  });
}
