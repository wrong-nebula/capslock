-- Seven goals per game, written by its creator. The page shows one a day and starts again after the seventh.
CREATE TABLE IF NOT EXISTS game_goals (
  slug TEXT NOT NULL,
  position INTEGER NOT NULL,
  goal TEXT NOT NULL,
  PRIMARY KEY (slug, position)
);
