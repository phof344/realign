import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Theme = "system" | "light" | "dark";

function today(): string {
  return new Date().toISOString().slice(0, 10);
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
  /** Water logged today. Placeholder until hydration tracking (Phase 17). */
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
      setTheme: (theme) => set({ theme }),
      logWater: (ml) => {
        const w = get().water;
        set({ water: { date: today(), ml: (w.date === today() ? w.ml : 0) + ml } });
      },
      requestBreak: () => set({ breakRequestedAt: Date.now() }),
    }),
    {
      name: "realign.app",
      storage: createJSONStorage(() => localStorage),
      // Window visibility and break requests are per-run, not remembered.
      partialize: (s) => ({ pausedUntil: s.pausedUntil, theme: s.theme, water: s.water }),
    },
  ),
);
