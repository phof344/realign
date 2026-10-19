import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localDay } from "@/db/client";
import { settingsRepo, waterRepo } from "@/db/repos";

export type Theme = "system" | "light" | "dark";

const today = () => localDay();
const THEME_KEY = "theme";
const HYDRATION_KEY = "hydration";
const CAMERA_KEY = "camera";
const PRIVACY_KEY = "privacy";
const ONBOARDING_KEY = "onboarding";
const TIPS_KEY = "tips_tour";
const CONSENT_KEY = "consent";
/** Bump when the privacy promise shown during onboarding changes meaningfully. */
export const CONSENT_VERSION = 1;

export interface OnboardingState {
  done: boolean;
  /** Step to resume at (0-based). */
  step: number;
}

export interface CameraSettings {
  /** On battery, analyse at the low background rate even with the window open. */
  batterySaver: boolean;
}
export const DEFAULT_CAMERA: CameraSettings = { batterySaver: true };

export interface PrivacySettings {
  /** Opt-in crash reports (Phase 25). Off unless the user turns it on. */
  crashReports: boolean;
}
export const DEFAULT_PRIVACY: PrivacySettings = { crashReports: false };

export interface HydrationSettings {
  /** "weight": goal from body weight (about 33 ml per kg); "manual": goalMl as set. */
  goalMode: "manual" | "weight";
  goalMl: number;
  weightKg: number | null;
  /** What one click logs (tray, hotkey, reminder card). */
  cupMl: number;
}

export const DEFAULT_HYDRATION: HydrationSettings = {
  goalMode: "manual",
  goalMl: 2000,
  weightKg: null,
  cupMl: 250,
};

/** Today's goal: from weight when chosen (kept within 1.5–3.5 L), otherwise the manual goal. */
export function waterGoalMl(h: HydrationSettings): number {
  if (h.goalMode === "weight" && h.weightKg) {
    return Math.min(3500, Math.max(1500, Math.round((h.weightKg * 33) / 50) * 50));
  }
  return h.goalMl;
}

function save(p: Promise<unknown>, what: string): void {
  p.catch((e: unknown) => console.error(`Saving ${what} failed`, e));
}

/** 06:00 tomorrow, local time: "pause until tomorrow" means until the next study day starts. */
export function tomorrowMorning(now = new Date()): number {
  const t = new Date(now);
  t.setDate(t.getDate() + 1);
  t.setHours(6, 0, 0, 0);
  return t.getTime();
}

export interface AppState {
  /** Main window showing (false when hidden in the tray). */
  windowVisible: boolean;
  /** Hidden in the tray for a while: the page content is unmounted to save memory. */
  trayIdle: boolean;
  /** Manual pause from the tray: monitoring is off until this time (epoch ms). */
  pausedUntil: number | null;
  theme: Theme;
  /** Water logged today (rows in `water_log`). Check `date` against today before showing. */
  water: { date: string; ml: number };
  /** When water was last logged (epoch ms), for the water reminder. */
  lastWaterAt: number | null;
  hydration: HydrationSettings;
  camera: CameraSettings;
  privacy: PrivacySettings;
  /** Running on battery right now (from the Battery Status API, when available). */
  onBattery: boolean;
  onboarding: OnboardingState;
  /** First-day tips already seen (or dismissed). */
  tipsDone: boolean;
  /** Bumped when the tray's "Start break" is used; breaks arrive in Phase 16. */
  breakRequestedAt: number | null;

  setWindowVisible(visible: boolean): void;
  setTrayIdle(idle: boolean): void;
  pauseFor(ms: number): void;
  pauseUntilTomorrow(): void;
  resume(): void;
  setTheme(theme: Theme): void;
  /** Log a drink; defaults to the usual cup size. */
  logWater(ml?: number): void;
  setHydration(patch: Partial<HydrationSettings>): void;
  setCamera(patch: Partial<CameraSettings>): void;
  setPrivacy(patch: Partial<PrivacySettings>): void;
  setOnBattery(onBattery: boolean): void;
  setOnboarding(patch: Partial<OnboardingState>): void;
  setTipsDone(done: boolean): void;
  /** Record that the user accepted the privacy promise (version + time). */
  recordConsent(): void;
  requestBreak(): void;
}

