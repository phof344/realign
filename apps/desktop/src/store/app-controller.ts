import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { PostureState } from "@realign/shared-types";
import { startAuth } from "@/account/auth";
import { startProfile } from "@/account/profile";
import { hydrateRecommendations } from "@/recommendations/use-recommendations";
import { flushBeforeQuit, onPulled, startSync } from "@/sync/engine";
import { hydrateProgress, refreshProgress, startProgress } from "@/achievements/progress";
import { startAlphaSurveys } from "@/alpha/surveys";
import { getCameraService } from "@/camera/use-camera";
import { startCrashReporting } from "@/diagnostics/crash-reporting";
import { startUpdates } from "@/updates/updates";
import { nudgeManager } from "@/nudges/nudge-manager";
import { getPoseEngine } from "@/pose/use-pose";
import { reminderManager } from "@/reminders/reminder-manager";
import { calibrationStore } from "@/posture/calibration-store";
import { startMinuteWriter } from "@/posture/minute-writer";
import { startSessionWriter } from "@/posture/session-writer";
import {
  PAUSE_MESSAGES,
  postureMonitor,
  type MonitorState,
  type SystemHold,
} from "@/posture/posture-monitor";
import { hydrateAppStore, useAppStore, type AppState, type Theme } from "./app-store";

export type TrayState = "good" | "drifting" | "poor" | "paused";

const STATE_LABEL: Record<Exclude<PostureState, "away" | "paused">, string> = {
  good: "Good posture",
  drifting: "Drifting",
  poor: "Sit tall",
};

function timeLabel(epochMs: number): string {
  const d = new Date(epochMs);
  const sameDay = d.toDateString() === new Date().toDateString();
  const hm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return sameDay ? hm : `tomorrow ${hm}`;
}

/** What the tray (and the sidebar status line) should show. */
export function statusFor(m: MonitorState, app: AppState): { state: TrayState; label: string } {
  if (app.pausedUntil)
    return { state: "paused", label: `Paused until ${timeLabel(app.pausedUntil)}` };
  if (m.pauseReason) return { state: "paused", label: PAUSE_MESSAGES[m.pauseReason] };
  if (!m.calibration) return { state: "paused", label: "Not calibrated yet" };
  if (m.presence.away) return { state: "paused", label: "Away" };
  const s = m.snapshot;
  if (!s || s.state === "away" || s.state === "paused") return { state: "paused", label: "Paused" };
  const score = s.score === null ? "" : ` · ${Math.round(s.score)}`;
  return { state: s.state, label: `${STATE_LABEL[s.state]}${score}` };
}

