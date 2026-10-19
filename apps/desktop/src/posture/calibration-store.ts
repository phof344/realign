import { useSyncExternalStore } from "react";
import type { Calibration } from "@realign/shared-types";
import { calibrationsRepo } from "@/db/repos";

export interface CalibrationState {
  calibrations: Calibration[];
  activeId: string | null;
}

/** Write-through: the UI updates instantly; a failed write is logged, not fatal. */
function persist(p: Promise<unknown>): void {
  p.catch((e: unknown) => console.error("Saving calibration failed", e));
}

/**
 * Saved calibrations ("Desk", "Laptop on bed", …) with one active.
 * In memory for instant reads; every change is written through to the SQLite `calibrations` table.
 */
class CalibrationStore {
  private state: CalibrationState = { calibrations: [], activeId: null };
  private readonly listeners = new Set<() => void>();

  getState = (): CalibrationState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get active(): Calibration | null {
    return this.state.calibrations.find((c) => c.id === this.state.activeId) ?? null;
  }

  /** Load what's in the database (at startup, before the UI renders). */
  async hydrate(): Promise<void> {
    this.set(await calibrationsRepo.list());
  }

  /** Save a new calibration and make it the active one. */
  add(c: Calibration): void {
    this.set({ calibrations: [...this.state.calibrations, c], activeId: c.id });
    persist(calibrationsRepo.upsert(c).then(() => calibrationsRepo.setActive(c.id)));
  }

  /** Replace an existing calibration's measurements (recalibrating "Desk" keeps its name). */
  replace(id: string, next: Omit<Calibration, "id" | "name">): void {
    const calibrations = this.state.calibrations.map((c) => (c.id === id ? { ...c, ...next } : c));
    this.set({ calibrations, activeId: id });
    const updated = calibrations.find((c) => c.id === id);
    if (updated)
      persist(calibrationsRepo.upsert(updated).then(() => calibrationsRepo.setActive(id)));
  }

  setActive(id: string): void {
    if (!this.state.calibrations.some((c) => c.id === id)) return;
    this.set({ ...this.state, activeId: id });
    persist(calibrationsRepo.setActive(id));
  }

  rename(id: string, name: string): void {
    const calibrations = this.state.calibrations.map((c) => (c.id === id ? { ...c, name } : c));
    this.set({ ...this.state, calibrations });
    const updated = calibrations.find((c) => c.id === id);
    if (updated) persist(calibrationsRepo.upsert(updated));
  }

  remove(id: string): void {
    const calibrations = this.state.calibrations.filter((c) => c.id !== id);
    const activeId =
      this.state.activeId === id ? (calibrations.at(-1)?.id ?? null) : this.state.activeId;
    this.set({ calibrations, activeId });
    persist(calibrationsRepo.remove(id).then(() => calibrationsRepo.setActive(activeId)));
  }

  private set(next: CalibrationState): void {
    this.state = next;
    for (const l of this.listeners) l();
  }
}

export const calibrationStore = new CalibrationStore();

export function useCalibrations() {
  const state = useSyncExternalStore(calibrationStore.subscribe, calibrationStore.getState);
  const active = state.calibrations.find((c) => c.id === state.activeId) ?? null;
  return { ...state, active, store: calibrationStore };
}
