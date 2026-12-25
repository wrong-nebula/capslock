-- CAPSLOCK Unified Play Registry & Ghost Leaderboard Schema (capslock/0.1)
-- Shared across Path 1 (URL / Clay), Path 2 (R2 static bundles), and Ghost Races.

CREATE TABLE IF NOT EXISTS games (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  author_handle TEXT NOT NULL DEFAULT 'indie',
  source_kind TEXT NOT NULL CHECK (source_kind IN ('clay', 'url', 'bundle')),
  play_url TEXT NOT NULL,
  remix_url TEXT,
  thumbnail_url TEXT,
  manifest_json TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  has_daily_seed INTEGER NOT NULL DEFAULT 1,
  has_live_controls INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted', 'squad')),
  bundle_version TEXT,
  bundle_files_count INTEGER NOT NULL DEFAULT 0,
  bundle_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_visibility_updated
  ON games (visibility, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_games_source_kind
  ON games (source_kind, updated_at DESC);

CREATE TABLE IF NOT EXISTS ghost_runs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  seed TEXT NOT NULL,
  player_handle TEXT NOT NULL,
  score INTEGER NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  ghost_hash TEXT NOT NULL,
  checkpoints_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ghost_runs_slug_seed
  ON ghost_runs (slug, seed, score DESC, elapsed_ms ASC);
