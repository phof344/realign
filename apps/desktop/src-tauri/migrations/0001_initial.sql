-- Re:Align local database, version 1 (ROADMAP §6).
--
-- Synced tables carry: id (UUID v7, text), updated_at, deleted_at (soft delete), device_id.
-- Timestamps are ISO-8601 UTC text unless named *_ms (epoch milliseconds).
-- Raw video and per-frame landmarks are never stored.

PRAGMA foreign_keys = ON;

CREATE TABLE devices (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  platform    TEXT NOT NULL,
  last_seen   TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  device_id   TEXT NOT NULL
);

CREATE TABLE profile (
  id            TEXT PRIMARY KEY,
  display_name  TEXT,
  goals         TEXT NOT NULL DEFAULT '{}',  -- JSON
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT,
  device_id     TEXT NOT NULL
);

-- One row per setting key; value is JSON so new settings need no migration.
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  device_id   TEXT NOT NULL
);

CREATE TABLE calibrations (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('webcam', 'phone')),
  camera_id   TEXT,
  baseline    TEXT NOT NULL,  -- JSON Baseline
  slouch      TEXT,           -- JSON Baseline or NULL
  is_active   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  device_id   TEXT NOT NULL
);

CREATE TABLE sessions (
  id              TEXT PRIMARY KEY,
  started_at      TEXT NOT NULL,
  ended_at        TEXT,
  active_minutes  INTEGER NOT NULL DEFAULT 0,
  away_minutes    INTEGER NOT NULL DEFAULT 0,
  avg_score       REAL,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT,
  device_id       TEXT NOT NULL
);

-- One row per minute with someone being monitored. Append-only.
CREATE TABLE posture_minutes (
  id              TEXT PRIMARY KEY,
  session_id      TEXT REFERENCES sessions(id),
  minute_ts       TEXT NOT NULL,           -- start of the minute
  avg_score       REAL,
  state           TEXT NOT NULL,           -- dominant state in the minute
  good_s          INTEGER NOT NULL DEFAULT 0,
  drifting_s      INTEGER NOT NULL DEFAULT 0,
  poor_s          INTEGER NOT NULL DEFAULT 0,
  away_s          INTEGER NOT NULL DEFAULT 0,
  dominant_issue  TEXT,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT,
  device_id       TEXT NOT NULL
);
CREATE INDEX posture_minutes_ts ON posture_minutes (minute_ts);

-- Older than 12 months, minute rows are rolled up into one row per day.
CREATE TABLE posture_days (
  id              TEXT PRIMARY KEY,
  day             TEXT NOT NULL UNIQUE,     -- YYYY-MM-DD
  minutes         INTEGER NOT NULL,
  avg_score       REAL,
  good_s          INTEGER NOT NULL DEFAULT 0,
  drifting_s      INTEGER NOT NULL DEFAULT 0,
  poor_s          INTEGER NOT NULL DEFAULT 0,
  away_s          INTEGER NOT NULL DEFAULT 0,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT,
  device_id       TEXT NOT NULL
);

-- Append-only.
CREATE TABLE reminders_log (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('break', 'eye', 'stretch', 'water', 'nudge')),
  fired_at    TEXT NOT NULL,
  action      TEXT CHECK (action IN ('done', 'snoozed', 'dismissed', 'fixed', 'ignored')),
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  device_id   TEXT NOT NULL
);
CREATE INDEX reminders_log_fired ON reminders_log (fired_at);

-- Append-only.
CREATE TABLE water_log (
  id          TEXT PRIMARY KEY,
  ts          TEXT NOT NULL,
  amount_ml   INTEGER NOT NULL CHECK (amount_ml > 0),
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  device_id   TEXT NOT NULL
);
CREATE INDEX water_log_ts ON water_log (ts);

CREATE TABLE achievements (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  unlocked_at  TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT,
  device_id    TEXT NOT NULL
);

-- Local only (not synced).
CREATE TABLE sync_meta (
  table_name      TEXT PRIMARY KEY,
  last_pulled_at  TEXT,
  pending_ops     INTEGER NOT NULL DEFAULT 0
);

-- Local only. Always 'premium' in v1 (ROADMAP Phase 35).
CREATE TABLE entitlement (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  plan    TEXT NOT NULL DEFAULT 'premium',
  status  TEXT NOT NULL DEFAULT 'active'
);
INSERT INTO entitlement (id) VALUES (1);
