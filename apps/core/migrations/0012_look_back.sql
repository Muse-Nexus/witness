-- When the person chose to hold something close, or NULL. Their choice, never a score.
ALTER TABLE items ADD COLUMN held_at INTEGER;

-- What people do with Witness, as numbers per person and day (SPEC §8, "Counts"): never words,
-- names, senders or item ids. Deleted with the account.
CREATE TABLE usage_days (
  user_id  TEXT NOT NULL,
  day      TEXT NOT NULL, -- YYYY-MM-DD, UTC
  what     TEXT NOT NULL,
  n        INTEGER NOT NULL,
  PRIMARY KEY (user_id, day, what)
);
CREATE INDEX usage_days_day ON usage_days (day);
