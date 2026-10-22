// Typed access to each table. Plain SQL over tauri-plugin-sql; params are $1, $2, … .
import type { DayFacts, InsightFacts } from "@realign/posture-core";
import type { Baseline, Calibration } from "@realign/shared-types";
import { db, deviceId, localDay, nowIso } from "./client";
import { uuidv7 } from "./uuid";

// ---------------------------------------------------------------------------------------------
// devices
// ---------------------------------------------------------------------------------------------

export const devicesRepo = {
  /** Register / refresh this PC (name = the Windows computer name). */
  async touch(name: string): Promise<void> {
    const id = deviceId();
    const now = nowIso();
    await db().execute(
      `INSERT INTO devices (id, name, platform, last_seen, updated_at, device_id)
       VALUES ($1, $2, 'windows', $3, $3, $1)
       ON CONFLICT(id) DO UPDATE SET name = $2, last_seen = $3, updated_at = $3`,
      [id, name, now],
    );
  },

  /** Every PC on this account (synced), most recently seen first. */
  async list(): Promise<{ id: string; name: string; lastSeen: number; thisPc: boolean }[]> {
    const rows = await db().select<{ id: string; name: string; last_seen: string }[]>(
      "SELECT id, name, last_seen FROM devices WHERE deleted_at IS NULL ORDER BY last_seen DESC",
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      lastSeen: Date.parse(r.last_seen),
      thisPc: r.id === deviceId(),
    }));
  },
};

// ---------------------------------------------------------------------------------------------
// profile (one row per signed-in user, id = user id; Phase 31)
// ---------------------------------------------------------------------------------------------

export interface Profile {
  id: string;
  displayName: string | null;
  goals: Record<string, unknown>;
}

