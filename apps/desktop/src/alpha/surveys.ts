import { useSyncExternalStore } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { inQuietHours } from "@realign/posture-core";
import { localDay } from "@/db/client";
import { settingsRepo, surveysRepo } from "@/db/repos";
import { nudgeManager } from "@/nudges/nudge-manager";
import { reminderManager } from "@/reminders/reminder-manager";
import type { SurveyAnswerPayload, SurveyPayload } from "@/reminder/protocol";

// Alpha surveys (Phase 27): a one-tap "Was that nudge disruptive?" after some nudges, and the
// end-of-alpha questionnaire (pages/AlphaSurvey.tsx). Answers stay in SQLite until the tester
// sends or saves a report.

const KEY = "alpha_surveys";
const MAX_PER_DAY = 2;
const MIN_GAP_MS = 2 * 60 * 60_000;
const ASK_DELAY_MS = 4000;
const CARD_TIMEOUT_S = 20;

interface SurveySettings {
  enabled: boolean;
  /** Local day and how many micro-surveys were asked on it. */
  day: string;
  askedToday: number;
  lastAskedAt: number | null;
}

let settings: SurveySettings = { enabled: false, day: "", askedToday: 0, lastAskedAt: null };
const listeners = new Set<() => void>();

function save(): void {
  for (const l of listeners) l();
  settingsRepo
    .set(KEY, settings)
    .catch((e: unknown) => console.error("Saving survey settings failed", e));
}

export function useAlphaSurveys(): SurveySettings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => settings,
  );
}

export function setAlphaSurveys(enabled: boolean): void {
  settings = { ...settings, enabled };
  save();
}

let pending: { outcome: "fixed" | "ignored"; askedAt: number } | null = null;

function mayAsk(now: number): boolean {
  const today = localDay(now);
  const asked = settings.day === today ? settings.askedToday : 0;
  const nudge = nudgeManager.getState();
  const d = new Date(now);
  return (
    settings.enabled &&
    pending === null &&
    !reminderManager.cardVisible &&
    asked < MAX_PER_DAY &&
    (settings.lastAskedAt === null || now - settings.lastAskedAt >= MIN_GAP_MS) &&
    nudge.focus === "ok" &&
    !inQuietHours(nudge.settings.quietHours, d.getHours() * 60 + d.getMinutes())
  );
}

function ask(outcome: "fixed" | "ignored"): void {
  const now = Date.now();
  if (!mayAsk(now)) return;
  const today = localDay(now);
  settings = {
    ...settings,
    day: today,
    askedToday: (settings.day === today ? settings.askedToday : 0) + 1,
    lastAskedAt: now,
  };
  save();
  pending = { outcome, askedAt: now };
  const payload: SurveyPayload = {
    kind: "survey",
    title: "Was that last nudge disruptive?",
    timeoutS: CARD_TIMEOUT_S,
  };
  invoke("show_reminder", { payload }).catch((e: unknown) => {
    pending = null;
    console.error("Showing the survey failed", e);
  });
  // If a reminder replaced the card, the answer never comes: forget the question.
  setTimeout(
    () => {
      if (pending?.askedAt === now) pending = null;
    },
    (CARD_TIMEOUT_S + 10) * 1000,
  );
}

/** Load the setting; pre-release builds (alpha / beta) ask by default. */
export async function hydrateAlphaSurveys(): Promise<void> {
  const [saved, version] = await Promise.all([
    settingsRepo.get<Partial<SurveySettings>>(KEY),
    getVersion().catch(() => "0.0.0"),
  ]);
  settings = { ...settings, enabled: version.includes("-"), ...saved };
}

let started = false;

export function startAlphaSurveys(): void {
  if (started) return;
  started = true;
  nudgeManager.onOutcome((outcome) => {
    setTimeout(() => ask(outcome), ASK_DELAY_MS);
  });
  void listen<SurveyAnswerPayload>("survey-answer", ({ payload }) => {
    const p = pending;
    pending = null;
    if (!reminderManager.cardVisible) {
      invoke("hide_reminder").catch((e: unknown) => console.error("Hiding the survey failed", e));
    }
    if (!p) return;
    surveysRepo
      .add("nudge", payload.answer, { nudgeOutcome: p.outcome, askedAt: p.askedAt })
      .catch((e: unknown) => console.error("Saving the survey answer failed", e));
  });
}
