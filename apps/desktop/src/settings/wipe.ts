import { db } from "@/db/client";

/**
 * Forget which account owns this PC's data without deleting the data itself. Used after the
 * account is deleted: keeping the old owner id would block the next account forever.
 */
export async function releaseLocalAccount(): Promise<void> {
  await db().execute("DELETE FROM sync_outbox");
  await db().execute("DELETE FROM sync_local");
  await db().execute("DELETE FROM profile");
}

/**
 * Remove everything this PC saved for the current account (Phase 31). Used when signing out
 * with "delete data" or after deleting the account, so a different account can use this PC.
 *
 * Keeps the PC's device id and the per-PC settings key registry; the next launch recreates the
 * device row. Callers reload the app afterwards so every store starts from defaults.
 */
export async function wipeLocalData(): Promise<void> {
  // Children before parents (posture_minutes references sessions).
  const tables = [
    "posture_minutes",
    "sessions",
    "reminders_log",
    "water_log",
    "achievements",
    "calibrations",
    "settings",
    "profile",
    "devices",
    "posture_days",
    "survey_answers",
    "sync_meta",
    "entitlement",
    "sync_outbox",
    "sync_local",
  ];
  for (const table of tables) {
    await db().execute(`DELETE FROM ${table}`);
  }
  // The manual pause lives in localStorage; everything else is in SQLite.
  localStorage.removeItem("realign.app");
}
