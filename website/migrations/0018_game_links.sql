-- Other places a game can be played, shown under "Also play on". The main link stays in games.play_url.
-- There is no foreign key because live Clay games are not in the games table.
CREATE TABLE IF NOT EXISTS game_links (
  slug TEXT NOT NULL,
  platform TEXT NOT NULL,
  url TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (slug, platform)
);
