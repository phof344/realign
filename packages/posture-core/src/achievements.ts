// Streaks, achievements and the weekly summary (Phase 23). Pure logic over per-day facts;
// the app loads the facts from SQLite and stores which achievements are unlocked.

/** One local calendar day of saved data. */
export interface DayFacts {
  day: string; // YYYY-MM-DD (local)
  /** Seconds judged good / drifting / poor (away time excluded). */
  judgedS: number;
  goodS: number;
  /** Average of the day's minute scores, and how many minutes had a score. */
  avgScore: number | null;
  scoredMinutes: number;
  waterMl: number;
  breaksDone: number;
  eyeRestsDone: number;
  stretchesDone: number;
  /** Judged / good seconds late at night (22:00–04:00) and early (05:00–08:00), local time. */
  lateJudgedS: number;
  lateGoodS: number;
  earlyJudgedS: number;
  earlyGoodS: number;
}

export interface StreakGoal {
  /** Good-posture share (of judged time) needed for the day to count, in percent. */
  goodPct: number;
}
export const DEFAULT_STREAK_GOAL: StreakGoal = { goodPct: 70 };

/** A day needs this much judged time before it can count toward (or break) a streak. */
export const MIN_STREAK_MINUTES = 30;

export const goodShare = (good: number, judged: number): number | null =>
  judged > 0 ? good / judged : null;

/** Whether the day was monitored long enough to count at all. */
export const dayCounts = (d: DayFacts): boolean => d.judgedS >= MIN_STREAK_MINUTES * 60;

/** Whether the day hit the good-posture goal. */
export function dayMet(d: DayFacts, goal: StreakGoal): boolean {
  return dayCounts(d) && d.goodS / d.judgedS >= goal.goodPct / 100;
}

export interface StreakInfo {
  /** Goal days in a row, counting today if it's already met. */
  current: number;
  best: number;
  todayMet: boolean;
  /** Today's good share so far (0–1), or null before any judged time. */
  todayShare: number | null;
  /** Judged minutes today, to show "x more minutes" before today can count. */
  todayMinutes: number;
}

/**
 * Days without enough monitoring (weekends, days off) are rest days: they neither extend nor
 * break a streak. Only a monitored day that misses the goal breaks it. Today can't break a
 * streak until it's over.
 */
export function computeStreak(days: DayFacts[], today: string, goal: StreakGoal): StreakInfo {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const todayFacts = sorted.find((d) => d.day === today);
  const todayMet = todayFacts ? dayMet(todayFacts, goal) : false;

  let best = 0;
  let run = 0;
  for (const d of sorted) {
    if (d.day > today || !dayCounts(d)) continue;
    if (dayMet(d, goal)) best = Math.max(best, ++run);
    else if (d.day !== today) run = 0;
  }

  let current = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const d = sorted[i]!;
    if (d.day > today || !dayCounts(d)) continue;
    if (dayMet(d, goal)) current++;
    else if (d.day !== today) break;
  }

  return {
    current,
    best,
    todayMet,
    todayShare: todayFacts ? goodShare(todayFacts.goodS, todayFacts.judgedS) : null,
    todayMinutes: todayFacts ? todayFacts.judgedS / 60 : 0,
  };
}

// ---- achievements ----

export interface AchievementFacts {
  days: DayFacts[];
  streak: StreakInfo;
  goal: StreakGoal;
  calibrations: number;
  waterGoalMl: number;
  /** Good share for the last full week and the week before (null without enough data). */
  weekShare: number | null;
  prevWeekShare: number | null;
}

export interface Achievement {
  code: string;
  title: string;
  description: string;
  emoji: string;
  /** Progress toward it (0–1), for locked badges. */
  progress: (f: AchievementFacts) => number;
}

const sum = (f: AchievementFacts, k: keyof DayFacts) =>
  f.days.reduce((a, d) => a + (d[k] as number), 0);
const countDays = (f: AchievementFacts, test: (d: DayFacts) => boolean) =>
  f.days.filter(test).length;
const toward = (have: number, need: number) => Math.min(1, have / need);
const share = (good: number, judged: number, minJudgedS: number, pct: number) =>
  judged >= minJudgedS && good / judged >= pct;

