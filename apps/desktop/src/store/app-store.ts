import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localDay } from "@/db/client";
import { settingsRepo, waterRepo } from "@/db/repos";

export type Theme = "system" | "light" | "dark";

const today = () => localDay();
const THEME_KEY = "theme";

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
  /** Water logged today (rows in `water_log`). Full hydration tracking is Phase 17. */
  water: { date: string; ml: number };
  /** Bumped when the tray's "Start break" is used; breaks arrive in Phase 16. */
  breakRequestedAt: number | null;

  setWindowVisible(visible: boolean): void;
  pauseFor(ms: number): void;
  pauseUntilTomorrow(): void;
  resume(): void;
  setTheme(theme: Theme): void;
  logWater(ml: number): void;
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
        const w = get().water;
        set({ water: { date: today(), ml: (w.date === today() ? w.ml : 0) + ml } });
        save(waterRepo.add(ml), "water");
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

/** Load theme and today's water from the database (at startup, before the UI renders). */
export async function hydrateAppStore(): Promise<void> {
  const [theme, ml] = await Promise.all([
    settingsRepo.get<Theme>(THEME_KEY),
    waterRepo.totalForDay(today()),
  ]);
  useAppStore.setState({ theme: theme ?? "system", water: { date: today(), ml } });
}
