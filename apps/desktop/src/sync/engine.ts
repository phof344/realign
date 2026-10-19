import { useSyncExternalStore } from "react";
import { getAuth, subscribeAuth } from "@/account/auth";
import { supabase } from "@/account/supabase";
import { db, deviceId } from "@/db/client";
import { applySql, TABLES, toLocal, toRemote, type TableSpec } from "./tables";

// Sync engine (Phase 30): local-first. Every change goes to SQLite first; the outbox
// (migration 0004) queues it; a sync pushes queued rows, then pulls what other PCs changed.
// Conflicts: last write wins per row (server trigger + local upsert guard). Logs and minutes
// are append-only, so they never conflict.

const EVERY_MS = 5 * 60_000;
const FIRST_DELAY_MS = 3000;
const PUSH_BATCH = 500;
const PULL_PAGE = 1000;
/** Per sync, so a big first upload / download can't block for long; the rest follows soon. */
const MAX_PUSH_BATCHES = 20;
const MAX_PULL_PAGES = 20;
/** Re-read a little before the cursor: rows committed late with an earlier server time. */
const PULL_OVERLAP_MS = 10_000;
const BACKOFF_MS = [30_000, 60_000, 2 * 60_000, 5 * 60_000, 15 * 60_000];

export type SyncPhase =
  | "signed-out"
  | "idle"
  | "syncing"
  | "offline"
  | "error"
  /** Local data belongs to a different account than the one signed in. */
  | "other-account";

export interface SyncState {
  phase: SyncPhase;
  lastSyncedAt: number | null;
  pending: number;
  message: string | null;
}

let state: SyncState = { phase: "signed-out", lastSyncedAt: null, pending: 0, message: null };
const listeners = new Set<() => void>();
const pullListeners = new Set<(tables: string[]) => void>();

