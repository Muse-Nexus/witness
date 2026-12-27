-- Keeping the AI check's model up to date (SPEC §6, "New models"). About models only: no person,
-- message or address is in either table.
CREATE TABLE model_in_use (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  -- WITNESS_MODEL when this was chosen. If the operator sets another, theirs wins.
  configured TEXT NOT NULL,
  model      TEXT NOT NULL,
  checked_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE model_trials (
  model        TEXT PRIMARY KEY,
  against      TEXT NOT NULL,
  outcome      TEXT NOT NULL DEFAULT 'testing' CHECK (outcome IN ('testing', 'switched', 'held', 'untested')),
  next_case    INTEGER NOT NULL DEFAULT 0,
  tallies      TEXT NOT NULL,
  started_at   INTEGER NOT NULL,
  finished_at  INTEGER,
  told_at      INTEGER
);
