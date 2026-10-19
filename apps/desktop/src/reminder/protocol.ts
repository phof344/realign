import type { ReminderKind } from "@realign/posture-core";

/** What the main app sends to the reminder card window ("reminder-show"). */
export interface ReminderPayload {
  kind: ReminderKind;
  title: string;
  body: string;
  /** Eye rest: seconds to count down; completes on its own. */
  countdownS?: number;
  /** Break: offer "Start stretch". */
  offerStretch?: boolean;
  /** Water: the one-click amount to log. */
  waterMl?: number;
}

/** What the card sends back ("reminder-action"). "stretch" = start a guided stretch; "water" = log a drink. */
export interface ReminderActionPayload {
  kind: ReminderKind;
  action: "done" | "snoozed" | "dismissed" | "stretch" | "water";
}

/** Alpha micro-survey shown on the same card (Phase 27): "Was that nudge disruptive?" */
export interface SurveyPayload {
  kind: "survey";
  title: string;
  /** Seconds before the card closes unanswered. */
  timeoutS: number;
}

export type SurveyChoice = "fine" | "a-bit" | "very" | "skipped";

/** The card's answer ("survey-answer"). */
export interface SurveyAnswerPayload {
  answer: SurveyChoice;
}

export type CardPayload = ReminderPayload | SurveyPayload;
