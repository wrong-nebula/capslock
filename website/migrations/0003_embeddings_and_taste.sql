-- Semantic embeddings cache for ultra-fast edge cosine search & Related Games
CREATE TABLE IF NOT EXISTS game_embeddings (
  slug TEXT PRIMARY KEY,
  model TEXT NOT NULL,
  dims INTEGER NOT NULL,
  vector_json TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Cached Clay.now user taste profiles & embedding centroids (refreshed every 15 min)
CREATE TABLE IF NOT EXISTS clay_taste_cache (
  handle TEXT PRIMARY KEY,
  profile_json TEXT NOT NULL,
  signals_json TEXT NOT NULL,
  vector_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
