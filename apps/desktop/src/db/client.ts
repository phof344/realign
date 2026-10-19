import Database from "@tauri-apps/plugin-sql";
import { uuidv7 } from "./uuid";

/** Same URL as `DB_URL` in src-tauri/src/db.rs (that's where migrations are registered). */
const DB_URL = "sqlite:realign.db";
const DEVICE_KEY = "realign.deviceId";

let database: Database | null = null;
let device: string | null = null;

/** Open the database. The first open on a new app version runs pending migrations. */
export async function openDatabase(): Promise<Database> {
  database ??= await Database.load(DB_URL);
  await database.execute("PRAGMA foreign_keys = ON");
  return database;
}

export function db(): Database {
  if (!database) throw new Error("Database not open yet: call openDatabase() first.");
  return database;
}

/**
 * This PC's id, stamped on every row it writes so sync (Phase 30) knows where changes came from.
 * Kept outside the database so it survives a database reset.
 */
export function deviceId(): string {
  if (device) return device;
  try {
    device = localStorage.getItem(DEVICE_KEY);
    if (!device) {
      device = uuidv7();
      localStorage.setItem(DEVICE_KEY, device);
    }
  } catch {
    device ??= uuidv7();
  }
  return device;
}

export const nowIso = (ms = Date.now()) => new Date(ms).toISOString();

/** Local calendar day (YYYY-MM-DD) for a timestamp — "today" means the user's today. */
export function localDay(ms = Date.now()): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
