// What syncs and how each table maps between local SQLite and Supabase (Phases 30–31).
//
// Not synced: posture_days (a per-PC rollup of minutes older than a year; the cloud keeps the
// minutes), and the local-only tables (sync_*, entitlement, survey_answers).

export interface TableSpec {
  /** Same name locally and in Supabase. */
  name: string;
  /** Local primary key column ("id", or "key" for settings). */
  key: string;
  /** Synced columns, local names (identical remotely). */
  columns: string[];
  /** ISO timestamps: normalised on pull so local string comparisons keep working. */
  timestamps: string[];
  /** TEXT holding JSON locally, jsonb remotely. */
  json: string[];
  /** INTEGER 0/1 locally, boolean remotely. */
  bools: string[];
  /** Remote upsert conflict target. */
  onConflict: string;
  /** Keep the first copy when two PCs created the same thing (e.g. the same badge). */
  keepFirst?: boolean;
  /** Columns that belong to this PC: sent, but never overwritten by a pull. */
  perPc?: string[];
  /** SQL expression used instead of the plain parameter on pull; `?` is the value. */
  pullExpr?: Record<string, string>;
}

const SYNC = ["updated_at", "deleted_at", "device_id"];

/** Push and pull in this order (sessions before the minutes that point at them). */
export const TABLES: TableSpec[] = [
  {
    name: "devices",
    key: "id",
    columns: ["id", "name", "platform", "last_seen", ...SYNC],
    timestamps: ["last_seen", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    onConflict: "id",
  },
  {
    // One row per user: id = user id (Phase 31). The cloud table also has user_id; RLS
    // supplies it, so it isn't part of the local row.
    name: "profile",
    key: "id",
    columns: ["id", "display_name", "goals", "created_at", ...SYNC],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    json: ["goals"],
    bools: [],
    onConflict: "id",
  },
  {
    name: "settings",
    key: "key",
    columns: ["key", "value", ...SYNC],
    timestamps: ["updated_at", "deleted_at"],
    json: ["value"],
    bools: [],
    onConflict: "user_id,key",
  },
  {
    name: "calibrations",
    key: "id",
    columns: [
      "id",
      "name",
      "source",
      "camera_id",
      "baseline",
      "slouch",
      "is_active",
      "created_at",
      ...SYNC,
    ],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    json: ["baseline", "slouch"],
    bools: ["is_active"],
    onConflict: "id",
    // Each PC chooses its own active calibration (desk vs laptop).
    perPc: ["is_active"],
  },
  {
    name: "sessions",
    key: "id",
    columns: [
      "id",
      "started_at",
      "ended_at",
      "active_minutes",
      "away_minutes",
      "avg_score",
      "good_s",
      "drifting_s",
      "poor_s",
      "last_seen_at",
      ...SYNC,
    ],
    timestamps: ["started_at", "ended_at", "last_seen_at", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    onConflict: "id",
  },
  {
    name: "posture_minutes",
    key: "id",
    columns: [
      "id",
      "session_id",
      "minute_ts",
      "avg_score",
      "state",
      "good_s",
      "drifting_s",
      "poor_s",
      "away_s",
      "dominant_issue",
      ...SYNC,
    ],
    timestamps: ["minute_ts", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    onConflict: "id",
    // The local foreign key needs the session; keep the minute even if it hasn't arrived.
    pullExpr: { session_id: "(SELECT id FROM sessions WHERE id = ?)" },
  },
  {
    name: "reminders_log",
    key: "id",
    columns: ["id", "type", "fired_at", "action", ...SYNC],
    timestamps: ["fired_at", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    onConflict: "id",
  },
  {
    name: "water_log",
    key: "id",
    columns: ["id", "ts", "amount_ml", ...SYNC],
    timestamps: ["ts", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    onConflict: "id",
  },
  {
    name: "achievements",
    key: "id",
    columns: ["id", "code", "unlocked_at", ...SYNC],
    timestamps: ["unlocked_at", "updated_at", "deleted_at"],
    json: [],
    bools: [],
    // Two PCs can unlock the same badge with different ids: one per code.
    onConflict: "user_id,code",
    keepFirst: true,
  },
];

type Row = Record<string, unknown>;

/** Local row → what Supabase expects. */
export function toRemote(spec: TableSpec, row: Row): Row {
  const out: Row = {};
  for (const c of spec.columns) {
    const v = row[c];
    if (spec.json.includes(c)) out[c] = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
    else if (spec.bools.includes(c)) out[c] = Boolean(v);
    else out[c] = v ?? null;
  }
  return out;
}

/** Supabase row → local values, in `spec.columns` order. */
export function toLocal(spec: TableSpec, row: Row): unknown[] {
  return spec.columns.map((c) => {
    const v = row[c];
    if (v === null || v === undefined) return null;
    if (spec.timestamps.includes(c)) return new Date(String(v)).toISOString();
    if (spec.json.includes(c)) return JSON.stringify(v);
    if (spec.bools.includes(c)) return v ? 1 : 0;
    return v;
  });
}

/**
 * Local upsert for a pulled row. Last write wins: an existing row only changes when the
 * pulled copy is newer, so applying the same row twice does nothing.
 */
export function applySql(spec: TableSpec): string {
  const cols = spec.columns;
  const values = cols.map((c, i) => {
    // New on this PC: not active here. (Still references the parameter, so every bound value
    // has a placeholder.)
    if (spec.perPc?.includes(c)) return `(0 * COALESCE($${i + 1}, 0))`;
    const expr = spec.pullExpr?.[c];
    return expr ? expr.replace("?", `$${i + 1}`) : `$${i + 1}`;
  });
  const insert = `INSERT INTO ${spec.name} (${cols.join(", ")}) VALUES (${values.join(", ")})`;
  if (spec.keepFirst) return insert.replace("INSERT INTO", "INSERT OR IGNORE INTO");
  const updates = cols
    .filter((c) => c !== spec.key && !spec.perPc?.includes(c))
    .map((c) => `${c} = excluded.${c}`)
    .join(", ");
  return `${insert} ON CONFLICT(${spec.key}) DO UPDATE SET ${updates}
    WHERE excluded.updated_at > ${spec.name}.updated_at`;
}
