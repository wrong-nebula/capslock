-- Add Low Sun by @brandongalang (3D WebGPU downhill longboarding browser game)
INSERT INTO games (
  slug, title, tagline, author_handle, source_kind, play_url, remix_url,
  thumbnail_url, manifest_json, tags_json, has_daily_seed, has_live_controls,
  visibility, created_at, updated_at
) VALUES (
  'low-sun',
  'Low Sun',
  '3D WebGPU downhill longboarding racer down coastal mountain roads toward the sea at sunset, racing rival ghost Nico.',
  'brandongalang',
  'url',
  'https://claude.ai/artifact/Ad1AgixsAzWAp4y6p6zkCA',
  'https://clay.now/?import=https%3A%2F%2Fclaude.ai%2Fartifact%2FAd1AgixsAzWAp4y6p6zkCA',
  'https://capslock.run/images/game-low-sun.webp',
  NULL,
  '["webgpu","3d","racing","driving","longboard","sunset","ghost","daily-seed"]',
  1,
  0,
  'public',
  1798260000000,
  1798260000000
)
ON CONFLICT(slug) DO UPDATE SET
  title = excluded.title,
  tagline = excluded.tagline,
  author_handle = excluded.author_handle,
  play_url = excluded.play_url,
  remix_url = excluded.remix_url,
  thumbnail_url = excluded.thumbnail_url,
  tags_json = excluded.tags_json,
  has_daily_seed = excluded.has_daily_seed,
  visibility = excluded.visibility,
  updated_at = excluded.updated_at;
