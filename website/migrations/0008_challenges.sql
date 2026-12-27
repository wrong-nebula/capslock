-- Player challenges: self-reported web runs shared as /r/<id> links.
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  handle TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('score', 'time')),
  value INTEGER NOT NULL,
  seed TEXT NOT NULL,
  parent_id TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_challenges_slug_created
  ON challenges (slug, hidden, created_at DESC);

-- Rate-limit ledger. poster_key is a hash salted with a random value that is
-- deleted after its day, so it cannot be traced back to an address.
CREATE TABLE IF NOT EXISTS post_log (
  poster_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_log_key ON post_log (poster_key, created_at);
CREATE INDEX IF NOT EXISTS idx_post_log_created ON post_log (created_at);

CREATE TABLE IF NOT EXISTS post_salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