/** App-wide UI state. Engine state stays in the engines; this is what the shell needs. */
export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      windowVisible: true,
      trayIdle: false,
      pausedUntil: null,
      theme: "system",
      water: { date: today(), ml: 0 },
      lastWaterAt: null,
      hydration: DEFAULT_HYDRATION,
      camera: DEFAULT_CAMERA,
      privacy: DEFAULT_PRIVACY,
      onBattery: false,
      onboarding: { done: true, step: 0 },
      tipsDone: true,
      breakRequestedAt: null,

      setWindowVisible: (windowVisible) => set({ windowVisible }),
      setTrayIdle: (trayIdle) => set({ trayIdle }),
      pauseFor: (ms) => set({ pausedUntil: Date.now() + ms }),
      pauseUntilTomorrow: () => set({ pausedUntil: tomorrowMorning() }),
      resume: () => set({ pausedUntil: null }),
      setTheme: (theme) => {
        set({ theme });
        save(settingsRepo.set(THEME_KEY, theme), "theme");
      },
      logWater: (ml) => {
        const amount = ml ?? get().hydration.cupMl;
        const w = get().water;
        const now = Date.now();
        set({
          water: { date: today(), ml: (w.date === today() ? w.ml : 0) + amount },
          lastWaterAt: now,
        });
        save(waterRepo.add(amount, now), "water");
      },
      setHydration: (patch) => {
        const hydration = { ...get().hydration, ...patch };
        set({ hydration });
        save(settingsRepo.set(HYDRATION_KEY, hydration), "hydration settings");
      },
      setCamera: (patch) => {
        const camera = { ...get().camera, ...patch };
        set({ camera });
        save(settingsRepo.set(CAMERA_KEY, camera), "camera settings");
      },
      setPrivacy: (patch) => {
        const privacy = { ...get().privacy, ...patch };
        set({ privacy });
        save(settingsRepo.set(PRIVACY_KEY, privacy), "privacy settings");
      },
      setOnBattery: (onBattery) => set({ onBattery }),
      setOnboarding: (patch) => {
        const onboarding = { ...get().onboarding, ...patch };
        set({ onboarding });
        save(settingsRepo.set(ONBOARDING_KEY, onboarding), "onboarding progress");
      },
      setTipsDone: (tipsDone) => {
        set({ tipsDone });
        save(settingsRepo.set(TIPS_KEY, tipsDone), "tips progress");
      },
      recordConsent: () =>
        save(
          settingsRepo.set(CONSENT_KEY, {
            version: CONSENT_VERSION,
            acceptedAt: new Date().toISOString(),
          }),
          "consent",
        ),
      requestBreak: () => set({ breakRequestedAt: Date.now() }),
    }),
    {
      name: "realign.app",
      storage: createJSONStorage(() => localStorage),
      // Only the manual pause lives here: it's about this PC right now, so it isn't synced.
      // Theme and water are in SQLite (see hydrateAppStore).
      partialize: (s) => ({ pausedUntil: s.pausedUntil }),
    },
  ),
);

/** Load theme and water from the database (at startup, before the UI renders). */
export async function hydrateAppStore(hasCalibration: boolean): Promise<void> {
  const [theme, ml, lastWaterAt, hydration, camera, privacy, onboarding, tipsDone] =
    await Promise.all([
      settingsRepo.get<Theme>(THEME_KEY),
      waterRepo.totalForDay(today()),
      waterRepo.lastLoggedAt(today()),
      settingsRepo.get<Partial<HydrationSettings>>(HYDRATION_KEY),
      settingsRepo.get<Partial<CameraSettings>>(CAMERA_KEY),
      settingsRepo.get<Partial<PrivacySettings>>(PRIVACY_KEY),
      settingsRepo.get<OnboardingState>(ONBOARDING_KEY),
      settingsRepo.get<boolean>(TIPS_KEY),
    ]);
  useAppStore.setState({
    theme: theme ?? "system",
    water: { date: today(), ml },
    lastWaterAt,
    hydration: { ...DEFAULT_HYDRATION, ...hydration },
    camera: { ...DEFAULT_CAMERA, ...camera },
    privacy: { ...DEFAULT_PRIVACY, ...privacy },
    // No record yet = first run, unless this install was set up before onboarding existed
    // (it already has a calibration): those users shouldn't be sent through setup again.
    onboarding: onboarding ?? { done: hasCalibration, step: 0 },
    tipsDone: tipsDone ?? hasCalibration,
  });
}

/** Water logged today, as of now (the stored figure may be from yesterday). */
export function waterToday(s: Pick<AppState, "water">): number {
  return s.water.date === today() ? s.water.ml : 0;
}
