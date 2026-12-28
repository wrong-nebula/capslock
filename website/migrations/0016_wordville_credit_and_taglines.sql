-- Wordville was made by @thetansen, who posted it on X. @ericdjav runs GameHunt, where it was found.
UPDATE games SET author_handle = 'thetansen' WHERE slug = 'wordville' AND author_handle = 'ericdjav';

-- In the browser version of Slow Roads you choose the time of day. It has no day and night cycle.
UPDATE games
SET tagline = 'Endless scenic driving in the browser. Choose the season, the weather and the time of day, then just drive.'
WHERE slug = 'slow-roads';