/** About 15 badges. Codes are stored in SQLite: never rename one. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  {
    code: "first-calibration",
    title: "First Calibration",
    description: "Set up your sitting-tall baseline.",
    emoji: "🎯",
    progress: (f) => toward(f.calibrations, 1),
  },
  {
    code: "first-hour",
    title: "First Hour",
    description: "Study for an hour with Re:Align watching your back.",
    emoji: "⏱️",
    progress: (f) => toward(sum(f, "judgedS"), 3600),
  },
  {
    code: "first-goal",
    title: "Goal Getter",
    description: "Hit your good-posture goal for a day.",
    emoji: "✅",
    progress: (f) => toward(f.streak.best, 1),
  },
  {
    code: "streak-3",
    title: "3-Day Streak",
    description: "Hit your goal three study days in a row.",
    emoji: "🔥",
    progress: (f) => toward(f.streak.best, 3),
  },
  {
    code: "streak-7",
    title: "7-Day Streak",
    description: "A full week of study days on goal.",
    emoji: "🔥",
    progress: (f) => toward(f.streak.best, 7),
  },
  {
    code: "streak-30",
    title: "30-Day Streak",
    description: "Thirty study days on goal in a row.",
    emoji: "🏆",
    progress: (f) => toward(f.streak.best, 30),
  },
  {
    code: "spine-of-steel",
    title: "Spine of Steel",
    description: "90% good posture across at least an hour in one day.",
    emoji: "🦴",
    progress: (f) =>
      toward(
        countDays(f, (d) => share(d.goodS, d.judgedS, 3600, 0.9)),
        1,
      ),
  },
  {
    code: "hydration-hero",
    title: "Hydration Hero",
    description: "Reach your water goal on 5 days.",
    emoji: "💧",
    progress: (f) =>
      toward(
        countDays(f, (d) => d.waterMl >= f.waterGoalMl),
        5,
      ),
  },
  {
    code: "eye-master",
    title: "20-20-20 Master",
    description: "Finish 50 eye rests.",
    emoji: "👀",
    progress: (f) => toward(sum(f, "eyeRestsDone"), 50),
  },
  {
    code: "break-champ",
    title: "Break Champ",
    description: "Actually get up for 25 breaks.",
    emoji: "🚶",
    progress: (f) => toward(sum(f, "breaksDone"), 25),
  },
  {
    code: "first-stretch",
    title: "First Stretch",
    description: "Finish a guided stretch.",
    emoji: "🙆",
    progress: (f) => toward(sum(f, "stretchesDone"), 1),
  },
  {
    code: "limber",
    title: "Limber",
    description: "Finish 20 guided stretches.",
    emoji: "🧘",
    progress: (f) => toward(sum(f, "stretchesDone"), 20),
  },
  {
    code: "night-owl-saver",
    title: "Night Owl Saver",
    description: "Keep 70% good posture through 30+ minutes after 10 pm.",
    emoji: "🦉",
    progress: (f) =>
      toward(
        countDays(f, (d) => share(d.lateGoodS, d.lateJudgedS, 1800, 0.7)),
        1,
      ),
  },
  {
    code: "early-bird",
    title: "Early Bird",
    description: "Keep 70% good posture through 30+ minutes before 8 am.",
    emoji: "🐦",
    progress: (f) =>
      toward(
        countDays(f, (d) => share(d.earlyGoodS, d.earlyJudgedS, 1800, 0.7)),
        1,
      ),
  },
  {
    code: "century",
    title: "Century",
    description: "100 hours of monitored study.",
    emoji: "💯",
    progress: (f) => toward(sum(f, "judgedS"), 100 * 3600),
  },
  {
    code: "comeback",
    title: "Comeback",
    description: "Raise your weekly good posture by 10 points.",
    emoji: "📈",
    progress: (f) =>
      f.weekShare === null || f.prevWeekShare === null
        ? 0
        : toward(Math.max(0, f.weekShare - f.prevWeekShare), 0.1),
  },
];

/** Codes of every achievement the facts have earned. */
export function earnedAchievements(f: AchievementFacts): string[] {
  return ACHIEVEMENTS.filter((a) => a.progress(f) >= 1).map((a) => a.code);
}

// ---- weekly summary ----

export interface WeeklySummary {
  /** Monday and Sunday of the week (local, YYYY-MM-DD). */
  weekStart: string;
  weekEnd: string;
  daysMonitored: number;
  judgedMinutes: number;
  goodShare: number | null;
  avgScore: number | null;
  goalDays: number;
  breaksDone: number;
  eyeRestsDone: number;
  stretchesDone: number;
  waterGoalDays: number;
  /** Day with the highest good share (at least 30 judged minutes). */
  bestDay: { day: string; share: number } | null;
  /** Good share change vs the week before, in points (null without both weeks). */
  changePts: number | null;
}

function weekTotals(days: DayFacts[]): { judged: number; good: number } {
  return days.reduce((a, d) => ({ judged: a.judged + d.judgedS, good: a.good + d.goodS }), {
    judged: 0,
    good: 0,
  });
}

/** Good share for a set of days, needing at least an hour judged. */
export function weekShare(days: DayFacts[]): number | null {
  const t = weekTotals(days);
  return t.judged >= 3600 ? t.good / t.judged : null;
}

/**
 * Summary of the week `weekStart`..`weekStart + 6`. `days` may include other dates; only the
 * week's own days (and the week before, for the change) are used.
 */
export function weeklySummary(
  days: DayFacts[],
  weekStart: string,
  goal: StreakGoal,
  waterGoalMl: number,
): WeeklySummary {
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  const week = days.filter((d) => d.day >= weekStart && d.day <= weekEnd);
  const prev = days.filter((d) => d.day >= prevStart && d.day < weekStart);
  const t = weekTotals(week);
  const scored = week.reduce((a, d) => a + d.scoredMinutes, 0);
  const scoreSum = week.reduce((a, d) => a + (d.avgScore ?? 0) * d.scoredMinutes, 0);

  let bestDay: WeeklySummary["bestDay"] = null;
  for (const d of week) {
    if (!dayCounts(d)) continue;
    const s = d.goodS / d.judgedS;
    if (!bestDay || s > bestDay.share) bestDay = { day: d.day, share: s };
  }

  const now = weekShare(week);
  const before = weekShare(prev);
  return {
    weekStart,
    weekEnd,
    daysMonitored: week.filter(dayCounts).length,
    judgedMinutes: t.judged / 60,
    goodShare: goodShare(t.good, t.judged),
    avgScore: scored ? scoreSum / scored : null,
    goalDays: week.filter((d) => dayMet(d, goal)).length,
    breaksDone: week.reduce((a, d) => a + d.breaksDone, 0),
    eyeRestsDone: week.reduce((a, d) => a + d.eyeRestsDone, 0),
    stretchesDone: week.reduce((a, d) => a + d.stretchesDone, 0),
    waterGoalDays: week.filter((d) => d.waterMl >= waterGoalMl).length,
    bestDay,
    changePts: now !== null && before !== null ? Math.round((now - before) * 100) : null,
  };
}

// ---- local-date helpers (YYYY-MM-DD, calendar arithmetic without time zones) ----

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Monday of the week containing `day`. */
export function mondayOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}
