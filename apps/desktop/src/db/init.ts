import { calibrationStore } from "@/posture/calibration-store";
import { postureMonitor } from "@/posture/posture-monitor";
import { hydrateAppStore } from "@/store/app-store";
import { openDatabase } from "./client";
import { importLegacyLocalStorage } from "./import-legacy";
import { devicesRepo, postureRepo } from "./repos";

/**
 * Open the database and load everything the UI needs, before the first render.
 * Retention runs after startup so it never delays the window.
 */
export async function initDatabase(): Promise<void> {
  await openDatabase(); // runs pending migrations (Rust backed the file up first)
  await devicesRepo.touch();
  await importLegacyLocalStorage();
  await Promise.all([calibrationStore.hydrate(), postureMonitor.hydrate(), hydrateAppStore()]);

  setTimeout(() => {
    postureRepo
      .rollUpOlderThan(12)
      .catch((e: unknown) => console.error("Retention roll-up failed", e));
  }, 30_000);
}
