-- Shapez.io was listed under another game's short name, so its page was /play/baba-make-level.
-- renamedGames.ts sends the old address to the new one. Results and visit counts move too.
-- Its play links and daily goals need no move, because none were ever added.
UPDATE games SET slug = 'shapez-io' WHERE slug = 'baba-make-level' AND title = 'Shapez.io';
UPDATE game_embeddings SET slug = 'shapez-io' WHERE slug = 'baba-make-level';
UPDATE ghost_runs SET slug = 'shapez-io' WHERE slug = 'baba-make-level';
UPDATE challenges SET slug = 'shapez-io' WHERE slug = 'baba-make-level';
UPDATE analytics_events SET target = 'shapez-io' WHERE target = 'baba-make-level' AND kind <> 'search';
