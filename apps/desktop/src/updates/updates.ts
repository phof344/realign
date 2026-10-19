import { useSyncExternalStore } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { settingsRepo } from "@/db/repos";

/** alpha gets every build, beta gets beta + stable, stable only stable (Phase 26). */
export type Channel = "alpha" | "beta" | "stable";
export const CHANNELS: [Channel, string][] = [
  ["stable", "Stable"],
  ["beta", "Beta"],
  ["alpha", "Alpha (testers)"],
];

export interface UpdateInfo {
  version: string;
  currentVersion: string;
  notes: string | null;
  date: string | null;
}

export type UpdateStatus =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "up-to-date"; at: number }
  | { kind: "available"; info: UpdateInfo }
  | { kind: "installing"; info: UpdateInfo; downloaded: number; total: number | null }
  | { kind: "error"; message: string };

interface UpdatesState {
  channel: Channel;
  status: UpdateStatus;
  /** Version the user said "Later" to; its banner stays hidden. */
  snoozed: string | null;
}

const KEY = "updates";
const FIRST_CHECK_MS = 60_000;
const CHECK_EVERY_MS = 6 * 60 * 60_000;

let state: UpdatesState = { channel: "stable", status: { kind: "idle" }, snoozed: null };
const listeners = new Set<() => void>();

function set(patch: Partial<UpdatesState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function useUpdates(): UpdatesState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Pre-release builds default to their own channel (0.2.0-alpha.1 → alpha). */
function channelOf(version: string): Channel {
  return version.includes("-alpha") ? "alpha" : version.includes("-beta") ? "beta" : "stable";
}

export async function checkForUpdate(): Promise<void> {
  if (state.status.kind === "checking" || state.status.kind === "installing") return;
  set({ status: { kind: "checking" } });
  try {
    const info = await invoke<UpdateInfo | null>("check_update", { channel: state.channel });
    set({ status: info ? { kind: "available", info } : { kind: "up-to-date", at: Date.now() } });
  } catch (e) {
    console.warn("Update check failed", e);
    set({ status: { kind: "error", message: "Couldn't check for updates. Are you online?" } });
  }
}

/** Download, verify and install; the app restarts into the new version. */
export async function installUpdate(): Promise<void> {
  const s = state.status;
  if (s.kind !== "available") return;
  set({ status: { kind: "installing", info: s.info, downloaded: 0, total: null } });
  try {
    await invoke("install_update");
  } catch (e) {
    console.error("Installing the update failed", e);
    set({
      status: { kind: "error", message: "The update couldn't be installed. Try again later." },
    });
  }
}

export function setChannel(channel: Channel): void {
  set({ channel, status: { kind: "idle" } });
  settingsRepo
    .set(KEY, { channel })
    .catch((e: unknown) => console.error("Saving the update channel failed", e));
  void checkForUpdate();
}

export function snoozeUpdate(version: string): void {
  set({ snoozed: version });
}

let started = false;

/**
 * Check a minute after start and every 6 hours. Never installs on its own: an update restarts
 * the app, so the user picks the moment. Skipped in development builds.
 */
export async function startUpdates(): Promise<void> {
  if (started) return;
  started = true;
  const [saved, version] = await Promise.all([
    settingsRepo.get<{ channel?: Channel }>(KEY).catch(() => null),
    getVersion().catch(() => "0.0.0"),
  ]);
  set({ channel: saved?.channel ?? channelOf(version) });

  void listen<{ downloaded: number; total: number | null }>("update-progress", ({ payload }) => {
    if (state.status.kind === "installing") set({ status: { ...state.status, ...payload } });
  });

  if (import.meta.env.DEV) return;
  setTimeout(() => void checkForUpdate(), FIRST_CHECK_MS);
  setInterval(() => {
    if (state.status.kind !== "available") void checkForUpdate();
  }, CHECK_EVERY_MS);
}
