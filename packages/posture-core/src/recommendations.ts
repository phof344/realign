import type { Issue } from "./thresholds";

/**
 * Rule-based recommendations (ROADMAP Phase 22): specific advice from the user's own recent
 * data. Pure: give it facts and feedback, get the top tips. Wellness guidance, not treatment.
 */

/** Aggregated facts over a recent window (usually the last 7 days). */
export interface InsightFacts {
  /** Minutes with someone at the desk being judged (good + drifting + poor). */
  judgedMinutes: number;
  /** Minutes in which each issue was the dominant one. */
  issueMinutes: Partial<Record<Issue, number>>;
  /** Good posture share (0–1) by part of the day; null if no data. */
  goodByPartOfDay: { morning: number | null; afternoon: number | null; evening: number | null };
  /** Average score by time into a session: first 30 min vs after 90 min. */
  scoreEarly: number | null;
  scoreLate: number | null;
  /** Water (ml) logged before and after noon, summed over the window, and days with any water. */
  waterAm: number;
  waterPm: number;
  waterDays: number;
  /** Reminder answers: fired and done/fixed per type. */
  reminders: Partial<Record<"break" | "eye" | "water" | "nudge", { fired: number; done: number }>>;
  /** Average monitored session length, minutes. */
  avgSessionMinutes: number | null;
}

export interface Recommendation {
  /** Stable rule id; feedback is stored against it. */
  id: string;
  title: string;
  body: string;
  /** Why this tip, from the user's data. */
  evidence: string;
  action?: { label: string; route: string };
  /** Higher shows first. */
  priority: number;
}

export type Feedback = "helped" | "not";

export interface FeedbackState {
  /** Rule id → hidden until (epoch ms). */
  hiddenUntil: Record<string, number>;
  /** Rule id → last answer. */
  answers: Record<string, Feedback>;
}

export const EMPTY_FEEDBACK: FeedbackState = { hiddenUntil: {}, answers: {} };

