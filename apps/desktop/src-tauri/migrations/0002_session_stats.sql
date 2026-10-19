-- Phase 14: per-state time and a heartbeat for crash/sleep recovery.

ALTER TABLE sessions ADD COLUMN good_s INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN drifting_s INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN poor_s INTEGER NOT NULL DEFAULT 0;
-- Updated every minute while a session is open. If the app crashes or the PC dies, the next
-- launch closes the session at this time.
ALTER TABLE sessions ADD COLUMN last_seen_at TEXT;

CREATE INDEX sessions_started ON sessions (started_at);
CREATE INDEX posture_minutes_session ON posture_minutes (session_id);
