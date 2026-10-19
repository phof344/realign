import {
  DEFAULT_NUDGE_SETTINGS,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_STREAK_GOAL,
} from "@realign/posture-core";
import { setStreakGoal } from "@/achievements/progress";
import { setGpuPreference } from "@/perf/gpu";
import { nudgeManager } from "@/nudges/nudge-manager";
import { DEFAULT_POSTURE_SETTINGS, postureMonitor } from "@/posture/posture-monitor";
import { reminderManager } from "@/reminders/reminder-manager";
import { DEFAULT_CAMERA, DEFAULT_HYDRATION, DEFAULT_PRIVACY, useAppStore } from "@/store/app-store";

/**
 * Put every setting back to its default. Calibrations, history and the chosen camera are kept;
 * those are data, not preferences. Each store saves its own change to SQLite.
 */
export function resetAllSettings(): void {
  postureMonitor.updateSettings(DEFAULT_POSTURE_SETTINGS);
  nudgeManager.updateSettings(DEFAULT_NUDGE_SETTINGS);
  reminderManager.updateSettings(DEFAULT_REMINDER_SETTINGS);
  const app = useAppStore.getState();
  app.setHydration(DEFAULT_HYDRATION);
  app.setCamera(DEFAULT_CAMERA);
  app.setPrivacy(DEFAULT_PRIVACY);
  app.setTheme("system");
  setStreakGoal(DEFAULT_STREAK_GOAL.goodPct);
  setGpuPreference("auto").catch((e: unknown) =>
    console.error("Resetting the GPU setting failed", e),
  );
}
