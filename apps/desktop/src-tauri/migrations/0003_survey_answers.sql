-- Phase 27: alpha survey answers (nudge micro-survey and the end-of-alpha survey).
-- Local only, not synced. Shared with the team only when the user sends or saves a report.

CREATE TABLE survey_answers (
  id           TEXT PRIMARY KEY,
  survey       TEXT NOT NULL,           -- 'nudge' | 'final'
  answer       TEXT NOT NULL,           -- JSON: a single choice, or the full questionnaire
  context      TEXT,                    -- JSON: e.g. the nudge outcome being asked about
  answered_at  TEXT NOT NULL,
  device_id    TEXT NOT NULL
);
CREATE INDEX survey_answers_at ON survey_answers (answered_at);
