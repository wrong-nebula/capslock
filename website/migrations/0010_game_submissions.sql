-- Public game submissions wait here until an owner approves them. Nothing in this
-- table is served publicly, so the games table only ever holds approved entries.
CREATE TABLE IF NOT EXISTS game_submissions (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  author_handle TEXT NOT NULL DEFAULT 'indie',
  source_kind TEXT NOT NULL CHECK (source_kind IN ('clay', 'url')),
  play_url TEXT NOT NULL UNIQUE,
  remix_url TEXT,
  thumbnail_url TEXT,
  manifest_json TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  has_live_controls INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
