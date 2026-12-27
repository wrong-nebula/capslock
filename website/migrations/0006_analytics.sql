-- CAPSLOCK Privacy-First Product Analytics (mirrors clay.now/analytics engine)
-- Zero PII, zero raw IPs, respects DNT/GPC, hashes rotating anonymous session/visitor keys.

CREATE TABLE IF NOT EXISTS analytics_sessions (
  session_key TEXT PRIMARY KEY,
  visitor_key TEXT NOT NULL,
  site TEXT NOT NULL DEFAULT 'capslock.run',
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'Direct',
  country TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'desktop',
  features INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  pageviews INTEGER NOT NULL DEFAULT 1,
  error INTEGER NOT NULL DEFAULT 0,
  crash INTEGER NOT NULL DEFAULT 0,
  converted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_analytics_sessions_started ON analytics_sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_sessions_visitor ON analytics_sessions(visitor_key, started_at DESC);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  day INTEGER NOT NULL,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '',
  visitor_key TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'desktop'
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_ts ON analytics_events(ts DESC, kind);
CREATE INDEX IF NOT EXISTS idx_analytics_events_kind_target ON analytics_events(kind, ts DESC, target);

CREATE TABLE IF NOT EXISTS analytics_traffic_buckets (
  bucket_hour INTEGER NOT NULL,
  is_bot INTEGER NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_hour, is_bot)
);
