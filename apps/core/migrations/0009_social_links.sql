-- One link per person to Social Fanout, which sends Witness new comments and messages from
-- their own social accounts (SPEC §8, "Social media"). secret_ct is the signing secret for
-- those deliveries, encrypted with the person's key (SPEC §7). Their Social Fanout key is
-- used once, to set this up, and never stored.
CREATE TABLE social_links (
  id             TEXT PRIMARY KEY, -- in the delivery address; unguessable, but not the secret
  user_id        TEXT NOT NULL UNIQUE,
  secret_ct      TEXT NOT NULL,
  created_at     INTEGER NOT NULL,
  last_event_at  INTEGER
);
