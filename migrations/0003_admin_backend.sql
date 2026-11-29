-- Admin backend: report handling, reversible corrections, audit log, per-key daily usage.

ALTER TABLE reports ADD COLUMN admin_note TEXT;
ALTER TABLE reports ADD COLUMN resolved_at TEXT;

-- NULL = unlimited. Keys that exist before this migration were promised no limit,
-- so they stay NULL; new sign-ups get a limit in worker/keys.js.
ALTER TABLE api_keys ADD COLUMN daily_limit INTEGER;

CREATE TABLE key_usage (
  key_id   TEXT NOT NULL,
  day      TEXT NOT NULL,               -- UTC, YYYY-MM-DD
  requests INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, day)
) WITHOUT ROWID;

-- One row changes one word. Source files in R2 are never modified.
CREATE TABLE corrections (
  id          TEXT PRIMARY KEY,
  collection  TEXT NOT NULL,
  record      INTEGER NOT NULL,
  target      TEXT NOT NULL CHECK (target IN ('text', 'timings')),
  word_index  INTEGER NOT NULL,         -- 0-based
  expected    TEXT NOT NULL,            -- source word; a mismatch skips the correction
  new_text    TEXT,
  new_start   REAL,
  new_end     REAL,
  reason      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reverted')),
  created_at  TEXT NOT NULL,
  reverted_at TEXT
);
-- At most one active correction per word.
CREATE UNIQUE INDEX corrections_active_word
  ON corrections (collection, record, target, word_index) WHERE status = 'active';

CREATE TABLE audit_log (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT
);
