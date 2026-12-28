-- A creator who signed in with X. Only a hash of the cookie is kept, so the table alone cannot sign anyone in.
CREATE TABLE IF NOT EXISTS creator_sessions (
  token_hash TEXT PRIMARY KEY,
  x_id TEXT NOT NULL,
  x_handle TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- What a creator changed on their own page. NULL keeps our text. An empty website hides the link.
-- x_id is the account that made the first change: a handle can pass to someone else, the id cannot.
CREATE TABLE IF NOT EXISTS creator_edits (
  x_handle TEXT PRIMARY KEY,
  x_id TEXT NOT NULL,
  bio TEXT,
  website TEXT,
  updated_at INTEGER NOT NULL
);
