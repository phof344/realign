import { getVersion } from "@tauri-apps/api/app";
import { surveysRepo } from "@/db/repos";

/** System Usability Scale (Brooke, 1996), worded for Re:Align. Odd items positive, even negative. */
export const SUS_ITEMS = [
  "I think I would like to use Re:Align frequently.",
  "I found Re:Align unnecessarily complex.",
  "I thought Re:Align was easy to use.",
  "I think I would need help from someone technical to use Re:Align.",
  "I found the parts of Re:Align (nudges, reminders, history) worked well together.",
  "I thought there was too much inconsistency in Re:Align.",
  "I imagine most students would learn to use Re:Align very quickly.",
  "I found Re:Align very awkward to use.",
  "I felt very confident using Re:Align.",
  "I needed to learn a lot of things before I could get going with Re:Align.",
] as const;

export const AGREE_LABELS = [
  "Strongly disagree",
  "Disagree",
  "Neutral",
  "Agree",
  "Strongly agree",
] as const;

export const DISRUPTION_LABELS = [
  "Not at all",
  "Slightly",
  "Somewhat",
  "Quite a bit",
  "A lot",
] as const;

export const PAIN_LABELS = [
  "Much worse",
  "A bit worse",
  "No change",
  "A bit better",
  "Much better",
] as const;

export interface FinalSurvey {
  /** 1–5 per SUS item, null until answered. */
  sus: (number | null)[];
  /** 1–5: how much nudges disrupted focus. */
  disruption: number | null;
  /** 1–5: neck / back / shoulder discomfort since starting. */
  pain: number | null;
  fixFirst: string;
  keep: string;
}

export const EMPTY_SURVEY: FinalSurvey = {
  sus: SUS_ITEMS.map(() => null),
  disruption: null,
  pain: null,
  fixFirst: "",
  keep: "",
};

export function complete(s: FinalSurvey): boolean {
  return s.sus.every((v) => v !== null) && s.disruption !== null && s.pain !== null;
}

/** 0–100. Above ~68 is above average. */
export function susScore(sus: (number | null)[]): number | null {
  if (sus.some((v) => v === null)) return null;
  const total = sus.reduce<number>((a, v, i) => a + (i % 2 === 0 ? v! - 1 : 5 - v!), 0);
  return total * 2.5;
}

/** Micro-survey answers so far, e.g. { fine: 5, "a-bit": 2, very: 0, skipped: 3 }. */
async function nudgeSummary(): Promise<Record<string, number>> {
  const answers = await surveysRepo.list("nudge");
  const counts: Record<string, number> = { fine: 0, "a-bit": 0, very: 0, skipped: 0 };
  for (const a of answers) {
    const k = String(a.answer);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

export async function saveFinalSurvey(s: FinalSurvey): Promise<void> {
  await surveysRepo.add("final", { ...s, susScore: susScore(s.sus) });
}

/** Plain-text report for the team (sent through feedback or saved as a file). */
export async function finalSurveyReport(s: FinalSurvey): Promise<string> {
  const [version, nudges] = await Promise.all([getVersion().catch(() => "?"), nudgeSummary()]);
  const lines = [
    `Re:Align ${version} — end-of-alpha survey`,
    "",
    `SUS score: ${susScore(s.sus) ?? "incomplete"}`,
    ...SUS_ITEMS.map(
      (q, i) => `  ${i + 1}. ${q} → ${s.sus[i] ? AGREE_LABELS[s.sus[i]! - 1] : "—"}`,
    ),
    "",
    `Nudges disrupted focus: ${s.disruption ? DISRUPTION_LABELS[s.disruption - 1] : "—"}`,
    `Discomfort since starting: ${s.pain ? PAIN_LABELS[s.pain - 1] : "—"}`,
    "",
    `Fix first: ${s.fixFirst.trim() || "—"}`,
    `Keep: ${s.keep.trim() || "—"}`,
    "",
    `Nudge micro-survey: ${Object.entries(nudges)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}`,
  ];
  return lines.join("\n");
}
