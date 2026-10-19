-- Phase 30: sync. Local only.
--
-- Every insert or update this PC makes to a synced table queues the row in sync_outbox (via
-- triggers, so no write path can forget). Rows written while applying a pull carry another
-- PC's device_id and are not queued, which stops changes from bouncing back and forth.

-- Key/value state for sync: this PC's device id (read by the triggers), the account the local
-- data belongs to, the last successful sync.
CREATE TABLE sync_local (
  key    TEXT PRIMARY KEY,
  value  TEXT
);

-- Rows waiting to be pushed. queued_at increases on every change, so a push only clears an
-- entry if the row wasn't changed again while it was being sent.
CREATE TABLE sync_outbox (
  table_name  TEXT NOT NULL,
  row_id      TEXT NOT NULL,
  queued_at   INTEGER NOT NULL,
  PRIMARY KEY (table_name, row_id)
);

-- Per-PC settings that never sync (setup progress, update channel, consent, camera…).
CREATE TABLE sync_local_settings (key TEXT PRIMARY KEY);
INSERT INTO sync_local_settings (key) VALUES
  ('legacy_import_done'), ('onboarding'), ('tips_tour'), ('consent'), ('privacy'),
  ('camera'), ('updates'), ('alpha_surveys');

CREATE TRIGGER devices_outbox_insert AFTER INSERT ON devices
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('devices', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER devices_outbox_update AFTER UPDATE ON devices
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('devices', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER settings_outbox_insert AFTER INSERT ON settings
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
  AND NEW.key NOT IN (SELECT key FROM sync_local_settings)
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('settings', NEW.key, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER settings_outbox_update AFTER UPDATE ON settings
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
  AND NEW.key NOT IN (SELECT key FROM sync_local_settings)
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('settings', NEW.key, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER calibrations_outbox_insert AFTER INSERT ON calibrations
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('calibrations', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER calibrations_outbox_update AFTER UPDATE ON calibrations
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('calibrations', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER sessions_outbox_insert AFTER INSERT ON sessions
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('sessions', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER sessions_outbox_update AFTER UPDATE ON sessions
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('sessions', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER posture_minutes_outbox_insert AFTER INSERT ON posture_minutes
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('posture_minutes', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER posture_minutes_outbox_update AFTER UPDATE ON posture_minutes
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('posture_minutes', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER reminders_log_outbox_insert AFTER INSERT ON reminders_log
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('reminders_log', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER reminders_log_outbox_update AFTER UPDATE ON reminders_log
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('reminders_log', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER water_log_outbox_insert AFTER INSERT ON water_log
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('water_log', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER water_log_outbox_update AFTER UPDATE ON water_log
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('water_log', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;

CREATE TRIGGER achievements_outbox_insert AFTER INSERT ON achievements
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('achievements', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER achievements_outbox_update AFTER UPDATE ON achievements
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('achievements', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
