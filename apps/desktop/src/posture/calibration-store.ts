import { useSyncExternalStore } from "react";
import type { Calibration } from "@realign/shared-types";

export interface CalibrationState {
  calibrations: Calibration[];
  activeId: string | null;
}

const KEY = "realign.calibrations";
const EMPTY: CalibrationState = { calibrations: [], activeId: null };

function load(): CalibrationState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as CalibrationState;
    return Array.isArray(parsed.calibrations) ? parsed : EMPTY;
  } catch {
    return EMPTY;
  }
}

/**
 * Saved calibrations ("Desk", "Laptop on bed", …) with one active.
 * localStorage for now; moves to the SQLite `calibrations` table in Phase 13.
 */
class CalibrationStore {
  private state: CalibrationState = load();
  private readonly listeners = new Set<() => void>();

  getState = (): CalibrationState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get active(): Calibration | null {
    return this.state.calibrations.find((c) => c.id === this.state.activeId) ?? null;
  }

  /** Save a new calibration and make it the active one. */
  add(c: Calibration): void {
    this.set({ calibrations: [...this.state.calibrations, c], activeId: c.id });
  }

  /** Replace an existing calibration's measurements (recalibrating "Desk" keeps its name). */
  replace(id: string, next: Omit<Calibration, "id" | "name">): void {
    this.set({
      ...this.state,
      calibrations: this.state.calibrations.map((c) => (c.id === id ? { ...c, ...next } : c)),
      activeId: id,
    });
  }

  setActive(id: string): void {
    if (this.state.calibrations.some((c) => c.id === id)) this.set({ ...this.state, activeId: id });
  }

  rename(id: string, name: string): void {
    this.set({
      ...this.state,
      calibrations: this.state.calibrations.map((c) => (c.id === id ? { ...c, name } : c)),
    });
  }

  remove(id: string): void {
    const calibrations = this.state.calibrations.filter((c) => c.id !== id);
    const activeId =
      this.state.activeId === id ? (calibrations.at(-1)?.id ?? null) : this.state.activeId;
    this.set({ calibrations, activeId });
  }

  private set(next: CalibrationState): void {
    this.state = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Calibration still works for this session.
    }
    for (const l of this.listeners) l();
  }
}

export const calibrationStore = new CalibrationStore();

export function useCalibrations() {
  const state = useSyncExternalStore(calibrationStore.subscribe, calibrationStore.getState);
  const active = state.calibrations.find((c) => c.id === state.activeId) ?? null;
  return { ...state, active, store: calibrationStore };
}
