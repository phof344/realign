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
