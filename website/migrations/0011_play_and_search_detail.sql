-- Adds where an event happened (website or desktop app) and one number per event:
-- seconds for play_end, direct text matches for search. Still no IPs and no personal data.
ALTER TABLE analytics_events ADD COLUMN surface TEXT NOT NULL DEFAULT 'web';
ALTER TABLE analytics_events ADD COLUMN value INTEGER;