const DAY = 86_400_000;
/** How long a tip stays hidden after each answer. */
export const HIDE_FOR: Record<Feedback | "dismissed", number> = {
  helped: 14 * DAY,
  not: 30 * DAY,
  dismissed: 7 * DAY,
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const ratio = (r?: { fired: number; done: number }) => (r && r.fired ? r.done / r.fired : null);

/** Enough data to say anything about this person's habits. */
const MIN_JUDGED_MINUTES = 60;

/** General tips for people without enough data yet (one is shown). */
const STARTER_TIPS: Recommendation[] = [
  {
    id: "starter-screen-height",
    title: "Put the top of your screen at eye level",
    body: "A laptop on a few books or a stand, plus a separate keyboard, keeps your head from tipping forward.",
    evidence: "A good first step while Re:Align learns your habits.",
    priority: 1,
  },
  {
    id: "starter-feet",
    title: "Feet flat, back against the chair",
    body: "Scoot back so your lower back touches the backrest. Your shoulders follow on their own.",
    evidence: "A good first step while Re:Align learns your habits.",
    priority: 1,
  },
];

type Rule = (f: InsightFacts) => Recommendation | null;

/** Share of all issue minutes that went to one issue. */
function issueShare(f: InsightFacts, issue: Issue): number {
  const total = Object.values(f.issueMinutes).reduce((a, b) => a + (b ?? 0), 0);
  return total ? (f.issueMinutes[issue] ?? 0) / total : 0;
}

const ISSUE_RULES: Rule[] = [
  (f) => {
    const s = issueShare(f, "forwardHead");
    if (s < 0.35 || (f.issueMinutes.forwardHead ?? 0) < 20) return null;
    return {
      id: "forward-head-screen",
      title: "Raise your screen to stop your head drifting forward",
      body: "Your head tips forward most when the screen sits low. Lift it so your eyes meet the top third, and try a few chin tucks.",
      evidence: `Head forward was ${pct(s)} of your slips this week.`,
      action: { label: "Neck & shoulders routine", route: "/stretches?start=neck" },
      priority: 90 * s,
    };
  },
  (f) => {
    const s = issueShare(f, "leanIn");
    if (s < 0.3 || (f.issueMinutes.leanIn ?? 0) < 20) return null;
    return {
      id: "lean-in-text-size",
      title: "Make the text bigger instead of leaning in",
      body: "Press Ctrl + plus in your browser or notes, or raise Windows display scaling. Your eyes come to the screen less.",
      evidence: `Leaning in was ${pct(s)} of your slips this week.`,
      priority: 85 * s,
    };
  },
  (f) => {
    const s = issueShare(f, "shoulderTilt");
    if (s < 0.3 || (f.issueMinutes.shoulderTilt ?? 0) < 20) return null;
    return {
      id: "shoulder-tilt-setup",
      title: "Even out your setup",
      body: "Leaning to one side usually means the mouse or your notes are off to that side. Bring them closer and sit centred.",
      evidence: `Leaning to one side was ${pct(s)} of your slips this week.`,
      priority: 80 * s,
    };
  },
  (f) => {
    const s = issueShare(f, "headTilt");
    if (s < 0.3 || (f.issueMinutes.headTilt ?? 0) < 20) return null;
    return {
      id: "head-tilt-notes",
      title: "Put your notes next to the screen",
      body: "Tilting your head often comes from reading notes flat on the desk. A cheap document stand at screen height helps.",
      evidence: `A tilted head was ${pct(s)} of your slips this week.`,
      priority: 75 * s,
    };
  },
  (f) => {
    const s = issueShare(f, "headTurn");
    if (s < 0.35 || (f.issueMinutes.headTurn ?? 0) < 30) return null;
    return {
      id: "head-turn-monitor",
      title: "Centre the screen you use most",
      body: 'If you use a second monitor on purpose, you can switch off "Head turned" in Settings so it doesn\'t count.',
      evidence: `A turned head was ${pct(s)} of your slips this week.`,
      action: { label: "Posture settings", route: "/settings" },
      priority: 60 * s,
    };
  },
];

const HABIT_RULES: Rule[] = [
  (f) => {
    if (f.scoreEarly === null || f.scoreLate === null || f.scoreEarly - f.scoreLate < 10)
      return null;
    return {
      id: "shorter-blocks",
      title: "Try shorter study blocks",
      body: "Your posture holds up early in a session and slips later. A 25/5 rhythm gives you a reset before that happens.",
      evidence: `Your score averages ${Math.round(f.scoreEarly)} in the first 30 minutes and ${Math.round(f.scoreLate)} after 90.`,
      action: { label: "Change break rhythm", route: "/reminders" },
      priority: 70,
    };
  },
  (f) => {
    const { morning, afternoon } = f.goodByPartOfDay;
    if (morning === null || afternoon === null || morning - afternoon < 0.15) return null;
    return {
      id: "afternoon-slump",
      title: "Afternoons are harder: add a stretch after lunch",
      body: "A two-minute stretch and a glass of water after lunch resets your posture for the afternoon.",
      evidence: `Good posture ${pct(morning)} in the morning vs ${pct(afternoon)} in the afternoon.`,
      action: { label: "Quick stretch", route: "/stretches?start=quick" },
      priority: 55,
    };
  },
  (f) => {
    if (f.waterDays < 3 || f.waterAm < 500 || f.waterPm > f.waterAm * 0.6) return null;
    return {
      id: "water-afternoon",
      title: "Drink more in the afternoon",
      body: "You drink well in the morning, then forget. Keep a bottle in view after lunch.",
      evidence: `${(f.waterAm / 1000).toFixed(1)} L before noon vs ${(f.waterPm / 1000).toFixed(1)} L after, this week.`,
      priority: 40,
    };
  },
  (f) => {
    const r = ratio(f.reminders.break);
    if (r === null || (f.reminders.break?.fired ?? 0) < 5 || r >= 0.4) return null;
    return {
      id: "breaks-slipping",
      title: "Breaks keep slipping",
      body: "Most break reminders get skipped. Shorter, more frequent breaks (25/5) are easier to actually take.",
      evidence: `You took ${f.reminders.break!.done} of ${f.reminders.break!.fired} breaks this week.`,
      action: { label: "Reminder settings", route: "/reminders" },
      priority: 65,
    };
  },
  (f) => {
    if (f.avgSessionMinutes === null || f.avgSessionMinutes < 120) return null;
    return {
      id: "long-sessions",
      title: "Stand up at least once an hour",
      body: "Your study sessions run long without a real break. Standing for a few minutes helps your back more than any posture fix.",
      evidence: `Your sessions average ${Math.round(f.avgSessionMinutes)} minutes.`,
      priority: 50,
    };
  },
  (f) => {
    const r = f.reminders.nudge;
    if (!r || r.fired < 5 || r.done / r.fired >= 0.5) return null;
    return {
      id: "nudges-ignored",
      title: "Nudges not landing?",
      body: "If nudges feel off, recalibrate in your usual seat, or switch sensitivity to Relaxed so only real slouches count.",
      evidence: `You fixed ${r.done} of ${r.fired} posture nudges this week.`,
      action: { label: "Recalibrate", route: "/calibrations?new=1" },
      priority: 45,
    };
  },
  (f) => {
    const r = ratio(f.reminders.eye);
    if (r === null || (f.reminders.eye?.fired ?? 0) < 5 || r >= 0.4) return null;
    return {
      id: "eye-rest",
      title: "Give your eyes the 20 seconds",
      body: "Look out of a window or across the room until the eye-rest timer ends. It's the cheapest fix for tired eyes.",
      evidence: `You finished ${f.reminders.eye!.done} of ${f.reminders.eye!.fired} eye rests this week.`,
      priority: 35,
    };
  },
  (f) => {
    const { morning, afternoon, evening } = f.goodByPartOfDay;
    const parts = [morning, afternoon, evening].filter((v): v is number => v !== null);
    if (!parts.length || Math.min(...parts) < 0.8) return null;
    return {
      id: "doing-great",
      title: "You're doing great ✨",
      body: "Your posture holds up through the day. Keep the habits that got you here.",
      evidence: "Good posture 80% or more in every part of your day this week.",
      priority: 10,
    };
  },
];

/**
 * The top `limit` tips for these facts, skipping ones hidden by feedback. Tips the user found
 * unhelpful before rank lower when they come back.
 */
export function recommend(
  facts: InsightFacts,
  feedback: FeedbackState,
  now: number,
  limit = 3,
): Recommendation[] {
  const visible = (r: Recommendation) => (feedback.hiddenUntil[r.id] ?? 0) <= now;

  if (facts.judgedMinutes < MIN_JUDGED_MINUTES) {
    return STARTER_TIPS.filter(visible).slice(0, 1);
  }

  return [...ISSUE_RULES, ...HABIT_RULES]
    .map((rule) => rule(facts))
    .filter((r): r is Recommendation => r !== null && visible(r))
    .map((r) => (feedback.answers[r.id] === "not" ? { ...r, priority: r.priority * 0.5 } : r))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit);
}
