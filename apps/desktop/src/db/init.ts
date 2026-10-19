import { invoke } from "@tauri-apps/api/core";
import { hydrateProgress } from "@/achievements/progress";
import { hydrateAlphaSurveys } from "@/alpha/surveys";
import { nudgeManager } from "@/nudges/nudge-manager";
import { calibrationStore } from "@/posture/calibration-store";
import { hydrateRecommendations } from "@/recommendations/use-recommendations";
import { reminderManager } from "@/reminders/reminder-manager";
import { postureMonitor } from "@/posture/posture-monitor";
import { hydrateAppStore } from "@/store/app-store";
import { initSyncLocal } from "@/sync/engine";
import { openDatabase } from "./client";
import { importLegacyLocalStorage } from "./import-legacy";
import { devicesRepo, postureRepo, sessionsRepo } from "./repos";

/**
 * Open the database and load everything the UI needs, before the first render.
 * Retention runs after startup so it never delays the window.
 */
export async function initDatabase(): Promise<void> {
  await openDatabase(); // runs pending migrations (Rust backed the file up first)
  // Before any write: the sync outbox triggers only queue rows stamped with this PC's id.
  await initSyncLocal();
  await devicesRepo.touch(await invoke<string>("device_name").catch(() => "This PC"));
  // Sessions left open by a crash or power loss end at their last heartbeat.
  await sessionsRepo.closeOrphans();
  await importLegacyLocalStorage();
  await Promise.all([
    calibrationStore.hydrate(),
    postureMonitor.hydrate(),
    nudgeManager.hydrate(),
    reminderManager.hydrate(),
    hydrateRecommendations(),
    hydrateProgress(),
    hydrateAlphaSurveys(),
  ]);
  await hydrateAppStore(calibrationStore.active !== null);

  setTimeout(() => {
    postureRepo
      .rollUpOlderThan(12)
      .catch((e: unknown) => console.error("Retention roll-up failed", e));
  }, 30_000);
}
