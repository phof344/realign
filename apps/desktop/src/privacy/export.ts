import { invoke } from "@tauri-apps/api/core";
import { getAuth } from "@/account/auth";
import { supabase } from "@/account/supabase";
import { db, deviceId } from "@/db/client";
import { TABLES } from "@/sync/tables";

// "Export my data" (Phase 31): complete local database plus, when signed in, the user's rows
// from every synced cloud table. Written to Documents\Re-Align by the Rust `save_export`.

type Row = Record<string, unknown>;

interface ExportFile {
  name: string;
  content: string;
}

export interface ExportResult {
  folder: string;
  cloudIncluded: boolean;
  /** Tables whose cloud copy couldn't be read; the local export is still complete. */
  warnings: string[];
}

const PAGE = 1000;
const BIG_TABLES: Record<string, string> = {
  sessions: "sessions",
  posture_minutes: "posture-minutes",
  reminders_log: "reminders",
  water_log: "water",
};

function stamp(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(rows: Row[], columns: string[]): string {
  const lines = [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))];
  return lines.join("\r\n");
}

async function localRows(): Promise<Record<string, Row[]>> {
  const tables = await db().select<{ name: string }[]>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const out: Record<string, Row[]> = {};
  for (const { name } of tables) {
    // Names come from sqlite_master, not from user input.
    out[name] = await db().select<Row[]>(`SELECT * FROM "${name.replace(/"/g, '""')}"`);
  }
  return out;
}

async function tableColumns(table: string): Promise<string[]> {
  try {
    const rows = await db().select<{ name: string }[]>(`PRAGMA table_info("${table}")`);
    return rows.map((r) => r.name);
  } catch {
    return [];
  }
}

async function cloudRows(warnings: string[]): Promise<Record<string, Row[]> | null> {
  const client = supabase();
  const auth = getAuth();
  if (!client || auth.status !== "signed-in") return null;

  const out: Record<string, Row[]> = {};
  for (const spec of TABLES) {
    const rows: Row[] = [];
    let failed = false;
    for (let page = 0; page < 1000; page++) {
      const { data, error } = await client
        .from(spec.name)
        .select("*")
        .order(spec.key, { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) {
        warnings.push(`${spec.name}: ${error.message}`);
        failed = true;
        break;
      }
      const batch = (data ?? []) as Row[];
      rows.push(...batch);
      if (batch.length < PAGE) break;
    }
    if (!failed) out[spec.name] = rows;
  }
  return out;
}

/** Build every file and save them in one new folder under Documents\Re-Align. */
export async function exportAllData(): Promise<ExportResult> {
  const warnings: string[] = [];
  const [local, cloud] = await Promise.all([localRows(), cloudRows(warnings)]);
  const auth = getAuth();
  const exportedAt = new Date().toISOString();
  const id = stamp(new Date(exportedAt));

  const payload = {
    app: "Re:Align",
    format: 1,
    exportedAt,
    deviceId: deviceId(),
    account: auth.user ? { id: auth.user.id, email: auth.user.email } : null,
    cloudIncluded: cloud !== null,
    local,
    cloud,
    cloudWarnings: warnings,
  };

  const files: ExportFile[] = [
    { name: `realign-export-${id}.json`, content: JSON.stringify(payload, null, 2) },
  ];
  for (const [table, label] of Object.entries(BIG_TABLES)) {
    const rows = local[table] ?? [];
    const columns = await tableColumns(table);
    const header = columns.length ? columns : Object.keys(rows[0] ?? {});
    files.push({ name: `${label}-${id}.csv`, content: csv(rows, header) });
  }

  const folder = await invoke<string>("save_export", { files });
  return { folder, cloudIncluded: cloud !== null, warnings };
}
