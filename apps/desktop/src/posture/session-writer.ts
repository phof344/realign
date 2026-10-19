import { useSyncExternalStore } from "react";
import { SessionTracker, type SessionEvent, type SessionStats } from "@realign/posture-core";
import { sessionsRepo } from "@/db/repos";
import { uuidv7 } from "@/db/uuid";
import { postureMonitor } from "./posture-monitor";

const HEARTBEAT_MS = 60_000;

export interface SessionState {
  /** Row id of the running session, once it exists in the database. */
  id: string | null;
  current: SessionStats | null;
}

let state: SessionState = { id: null, current: null };
const listeners = new Set<() => void>();
const tracker = new SessionTracker();
let pendingId: string | null = null;
let started = false;

function publish(next: Partial<SessionState>): void {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function log(what: string) {
  return (e: unknown) => console.error(`${what} failed`, e);
}

function handle(e: SessionEvent | null): void {
  if (!e) return;
  if (e.type === "started") {
    const id = uuidv7(e.at);
    pendingId = id;
    // Minutes only get linked once the row exists (posture_minutes.session_id is a foreign key).
    sessionsRepo.start(id, e.at).then(() => {
      if (pendingId === id) publish({ id });
    }, log("Starting session"));
    publish({ current: tracker.current });
  } else {
    const id = state.id ?? pendingId;
    pendingId = null;
    if (id) sessionsRepo.end(id, e.stats, e.at).catch(log("Ending session"));
    publish({ id: null, current: null });
  }
}

/** The running session's id, for linking posture minutes. */
export function currentSessionId(): string | null {
  return state.id;
}

/**
 * Starts and ends study sessions from the posture monitor and keeps the `sessions` row up to date.
 * A crash leaves the row open; the next launch closes it at its last heartbeat (`closeOrphans`).
 */
export function startSessionWriter(): void {
  if (started) return;
  started = true;

  postureMonitor.onFrame((m) => {
    const snap = m.snapshot;
    const events = tracker.push(Date.now(), {
      present: !m.presence.away && !m.pauseReason,
      state: snap?.state ?? null,
      score: snap?.score ?? null,
    });
    events.forEach(handle);
  });

  // Heartbeat: ends the session after a long gap even with no frames (camera paused, PC asleep),
  // and saves running totals so a crash loses at most a minute.
  setInterval(() => {
    handle(tracker.tick(Date.now()));
    const cur = tracker.current;
    if (state.id && cur) sessionsRepo.update(state.id, cur).catch(log("Saving session"));
    publish({ current: cur });
  }, HEARTBEAT_MS);

  // Refresh the UI more often than the database.
  setInterval(() => {
    if (tracker.current) publish({ current: tracker.current });
  }, 5_000);

  window.addEventListener("beforeunload", () => handle(tracker.close()));
}

export function useSession(): SessionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