function applyTheme(theme: Theme): void {
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

let started = false;
const TRAY_IDLE_MS = 60_000;

/**
 * Connects the shell to the engines: starts monitoring on launch, honours manual pauses,
 * slows analysis while the window is hidden, mirrors the state in the tray, and handles
 * tray menu actions. Runs once for the app's lifetime.
 */
export function startAppController(): void {
  if (started) return;
  started = true;
  const camera = getCameraService();
  const pose = getPoseEngine();
  const store = useAppStore;

  postureMonitor.start();
  // Minute writer first: on quit, the last partial minute is saved before the session closes.
  startMinuteWriter();
  startSessionWriter();
  nudgeManager.start();
  reminderManager.start();
  startProgress();
  startAuth();
  startProfile();
  startSync();

  // Quit from the tray: push what's queued (a few seconds at most), then close.
  void listen("quit-requested", () => {
    void flushBeforeQuit().finally(() => void invoke("quit_now"));
  });

  // Another PC changed something: reload what the screens and engines read.
  onPulled((tables) => {
    const reload: Promise<unknown>[] = [];
    if (tables.includes("calibrations")) reload.push(calibrationStore.hydrate());
    if (tables.includes("settings")) {
      reload.push(
        postureMonitor.hydrate(),
        nudgeManager.hydrate(),
        reminderManager.hydrate(),
        hydrateRecommendations(),
      );
    }
    if (tables.includes("settings") || tables.includes("achievements")) {
      reload.push(hydrateProgress());
    }
    void Promise.all(reload)
      .then(() => hydrateAppStore(calibrationStore.active !== null))
      .then(() => refreshProgress())
      .catch((e: unknown) => console.error("Reloading after sync failed", e));
  });
  startAlphaSurveys();
  startCrashReporting();
  void startUpdates();

  // ---- PC locked / screen off (Rust watches Windows; Phase 24) ----
  let systemHold: SystemHold | null = null;
  const syncSystem = (s: { locked: boolean; displayOff: boolean }) => {
    const hold: SystemHold | null = s.locked ? "pc-locked" : s.displayOff ? "screen-off" : null;
    if (hold === systemHold) return;
    systemHold = hold;
    postureMonitor.setSystemHold(hold);
    syncPause();
  };

  // ---- manual pause ----
  let resumeTimer: ReturnType<typeof setTimeout> | null = null;
  const syncPause = () => {
    const { pausedUntil } = store.getState();
    if (resumeTimer) clearTimeout(resumeTimer);
    resumeTimer = null;
    if (systemHold) {
      // Nobody can be at the PC: release the camera and stop the model until Windows is back.
      camera.pause();
      if (pausedUntil && pausedUntil > Date.now()) {
        resumeTimer = setTimeout(() => store.getState().resume(), pausedUntil - Date.now());
      }
    } else if (pausedUntil && pausedUntil > Date.now()) {
      camera.pause();
      resumeTimer = setTimeout(() => store.getState().resume(), pausedUntil - Date.now());
    } else {
      if (pausedUntil) store.getState().resume(); // expired while the app was closed
      // Only watch automatically once the user has calibrated (they've already used the camera).
      if (calibrationStore.active && camera.getState().status !== "live") void camera.start();
    }
  };

  // ---- frame rate: window visibility + battery saver ----
  // WebView2 reports "visible" even when hidden in the tray, so Rust tells us instead.
  const syncMode = () => {
    const { windowVisible, onBattery, camera } = store.getState();
    const saving = camera.batterySaver && onBattery;
    pose.setMode(windowVisible && !saving ? "foreground" : "background");
  };
  // After a minute in the tray the page content unmounts (Phase 24: memory); it comes back
  // the moment the window is shown. Monitoring doesn't depend on any page.
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const syncVisibility = (visible: boolean) => {
    store.getState().setWindowVisible(visible);
    syncMode();
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
    if (visible) store.getState().setTrayIdle(false);
    else idleTimer = setTimeout(() => store.getState().setTrayIdle(true), TRAY_IDLE_MS);
  };
  void invoke<boolean>("is_window_visible").then(syncVisibility, () => {});
  void listen<boolean>("window-visibility", (e) => syncVisibility(e.payload));

  // Battery Status API (Chromium/WebView2); not in TypeScript's DOM types.
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<EventTarget & { charging: boolean }>;
  };
  void nav.getBattery?.().then(
    (battery) => {
      const update = () => store.getState().setOnBattery(!battery.charging);
      update();
      battery.addEventListener("chargingchange", update);
    },
    () => {},
  );

  // ---- tray ----
  let lastTray = "";
  const syncTray = () => {
    const app = store.getState();
    const { state, label } = statusFor(postureMonitor.getState(), app);
    const key = `${state}|${label}|${Boolean(app.pausedUntil)}`;
    if (key === lastTray) return;
    lastTray = key;
    invoke("set_tray_state", { state, label, manuallyPaused: Boolean(app.pausedUntil) }).catch(
      () => {},
    );
  };
  postureMonitor.subscribe(syncTray);

  void listen<string>("tray-action", (e) => {
    const s = store.getState();
    switch (e.payload) {
      case "pause-15":
        return s.pauseFor(15 * 60_000);
      case "pause-60":
        return s.pauseFor(60 * 60_000);
      case "pause-tomorrow":
        return s.pauseUntilTomorrow();
      case "resume":
        return s.resume();
      case "water":
        return s.logWater();
      case "break":
        return s.requestBreak();
    }
  });

  // ---- theme ----
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", () => applyTheme(store.getState().theme));

  // ---- react to store changes ----
  let prev = store.getState();
  store.subscribe((next) => {
    if (next.pausedUntil !== prev.pausedUntil) syncPause();
    if (next.theme !== prev.theme) applyTheme(next.theme);
    if (next.pausedUntil !== prev.pausedUntil) syncTray();
    if (next.onBattery !== prev.onBattery || next.camera !== prev.camera) syncMode();
    prev = next;
  });
  // When the first calibration is saved, start watching.
  calibrationStore.subscribe(() => {
    if (!store.getState().pausedUntil && calibrationStore.active) syncPause();
  });

  void invoke<{ locked: boolean; displayOff: boolean }>("system_state").then(syncSystem, () => {});
  void listen<{ locked: boolean; displayOff: boolean }>("system-state", (e) =>
    syncSystem(e.payload),
  );

  applyTheme(store.getState().theme);
  syncPause();
  syncTray();
}
