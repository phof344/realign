import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localDay } from "@/db/client";
import { settingsRepo, waterRepo } from "@/db/repos";

export type Theme = "system" | "light" | "dark";

const today = () => localDay();
const THEME_KEY = "theme";
const HYDRATION_KEY = "hydration";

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
  /** Manual pause from the tray: monitoring is off until this time (epoch ms). */
  pausedUntil: number | null;
  theme: Theme;
  /** Water logged today (rows in `water_log`). Check `date` against today before showing. */
  water: { date: string; ml: number };
  /** When water was last logged (epoch ms), for the water reminder. */
  lastWaterAt: number | null;
  hydration: HydrationSettings;
  /** Bumped when the tray's "Start break" is used; breaks arrive in Phase 16. */
  breakRequestedAt: number | null;

  setWindowVisible(visible: boolean): void;
  pauseFor(ms: number): void;
  pauseUntilTomorrow(): void;
  resume(): void;
  setTheme(theme: Theme): void;
  /** Log a drink; defaults to the usual cup size. */
  logWater(ml?: number): void;
  setHydration(patch: Partial<HydrationSettings>): void;
  requestBreak(): void;
}

/** App-wide UI state. Engine state stays in the engines; this is what the shell needs. */
export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      windowVisible: true,
      pausedUntil: null,
      theme: "system",
      water: { date: today(), ml: 0 },
      lastWaterAt: null,
      hydration: DEFAULT_HYDRATION,
      breakRequestedAt: null,

      setWindowVisible: (windowVisible) => set({ windowVisible }),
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
export async function hydrateAppStore(): Promise<void> {
  const [theme, ml, lastWaterAt, hydration] = await Promise.all([
    settingsRepo.get<Theme>(THEME_KEY),
    waterRepo.totalForDay(today()),
    waterRepo.lastLoggedAt(today()),
    settingsRepo.get<Partial<HydrationSettings>>(HYDRATION_KEY),
  ]);
  useAppStore.setState({
    theme: theme ?? "system",
    water: { date: today(), ml },
    lastWaterAt,
    hydration: { ...DEFAULT_HYDRATION, ...hydration },
  });
}

/** Water logged today, as of now (the stored figure may be from yesterday). */
export function waterToday(s: Pick<AppState, "water">): number {
  return s.water.date === today() ? s.water.ml : 0;
}
