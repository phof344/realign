import type { Calibration } from "@realign/shared-types";
import { localDay } from "./client";
import { calibrationsRepo, settingsRepo, waterRepo } from "./repos";

const DONE_KEY = "legacy_import_done";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Before Phase 13 everything lived in localStorage. Copy it into SQLite once, then remove the
 * old keys. Safe to call on every start: it does nothing after the first successful run.
 */
export async function importLegacyLocalStorage(): Promise<void> {
  if (await settingsRepo.get<boolean>(DONE_KEY)) return;

  const cal = read<{ calibrations: Calibration[]; activeId: string | null }>(
    "realign.calibrations",
  );
  if (cal?.calibrations?.length) {
    for (const c of cal.calibrations) await calibrationsRepo.upsert(c);
    await calibrationsRepo.setActive(cal.activeId);
  }

  const posture = read<object>("realign.posture.settings");
  if (posture) await settingsRepo.set("posture", posture);

  const app = read<{ state?: { theme?: string; water?: { date: string; ml: number } } }>(
    "realign.app",
  );
  if (app?.state?.theme) await settingsRepo.set("theme", app.state.theme);
  const water = app?.state?.water;
  if (water && water.ml > 0 && water.date === localDay()) await waterRepo.add(water.ml);

  await settingsRepo.set(DONE_KEY, true);
  try {
    localStorage.removeItem("realign.calibrations");
    localStorage.removeItem("realign.posture.settings");
  } catch {
    // Leftover keys are harmless: the import won't run again.
  }
}
