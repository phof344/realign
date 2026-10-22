-- Phase 31: the profile row now syncs too (display name and goals).
--
-- The table itself has existed since 0001. This only adds the outbox triggers, which were
-- missing because profile was deliberately left out of sync in Phase 30.

CREATE TRIGGER profile_outbox_insert AFTER INSERT ON profile
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('profile', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
CREATE TRIGGER profile_outbox_update AFTER UPDATE ON profile
WHEN NEW.device_id = (SELECT value FROM sync_local WHERE key = 'device_id')
BEGIN
  INSERT OR REPLACE INTO sync_outbox VALUES
    ('profile', NEW.id, (SELECT COALESCE(MAX(queued_at), 0) + 1 FROM sync_outbox));
END;
