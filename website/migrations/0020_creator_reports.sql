-- One private report link per creator. Only a hash of the link's code is kept, so the link cannot be read back from here.
CREATE TABLE IF NOT EXISTS creator_reports (
  creator TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