function set(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function useSync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Called after a pull changed local rows (so stores can reload). */
export function onPulled(l: (tables: string[]) => void): () => void {
  pullListeners.add(l);
  return () => pullListeners.delete(l);
}

// ---- local sync state (sync_local) ----

async function getLocal(key: string): Promise<string | null> {
  const rows = await db().select<{ value: string | null }[]>(
    "SELECT value FROM sync_local WHERE key = $1",
    [key],
  );
  return rows[0]?.value ?? null;
}

async function setLocal(key: string, value: string | null): Promise<void> {
  await db().execute(
    "INSERT INTO sync_local (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = $2",
    [key, value],
  );
}

/** The outbox triggers compare against this. Must run before the app writes anything. */
export async function initSyncLocal(): Promise<void> {
  await setLocal("device_id", deviceId());
  const last = await getLocal("last_synced_at");
  state = { ...state, lastSyncedAt: last ? Number(last) : null };
}

async function countPending(): Promise<number> {
  const rows = await db().select<{ n: number }[]>("SELECT COUNT(*) AS n FROM sync_outbox");
  return rows[0]?.n ?? 0;
}

// ---- account guard and first sign-in ----

/**
 * The first account to sign in on this PC owns its local data: everything already here is
 * queued for upload once. A different account later is held back (Phase 31 adds "wipe").
 */
async function claimForAccount(userId: string): Promise<boolean> {
  const owner = await getLocal("account_user_id");
  if (owner === userId) return true;
  if (owner) return false;
  for (const t of TABLES) {
    const filter =
      t.name === "settings" ? "WHERE key NOT IN (SELECT key FROM sync_local_settings)" : "";
    await db().execute(
      `INSERT OR IGNORE INTO sync_outbox (table_name, row_id, queued_at)
       SELECT '${t.name}', ${t.key}, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox)
       FROM ${t.name} ${filter}`,
    );
  }
  await db().execute("DELETE FROM sync_local WHERE key LIKE 'cursor:%'");
  await setLocal("account_user_id", userId);
  return true;
}

// ---- push ----

class NetworkError extends Error {}

function isNetwork(message: string): boolean {
  return /fetch|network|load failed|timed? ?out|offline/i.test(message);
}

async function pushTable(spec: TableSpec): Promise<boolean> {
  const client = supabase()!;
  for (let batch = 0; batch < MAX_PUSH_BATCHES; batch++) {
    const rows = await db().select<Record<string, unknown>[]>(
      `SELECT o.row_id AS _row_id, o.queued_at AS _queued_at, t.*
       FROM sync_outbox o LEFT JOIN ${spec.name} t ON t.${spec.key} = o.row_id
       WHERE o.table_name = $1 ORDER BY o.queued_at LIMIT ${PUSH_BATCH}`,
      [spec.name],
    );
    if (!rows.length) return true;

    // Rows deleted locally since they were queued (e.g. rolled up) have nothing to send.
    const present = rows.filter((r) => r[spec.key] !== null && r[spec.key] !== undefined);
    const payload = present.map((r) => toRemote(spec, r));
    const sent: Record<string, unknown>[] = [...rows.filter((r) => !present.includes(r))];

    if (payload.length) {
      const { error } = await client
        .from(spec.name)
        .upsert(payload, { onConflict: spec.onConflict, ignoreDuplicates: spec.keepFirst });
      if (error && isNetwork(error.message)) throw new NetworkError(error.message);
      if (error) {
        // One bad row mustn't block everything: retry one by one and drop rows the server
        // refuses (logged; they stay in the local database).
        for (const [i, r] of payload.entries()) {
          const one = await client
            .from(spec.name)
            .upsert([r], { onConflict: spec.onConflict, ignoreDuplicates: spec.keepFirst });
          if (one.error && isNetwork(one.error.message)) throw new NetworkError(one.error.message);
          if (one.error) {
            console.error(`Sync dropped a ${spec.name} row the server refused`, one.error.message);
          }
          sent.push(present[i]!);
        }
      } else {
        sent.push(...present);
      }
    }

    // Clear only entries that weren't changed again while being sent.
    const pairs = sent.map((_, i) => `($${i * 2 + 2}, $${i * 2 + 3})`).join(", ");
    await db().execute(
      `DELETE FROM sync_outbox WHERE table_name = $1 AND (row_id, queued_at) IN (VALUES ${pairs})`,
      [spec.name, ...sent.flatMap((r) => [r._row_id, r._queued_at])],
    );
    if (rows.length < PUSH_BATCH) return true;
  }
  return false; // more to send next time
}

// ---- pull ----

async function pullTable(spec: TableSpec): Promise<{ applied: number; done: boolean }> {
  const client = supabase()!;
  const cursor = await getLocal(`cursor:${spec.name}`);
  const since = new Date(cursor ? Date.parse(cursor) - PULL_OVERLAP_MS : 0).toISOString();
  const sql = applySql(spec);
  let applied = 0;
  let newest = cursor;

  for (let page = 0; page < MAX_PULL_PAGES; page++) {
    const { data, error } = await client
      .from(spec.name)
      .select([...spec.columns, "server_updated_at"].join(","))
      .gte("server_updated_at", since)
      .order("server_updated_at", { ascending: true })
      .order(spec.key, { ascending: true })
      .range(page * PULL_PAGE, page * PULL_PAGE + PULL_PAGE - 1);
    if (error) {
      if (isNetwork(error.message)) throw new NetworkError(error.message);
      throw new Error(`Pulling ${spec.name} failed: ${error.message}`);
    }
    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    for (const r of rows) {
      if (spec.name === "settings") {
        const local = await db().select<{ n: number }[]>(
          "SELECT COUNT(*) AS n FROM sync_local_settings WHERE key = $1",
          [r.key],
        );
        if (local[0]?.n) continue; // per-PC setting from an older client: ignore
      }
      const res = await db().execute(sql, toLocal(spec, r));
      applied += res.rowsAffected;
      const at = String(r.server_updated_at);
      if (!newest || Date.parse(at) > Date.parse(newest)) newest = at;
    }
    if (newest && newest !== cursor) await setLocal(`cursor:${spec.name}`, newest);
    if (rows.length < PULL_PAGE) return { applied, done: true };
  }
  return { applied, done: false };
}

// ---- one sync ----

let running: Promise<void> | null = null;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function schedule(ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

/** Push, then pull. Safe to call any time; overlapping calls share one run. */
export function syncNow(opts: { pushOnly?: boolean } = {}): Promise<void> {
  running ??= (async () => {
    const auth = getAuth();
    if (auth.status !== "signed-in" || !auth.user || !supabase()) {
      set({ phase: "signed-out", message: null });
      return;
    }
    if (!navigator.onLine) {
      set({ phase: "offline", pending: await countPending(), message: null });
      schedule(BACKOFF_MS[0]!);
      return;
    }
    if (!(await claimForAccount(auth.user.id))) {
      set({
        phase: "other-account",
        message:
          "This PC's data belongs to another Re:Align account. Sign in with that account to sync.",
      });
      return;
    }

    set({ phase: "syncing", message: null });
    try {
      let more = false;
      for (const t of TABLES) more = !(await pushTable(t)) || more;
      const changed: string[] = [];
      if (!opts.pushOnly) {
        for (const t of TABLES) {
          const { applied, done } = await pullTable(t);
          if (applied) changed.push(t.name);
          more = more || !done;
        }
      }
      failures = 0;
      const now = Date.now();
      await setLocal("last_synced_at", String(now));
      set({ phase: "idle", lastSyncedAt: now, pending: await countPending(), message: null });
      if (changed.length) for (const l of pullListeners) l(changed);
      schedule(more ? 1000 : EVERY_MS);
    } catch (e) {
      const network = e instanceof NetworkError;
      const delay = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)]!;
      failures++;
      console.warn("Sync failed", e);
      set({
        phase: network ? "offline" : "error",
        pending: await countPending().catch(() => state.pending),
        message: network
          ? "Offline. Changes are saved on this PC and will sync when you're back online."
          : e instanceof Error
            ? e.message
            : String(e),
      });
      schedule(delay);
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** On quit: try to send what's queued, but never hold the app open for long. */
export async function flushBeforeQuit(timeoutMs = 3500): Promise<void> {
  if (getAuth().status !== "signed-in") return;
  await Promise.race([
    syncNow({ pushOnly: true }).catch(() => {}),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ]);
}

let started = false;

/** Sync on sign-in, every 5 minutes, when the connection comes back, and on quit. */
export function startSync(): void {
  if (started) return;
  started = true;
  let lastUser: string | null = null;
  const onAuth = () => {
    const a = getAuth();
    const user = a.status === "signed-in" ? (a.user?.id ?? null) : null;
    if (user === lastUser) return;
    lastUser = user;
    if (user) schedule(FIRST_DELAY_MS);
    else {
      if (timer) clearTimeout(timer);
      set({ phase: "signed-out", message: null });
    }
  };
  subscribeAuth(onAuth);
  onAuth();
  window.addEventListener("online", () => schedule(1000));
  window.addEventListener("offline", () => set({ phase: "offline" }));
}
