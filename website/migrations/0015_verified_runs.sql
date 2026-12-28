-- Runs of games the server can replay. The server hands out the run before play starts and
-- fills in the value itself from the replay. Rows are deleted after a day.
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  seed TEXT NOT NULL,
  poster_key TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  kind TEXT CHECK (kind IN ('score', 'time')),
  value INTEGER
);

CREATE INDEX IF NOT EXISTS idx_runs_started ON runs (started_at);
CREATE INDEX IF NOT EXISTS idx_runs_poster ON runs (poster_key, started_at);

-- Every posted result now comes from one run, and a run can be posted once.
ALTER TABLE challenges ADD COLUMN run_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_challenges_run ON challenges (run_id);
