-- The daily top 10 reads one course of one game.
CREATE INDEX IF NOT EXISTS idx_challenges_board ON challenges (slug, seed, kind);

-- Neon Dash is a flat runner. On the site it has no sliders, and it never used WebGPU.
UPDATE games
SET tagline = 'Jump the blocks as the pace picks up. New course every day.',
    tags_json = '["hosted","runner","daily-seed"]',
    has_live_controls = 0
WHERE slug = 'neon-dash';

-- Its pace changed, so runs that were played with the old rules and not posted yet no longer count.
UPDATE runs SET kind = NULL, value = NULL WHERE slug = 'neon-dash';

-- Artwork from the official App Store page of Infinite Craft by neal.fun.
UPDATE games SET thumbnail_url = 'https://capslock.run/images/covers/infinite-craft.webp'
WHERE slug = 'infinite-craft' AND thumbnail_url IS NULL;