export const profileRepo = {
  async get(userId: string): Promise<Profile | null> {
    const rows = await db().select<{ id: string; display_name: string | null; goals: string }[]>(
      "SELECT id, display_name, goals FROM profile WHERE id = $1 AND deleted_at IS NULL",
      [userId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      displayName: r.display_name,
      goals: JSON.parse(r.goals) as Record<string, unknown>,
    };
  },

  /** Create the row the first time this account is seen on this PC; harmless afterwards. */
  async ensure(userId: string): Promise<void> {
    const now = nowIso();
    await db().execute(
      `INSERT OR IGNORE INTO profile (id, display_name, goals, created_at, updated_at, device_id)
       VALUES ($1, NULL, '{}', $2, $2, $3)`,
      [userId, now, deviceId()],
    );
  },

  async setDisplayName(userId: string, displayName: string): Promise<void> {
    const now = nowIso();
    await db().execute(
      `INSERT INTO profile (id, display_name, goals, created_at, updated_at, device_id)
       VALUES ($1, $2, '{}', $3, $3, $4)
       ON CONFLICT(id) DO UPDATE SET
         display_name = $2, updated_at = $3, device_id = $4, deleted_at = NULL`,
      [userId, displayName.trim() || null, now, deviceId()],
    );
  },
};

// ---------------------------------------------------------------------------------------------
// settings (key → JSON value)
// ---------------------------------------------------------------------------------------------

export const settingsRepo = {
  async get<T>(key: string): Promise<T | null> {
    const rows = await db().select<{ value: string }[]>(
      "SELECT value FROM settings WHERE key = $1 AND deleted_at IS NULL",
      [key],
    );
    return rows[0] ? (JSON.parse(rows[0].value) as T) : null;
  },

  async set(key: string, value: unknown): Promise<void> {
    await db().execute(
      `INSERT INTO settings (key, value, updated_at, device_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT(key) DO UPDATE SET value = $2, updated_at = $3, device_id = $4, deleted_at = NULL`,
      [key, JSON.stringify(value), nowIso(), deviceId()],
    );
  },
};

// ---------------------------------------------------------------------------------------------
// calibrations
// ---------------------------------------------------------------------------------------------

interface CalibrationRow {
  id: string;
  name: string;
  source: Calibration["source"];
  camera_id: string | null;
  baseline: string;
  slouch: string | null;
  is_active: number;
  created_at: string;
}

const toCalibration = (r: CalibrationRow): Calibration => ({
  id: r.id,
  name: r.name,
  source: r.source,
  cameraId: r.camera_id,
  baseline: JSON.parse(r.baseline) as Baseline,
  slouch: r.slouch ? (JSON.parse(r.slouch) as Baseline) : null,
  createdAt: r.created_at,
});

export const calibrationsRepo = {
  async list(): Promise<{ calibrations: Calibration[]; activeId: string | null }> {
    const rows = await db().select<CalibrationRow[]>(
      "SELECT * FROM calibrations WHERE deleted_at IS NULL ORDER BY created_at",
    );
    return {
      calibrations: rows.map(toCalibration),
      activeId: rows.find((r) => r.is_active)?.id ?? null,
    };
  },

  async upsert(c: Calibration): Promise<void> {
    await db().execute(
      `INSERT INTO calibrations
         (id, name, source, camera_id, baseline, slouch, created_at, updated_at, device_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT(id) DO UPDATE SET
         name = $2, source = $3, camera_id = $4, baseline = $5, slouch = $6,
         created_at = $7, updated_at = $8, device_id = $9, deleted_at = NULL`,
      [
        c.id,
        c.name,
        c.source,
        c.cameraId,
        JSON.stringify(c.baseline),
        c.slouch ? JSON.stringify(c.slouch) : null,
        c.createdAt,
        nowIso(),
        deviceId(),
      ],
    );
  },

  async setActive(id: string | null): Promise<void> {
    const now = nowIso();
    await db().execute(
      `UPDATE calibrations SET is_active = (id = $1), updated_at = $2, device_id = $3
       WHERE deleted_at IS NULL AND is_active != (id = $1)`,
      [id, now, deviceId()],
    );
  },

  /** Soft delete, so the deletion can sync to other PCs. */
  async remove(id: string): Promise<void> {
    const now = nowIso();
    await db().execute(
      "UPDATE calibrations SET deleted_at = $2, is_active = 0, updated_at = $2, device_id = $3 WHERE id = $1",
      [id, now, deviceId()],
    );
  },
};

// ---------------------------------------------------------------------------------------------
// sessions
// ---------------------------------------------------------------------------------------------

/** Stats written to a session row (see posture-core SessionStats). */
export interface SessionRowStats {
  activeMs: number;
  awayMs: number;
  goodMs: number;
  driftingMs: number;
  poorMs: number;
  avgScore: number | null;
}

const minutes = (ms: number) => Math.round(ms / 60_000);
const seconds = (ms: number) => Math.round(ms / 1000);

export const sessionsRepo = {
  async start(id: string, startedAt: number): Promise<void> {
    const ts = nowIso(startedAt);
    await db().execute(
      `INSERT INTO sessions (id, started_at, last_seen_at, updated_at, device_id)
       VALUES ($1, $2, $2, $3, $4)`,
      [id, ts, nowIso(), deviceId()],
    );
  },

  /** Heartbeat: running totals + "still alive at" (used to close it after a crash). */
  async update(id: string, s: SessionRowStats, seenAt = Date.now()): Promise<void> {
    await db().execute(
      `UPDATE sessions SET active_minutes = $2, away_minutes = $3, avg_score = $4,
         good_s = $5, drifting_s = $6, poor_s = $7, last_seen_at = $8, updated_at = $9
       WHERE id = $1`,
      [
        id,
        minutes(s.activeMs),
        minutes(s.awayMs),
        s.avgScore,
        seconds(s.goodMs),
        seconds(s.driftingMs),
        seconds(s.poorMs),
        nowIso(seenAt),
        nowIso(),
      ],
    );
  },

  async end(id: string, s: SessionRowStats, endedAt: number): Promise<void> {
    await this.update(id, s, endedAt);
    await db().execute("UPDATE sessions SET ended_at = $2 WHERE id = $1", [id, nowIso(endedAt)]);
  },

  /**
   * Sessions left open by a crash, a forced shutdown or a dead battery: close them at their
   * last heartbeat. Returns how many were closed.
   */
  async closeOrphans(): Promise<number> {
    const open = await db().select<{ n: number }[]>(
      "SELECT COUNT(*) AS n FROM sessions WHERE ended_at IS NULL AND deleted_at IS NULL",
    );
    const n = open[0]?.n ?? 0;
    if (n) {
      await db().execute(
        `UPDATE sessions SET ended_at = COALESCE(last_seen_at, started_at), updated_at = $1
         WHERE ended_at IS NULL AND deleted_at IS NULL`,
        [nowIso()],
      );
    }
    return n;
  },
};

// ---------------------------------------------------------------------------------------------
// reminders_log (append-only)
// ---------------------------------------------------------------------------------------------

export type ReminderType = "break" | "eye" | "stretch" | "water" | "nudge";
export type ReminderAction = "done" | "snoozed" | "dismissed" | "fixed" | "ignored";

export const remindersRepo = {
  async log(type: ReminderType, firedAt: number, action: ReminderAction | null): Promise<void> {
    await db().execute(
      `INSERT INTO reminders_log (id, type, fired_at, action, updated_at, device_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [uuidv7(firedAt), type, nowIso(firedAt), action, nowIso(), deviceId()],
    );
  },
};

// ---------------------------------------------------------------------------------------------
// water_log
// ---------------------------------------------------------------------------------------------

export const waterRepo = {
  async add(amountMl: number, at = Date.now()): Promise<void> {
    const ts = nowIso(at);
    await db().execute(
      "INSERT INTO water_log (id, ts, amount_ml, updated_at, device_id) VALUES ($1, $2, $3, $2, $4)",
      [uuidv7(at), ts, amountMl, deviceId()],
    );
  },

  /** Most recent drink on a local calendar day (epoch ms), or null. */
  async lastLoggedAt(day = localDay()): Promise<number | null> {
    const start = new Date(`${day}T00:00:00`).getTime();
    const rows = await db().select<{ ts: string | null }[]>(
      "SELECT MAX(ts) AS ts FROM water_log WHERE deleted_at IS NULL AND ts >= $1 AND ts < $2",
      [nowIso(start), nowIso(start + 86_400_000)],
    );
    return rows[0]?.ts ? Date.parse(rows[0].ts) : null;
  },

  /** Total for a local calendar day. */
  async totalForDay(day = localDay()): Promise<number> {
    const start = new Date(`${day}T00:00:00`).getTime();
    const rows = await db().select<{ ml: number | null }[]>(
      "SELECT SUM(amount_ml) AS ml FROM water_log WHERE deleted_at IS NULL AND ts >= $1 AND ts < $2",
      [nowIso(start), nowIso(start + 86_400_000)],
    );
    return rows[0]?.ml ?? 0;
  },
};

// ---------------------------------------------------------------------------------------------
// posture_minutes / posture_days
// ---------------------------------------------------------------------------------------------

export interface PostureMinute {
  minuteStart: number; // epoch ms, start of the minute
  avgScore: number | null;
  state: "good" | "drifting" | "poor" | "away";
  goodS: number;
  driftingS: number;
  poorS: number;
  awayS: number;
  dominantIssue: string | null;
  sessionId: string | null;
}

export const postureRepo = {
  async insertMinute(m: PostureMinute): Promise<void> {
    const ts = nowIso(m.minuteStart);
    await db().execute(
      `INSERT INTO posture_minutes
         (id, session_id, minute_ts, avg_score, state, good_s, drifting_s, poor_s, away_s,
          dominant_issue, updated_at, device_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        uuidv7(m.minuteStart),
        m.sessionId,
        ts,
        m.avgScore,
        m.state,
        m.goodS,
        m.driftingS,
        m.poorS,
        m.awayS,
        m.dominantIssue,
        nowIso(),
        deviceId(),
      ],
    );
  },

  /**
   * Retention: minute rows older than `months` are rolled up into one row per day and deleted.
   * Days use UTC dates here; good enough for year-old history.
   */
  async rollUpOlderThan(months = 12): Promise<number> {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    const cut = nowIso(cutoff.getTime());
    const now = nowIso();
    const device = deviceId();
    const old = await db().select<{ n: number }[]>(
      "SELECT COUNT(*) AS n FROM posture_minutes WHERE minute_ts < $1",
      [cut],
    );
    const n = old[0]?.n ?? 0;
    if (!n) return 0;

    const days = await db().select<
      {
        day: string;
        minutes: number;
        avg_score: number | null;
        good_s: number;
        drifting_s: number;
        poor_s: number;
        away_s: number;
      }[]
    >(
      `SELECT substr(minute_ts, 1, 10) AS day, COUNT(*) AS minutes, AVG(avg_score) AS avg_score,
              SUM(good_s) AS good_s, SUM(drifting_s) AS drifting_s, SUM(poor_s) AS poor_s,
              SUM(away_s) AS away_s
       FROM posture_minutes WHERE minute_ts < $1 AND deleted_at IS NULL GROUP BY day`,
      [cut],
    );
    for (const d of days) {
      await db().execute(
        `INSERT INTO posture_days
           (id, day, minutes, avg_score, good_s, drifting_s, poor_s, away_s, updated_at, device_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT(day) DO UPDATE SET
           minutes = minutes + $3,
           avg_score = (COALESCE(avg_score, 0) * minutes + COALESCE($4, 0) * $3) / (minutes + $3),
           good_s = good_s + $5, drifting_s = drifting_s + $6, poor_s = poor_s + $7,
           away_s = away_s + $8, updated_at = $9`,
        [
          uuidv7(),
          d.day,
          d.minutes,
          d.avg_score,
          d.good_s,
          d.drifting_s,
          d.poor_s,
          d.away_s,
          now,
          device,
        ],
      );
    }
    await db().execute("DELETE FROM posture_minutes WHERE minute_ts < $1", [cut]);
    return n;
  },
};

// ---------------------------------------------------------------------------------------------
// Today (dashboard, Phase 20)
// ---------------------------------------------------------------------------------------------

export interface TodayMinute {
  minuteStart: number;
  state: "good" | "drifting" | "poor" | "away";
  avgScore: number | null;
}

export interface TodayStats {
  /** Seconds in each state across today's posture minutes. */
  goodS: number;
  driftingS: number;
  poorS: number;
  /** Active minutes in today's sessions, excluding `excludeSessionId` (the live one). */
  closedActiveMinutes: number;
  breaksDone: number;
  eyeRestsDone: number;
  stretchesDone: number;
  /** Most frequent dominant issue today, if any. */
  topIssue: string | null;
  minutes: TodayMinute[];
}

/** Local-midnight bounds of a day as ISO strings. */
function dayBounds(day: string): [string, string] {
  const start = new Date(`${day}T00:00:00`).getTime();
  return [nowIso(start), nowIso(start + 86_400_000)];
}

export const todayRepo = {
  async stats(day = localDay(), excludeSessionId: string | null = null): Promise<TodayStats> {
    const [from, to] = dayBounds(day);
    const [totals, sessions, reminders, issue, minutes] = await Promise.all([
      db().select<{ good_s: number | null; drifting_s: number | null; poor_s: number | null }[]>(
        `SELECT SUM(good_s) AS good_s, SUM(drifting_s) AS drifting_s, SUM(poor_s) AS poor_s
         FROM posture_minutes WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2`,
        [from, to],
      ),
      db().select<{ m: number | null }[]>(
        `SELECT SUM(active_minutes) AS m FROM sessions
         WHERE deleted_at IS NULL AND started_at >= $1 AND started_at < $2 AND id IS NOT $3`,
        [from, to, excludeSessionId],
      ),
      db().select<{ type: string; n: number }[]>(
        `SELECT type, COUNT(*) AS n FROM reminders_log
         WHERE deleted_at IS NULL AND action = 'done' AND fired_at >= $1 AND fired_at < $2
         GROUP BY type`,
        [from, to],
      ),
      db().select<{ dominant_issue: string }[]>(
        `SELECT dominant_issue FROM posture_minutes
         WHERE deleted_at IS NULL AND dominant_issue IS NOT NULL
           AND minute_ts >= $1 AND minute_ts < $2
         GROUP BY dominant_issue ORDER BY COUNT(*) DESC LIMIT 1`,
        [from, to],
      ),
      db().select<{ minute_ts: string; state: TodayMinute["state"]; avg_score: number | null }[]>(
        `SELECT minute_ts, state, avg_score FROM posture_minutes
         WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2 ORDER BY minute_ts`,
        [from, to],
      ),
    ]);
    const count = (type: string) => reminders.find((r) => r.type === type)?.n ?? 0;
    const t = totals[0];
    return {
      goodS: t?.good_s ?? 0,
      driftingS: t?.drifting_s ?? 0,
      poorS: t?.poor_s ?? 0,
      closedActiveMinutes: sessions[0]?.m ?? 0,
      breaksDone: count("break"),
      eyeRestsDone: count("eye"),
      stretchesDone: count("stretch"),
      topIssue: issue[0]?.dominant_issue ?? null,
      minutes: minutes.map((m) => ({
        minuteStart: Date.parse(m.minute_ts),
        state: m.state,
        avgScore: m.avg_score,
      })),
    };
  },
};

// ---------------------------------------------------------------------------------------------
// History (Phase 21). Times are stored in UTC; grouping uses the local UTC offset so "a day"
// is the user's day.
// ---------------------------------------------------------------------------------------------

/** SQLite date modifier for the local offset, e.g. "+480 minutes" in Manila. */
function offsetModifier(): string {
  const minutes = -new Date().getTimezoneOffset();
  return `${minutes >= 0 ? "+" : ""}${minutes} minutes`;
}

/** UTC bounds for local days [fromDay, toDay] inclusive. */
function rangeBounds(fromDay: string, toDay: string): [string, string] {
  const from = new Date(`${fromDay}T00:00:00`).getTime();
  const to = new Date(`${toDay}T00:00:00`).getTime() + 86_400_000;
  return [nowIso(from), nowIso(to)];
}

export interface DayRow {
  day: string; // YYYY-MM-DD (local)
  avgScore: number | null;
  goodS: number;
  driftingS: number;
  poorS: number;
  activeMinutes: number;
  breaksDone: number;
}

export interface HourRow {
  hour: number; // 0-23 local
  avgScore: number | null;
  goodS: number;
  judgedS: number;
}

export const historyRepo = {
  /** One row per local day that has any data, oldest first. */
  async daily(fromDay: string, toDay: string): Promise<DayRow[]> {
    const [from, to] = rangeBounds(fromDay, toDay);
    const off = offsetModifier();
    const [posture, sessions, breaks] = await Promise.all([
      db().select<
        {
          day: string;
          avg_score: number | null;
          good_s: number;
          drifting_s: number;
          poor_s: number;
        }[]
      >(
        `SELECT date(minute_ts, $3) AS day, AVG(avg_score) AS avg_score,
                SUM(good_s) AS good_s, SUM(drifting_s) AS drifting_s, SUM(poor_s) AS poor_s
         FROM posture_minutes
         WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2
         GROUP BY day`,
        [from, to, off],
      ),
      db().select<{ day: string; m: number }[]>(
        `SELECT date(started_at, $3) AS day, SUM(active_minutes) AS m FROM sessions
         WHERE deleted_at IS NULL AND started_at >= $1 AND started_at < $2 GROUP BY day`,
        [from, to, off],
      ),
      db().select<{ day: string; n: number }[]>(
        `SELECT date(fired_at, $3) AS day, COUNT(*) AS n FROM reminders_log
         WHERE deleted_at IS NULL AND type = 'break' AND action = 'done'
           AND fired_at >= $1 AND fired_at < $2
         GROUP BY day`,
        [from, to, off],
      ),
    ]);
    const days = new Map<string, DayRow>();
    const row = (day: string) => {
      let r = days.get(day);
      if (!r) {
        r = {
          day,
          avgScore: null,
          goodS: 0,
          driftingS: 0,
          poorS: 0,
          activeMinutes: 0,
          breaksDone: 0,
        };
        days.set(day, r);
      }
      return r;
    };
    for (const p of posture) {
      Object.assign(row(p.day), {
        avgScore: p.avg_score,
        goodS: p.good_s ?? 0,
        driftingS: p.drifting_s ?? 0,
        poorS: p.poor_s ?? 0,
      });
    }
    for (const s of sessions) row(s.day).activeMinutes = s.m ?? 0;
    for (const b of breaks) row(b.day).breaksDone = b.n;
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  },

  /** Per local hour of one day (Day view). */
  async hourly(day: string): Promise<HourRow[]> {
    const [from, to] = rangeBounds(day, day);
    const rows = await db().select<
      { hour: string; avg_score: number | null; good_s: number; judged_s: number }[]
    >(
      `SELECT strftime('%H', minute_ts, $3) AS hour, AVG(avg_score) AS avg_score,
              SUM(good_s) AS good_s, SUM(good_s + drifting_s + poor_s) AS judged_s
       FROM posture_minutes
       WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2
       GROUP BY hour ORDER BY hour`,
      [from, to, offsetModifier()],
    );
    return rows.map((r) => ({
      hour: Number(r.hour),
      avgScore: r.avg_score,
      goodS: r.good_s ?? 0,
      judgedS: r.judged_s ?? 0,
    }));
  },

  /** Minutes in which each issue was the dominant one. */
  async issues(fromDay: string, toDay: string): Promise<{ issue: string; minutes: number }[]> {
    const [from, to] = rangeBounds(fromDay, toDay);
    return db().select(
      `SELECT dominant_issue AS issue, COUNT(*) AS minutes FROM posture_minutes
       WHERE deleted_at IS NULL AND dominant_issue IS NOT NULL
         AND minute_ts >= $1 AND minute_ts < $2
       GROUP BY dominant_issue ORDER BY minutes DESC`,
      [from, to],
    );
  },

  /** Reminder answers per type: how many were done vs fired. */
  async adherence(
    fromDay: string,
    toDay: string,
  ): Promise<{ type: string; done: number; total: number }[]> {
    const [from, to] = rangeBounds(fromDay, toDay);
    return db().select(
      `SELECT type, SUM(CASE WHEN action IN ('done', 'fixed') THEN 1 ELSE 0 END) AS done,
              COUNT(*) AS total
       FROM reminders_log
       WHERE deleted_at IS NULL AND fired_at >= $1 AND fired_at < $2
       GROUP BY type`,
      [from, to],
    );
  },
};

// ---------------------------------------------------------------------------------------------
// Insights for recommendations (Phase 22)
// ---------------------------------------------------------------------------------------------

export const insightsRepo = {
  /** Aggregated facts for local days [fromDay, toDay]; see posture-core `InsightFacts`. */
  async facts(fromDay: string, toDay: string): Promise<InsightFacts> {
    const [from, to] = rangeBounds(fromDay, toDay);
    const off = offsetModifier();
    const [judged, issues, parts, session, water, adherence, sessions] = await Promise.all([
      db().select<{ s: number | null }[]>(
        `SELECT SUM(good_s + drifting_s + poor_s) AS s FROM posture_minutes
         WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2`,
        [from, to],
      ),
      historyRepo.issues(fromDay, toDay),
      db().select<{ part: "morning" | "afternoon" | "evening"; good: number; judged: number }[]>(
        `SELECT CASE
                  WHEN CAST(strftime('%H', minute_ts, $3) AS INTEGER) < 12 THEN 'morning'
                  WHEN CAST(strftime('%H', minute_ts, $3) AS INTEGER) < 17 THEN 'afternoon'
                  ELSE 'evening' END AS part,
                SUM(good_s) AS good, SUM(good_s + drifting_s + poor_s) AS judged
         FROM posture_minutes
         WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2
         GROUP BY part`,
        [from, to, off],
      ),
      db().select<{ early: number | null; late: number | null }[]>(
        `SELECT AVG(CASE WHEN mins < 30 THEN avg_score END) AS early,
                AVG(CASE WHEN mins >= 90 THEN avg_score END) AS late
         FROM (SELECT pm.avg_score AS avg_score,
                      (julianday(pm.minute_ts) - julianday(s.started_at)) * 1440 AS mins
               FROM posture_minutes pm JOIN sessions s ON s.id = pm.session_id
               WHERE pm.deleted_at IS NULL AND pm.avg_score IS NOT NULL
                 AND pm.minute_ts >= $1 AND pm.minute_ts < $2)`,
        [from, to],
      ),
      db().select<{ am: number | null; pm: number | null; days: number }[]>(
        `SELECT SUM(CASE WHEN CAST(strftime('%H', ts, $3) AS INTEGER) < 12 THEN amount_ml ELSE 0 END) AS am,
                SUM(CASE WHEN CAST(strftime('%H', ts, $3) AS INTEGER) >= 12 THEN amount_ml ELSE 0 END) AS pm,
                COUNT(DISTINCT date(ts, $3)) AS days
         FROM water_log WHERE deleted_at IS NULL AND ts >= $1 AND ts < $2`,
        [from, to, off],
      ),
      historyRepo.adherence(fromDay, toDay),
      db().select<{ m: number | null }[]>(
        `SELECT AVG(active_minutes) AS m FROM sessions
         WHERE deleted_at IS NULL AND ended_at IS NOT NULL AND active_minutes > 0
           AND started_at >= $1 AND started_at < $2`,
        [from, to],
      ),
    ]);

    const share = (part: "morning" | "afternoon" | "evening") => {
      const p = parts.find((x) => x.part === part);
      return p && p.judged >= 600 ? p.good / p.judged : null; // at least 10 judged minutes
    };
    const reminders: InsightFacts["reminders"] = {};
    for (const a of adherence) {
      if (a.type === "break" || a.type === "eye" || a.type === "water" || a.type === "nudge") {
        reminders[a.type] = { fired: a.total, done: a.done };
      }
    }
    return {
      judgedMinutes: (judged[0]?.s ?? 0) / 60,
      issueMinutes: Object.fromEntries(issues.map((i) => [i.issue, i.minutes])),
      goodByPartOfDay: {
        morning: share("morning"),
        afternoon: share("afternoon"),
        evening: share("evening"),
      },
      scoreEarly: session[0]?.early ?? null,
      scoreLate: session[0]?.late ?? null,
      waterAm: water[0]?.am ?? 0,
      waterPm: water[0]?.pm ?? 0,
      waterDays: water[0]?.days ?? 0,
      reminders,
      avgSessionMinutes: sessions[0]?.m ?? null,
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Achievements & streaks (Phase 23)
// ---------------------------------------------------------------------------------------------

export const achievementsRepo = {
  /** Unlocked achievements: code → unlock time (epoch ms). */
  async unlocked(): Promise<Map<string, number>> {
    const rows = await db().select<{ code: string; unlocked_at: string }[]>(
      "SELECT code, unlocked_at FROM achievements WHERE deleted_at IS NULL",
    );
    return new Map(rows.map((r) => [r.code, Date.parse(r.unlocked_at)]));
  },

  /** Record an unlock; a code already unlocked keeps its first time. */
  async unlock(code: string, at = Date.now()): Promise<void> {
    const ts = nowIso(at);
    await db().execute(
      `INSERT INTO achievements (id, code, unlocked_at, updated_at, device_id)
       VALUES ($1, $2, $3, $3, $4)
       ON CONFLICT(code) DO NOTHING`,
      [uuidv7(at), code, ts, deviceId()],
    );
  },

  /** Per local day facts for streaks, badges and the weekly summary (days with any data). */
  async days(fromDay: string, toDay: string): Promise<DayFacts[]> {
    const [from, to] = rangeBounds(fromDay, toDay);
    const off = offsetModifier();
    const [posture, water, reminders] = await Promise.all([
      db().select<
        {
          day: string;
          judged_s: number | null;
          good_s: number | null;
          avg_score: number | null;
          scored: number;
          late_judged_s: number | null;
          late_good_s: number | null;
          early_judged_s: number | null;
          early_good_s: number | null;
        }[]
      >(
        `SELECT day, SUM(good_s + drifting_s + poor_s) AS judged_s, SUM(good_s) AS good_s,
                AVG(avg_score) AS avg_score, COUNT(avg_score) AS scored,
                SUM(CASE WHEN h >= 22 OR h < 4 THEN good_s + drifting_s + poor_s ELSE 0 END) AS late_judged_s,
                SUM(CASE WHEN h >= 22 OR h < 4 THEN good_s ELSE 0 END) AS late_good_s,
                SUM(CASE WHEN h >= 5 AND h < 8 THEN good_s + drifting_s + poor_s ELSE 0 END) AS early_judged_s,
                SUM(CASE WHEN h >= 5 AND h < 8 THEN good_s ELSE 0 END) AS early_good_s
         FROM (SELECT date(minute_ts, $3) AS day,
                      CAST(strftime('%H', minute_ts, $3) AS INTEGER) AS h,
                      good_s, drifting_s, poor_s, avg_score
               FROM posture_minutes
               WHERE deleted_at IS NULL AND minute_ts >= $1 AND minute_ts < $2)
         GROUP BY day`,
        [from, to, off],
      ),
      db().select<{ day: string; ml: number }[]>(
        `SELECT date(ts, $3) AS day, SUM(amount_ml) AS ml FROM water_log
         WHERE deleted_at IS NULL AND ts >= $1 AND ts < $2 GROUP BY day`,
        [from, to, off],
      ),
      db().select<{ day: string; type: string; n: number }[]>(
        `SELECT date(fired_at, $3) AS day, type, COUNT(*) AS n FROM reminders_log
         WHERE deleted_at IS NULL AND action = 'done' AND type IN ('break', 'eye', 'stretch')
           AND fired_at >= $1 AND fired_at < $2
         GROUP BY day, type`,
        [from, to, off],
      ),
    ]);

    const days = new Map<string, DayFacts>();
    const row = (day: string) => {
      let r = days.get(day);
      if (!r) {
        r = {
          day,
          judgedS: 0,
          goodS: 0,
          avgScore: null,
          scoredMinutes: 0,
          waterMl: 0,
          breaksDone: 0,
          eyeRestsDone: 0,
          stretchesDone: 0,
          lateJudgedS: 0,
          lateGoodS: 0,
          earlyJudgedS: 0,
          earlyGoodS: 0,
        };
        days.set(day, r);
      }
      return r;
    };
    for (const p of posture) {
      Object.assign(row(p.day), {
        judgedS: p.judged_s ?? 0,
        goodS: p.good_s ?? 0,
        avgScore: p.avg_score,
        scoredMinutes: p.scored,
        lateJudgedS: p.late_judged_s ?? 0,
        lateGoodS: p.late_good_s ?? 0,
        earlyJudgedS: p.early_judged_s ?? 0,
        earlyGoodS: p.early_good_s ?? 0,
      });
    }
    for (const w of water) row(w.day).waterMl = w.ml ?? 0;
    for (const r of reminders) {
      const d = row(r.day);
      if (r.type === "break") d.breaksDone = r.n;
      else if (r.type === "eye") d.eyeRestsDone = r.n;
      else d.stretchesDone = r.n;
    }
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  },
};

// ---------------------------------------------------------------------------------------------
// Alpha surveys (Phase 27). Local only.
// ---------------------------------------------------------------------------------------------

export type SurveyName = "nudge" | "final";

export interface SurveyAnswer {
  survey: SurveyName;
  answer: unknown;
  context: unknown;
  answeredAt: number;
}

export const surveysRepo = {
  async add(survey: SurveyName, answer: unknown, context: unknown = null): Promise<void> {
    const at = Date.now();
    await db().execute(
      `INSERT INTO survey_answers (id, survey, answer, context, answered_at, device_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        uuidv7(at),
        survey,
        JSON.stringify(answer),
        context === null ? null : JSON.stringify(context),
        nowIso(at),
        deviceId(),
      ],
    );
  },

  async list(survey?: SurveyName): Promise<SurveyAnswer[]> {
    const rows = await db().select<
      { survey: SurveyName; answer: string; context: string | null; answered_at: string }[]
    >(
      `SELECT survey, answer, context, answered_at FROM survey_answers
       WHERE $1 IS NULL OR survey = $1 ORDER BY answered_at`,
      [survey ?? null],
    );
    return rows.map((r) => ({
      survey: r.survey,
      answer: JSON.parse(r.answer) as unknown,
      context: r.context ? (JSON.parse(r.context) as unknown) : null,
      answeredAt: Date.parse(r.answered_at),
    }));
  },
};
