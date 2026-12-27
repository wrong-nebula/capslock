import type { D1DatabaseLike } from './registry';

const MAX_PENDING = 500;

export interface GameSubmission {
  slug: string;
  title: string;
  tagline: string;
  author_handle: string;
  source_kind: 'clay' | 'url';
  play_url: string;
  remix_url: string | null;
  thumbnail_url: string | null;
  manifest_json: string | null;
  tags_json: string;
  has_live_controls: number;
  created_at: number;
}

/** Explains why a URL cannot be submitted, or returns null when it can. */
export async function findUrlConflict(db: D1DatabaseLike, playUrl: string): Promise<string | null> {
  const listed = await db
    .prepare('SELECT removed_at FROM games WHERE play_url = ?')
    .bind(playUrl)
    .first<{ removed_at: number | null }>();
  if (listed) return listed.removed_at ? 'That game was taken down.' : 'That game is already on CAPSLOCK.';
  const pending = await db.prepare('SELECT slug FROM game_submissions WHERE play_url = ?').bind(playUrl).first();
  return pending ? 'That game is already waiting for review.' : null;
}

/** Checks every game, including unlisted and removed ones, plus submissions still in review. */
export async function isSlugTaken(db: D1DatabaseLike, slug: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT slug FROM games WHERE slug = ?1 UNION ALL SELECT slug FROM game_submissions WHERE slug = ?1 LIMIT 1')
    .bind(slug)
    .first();
  return row !== null;
}

/** Never overwrites: returns false if the slug or URL was taken meanwhile, or the queue is full. */
export async function saveSubmission(db: D1DatabaseLike, s: GameSubmission): Promise<boolean> {
  const saved = await db
    .prepare(
      `INSERT OR IGNORE INTO game_submissions (
         slug, title, tagline, author_handle, source_kind, play_url, remix_url,
         thumbnail_url, manifest_json, tags_json, has_live_controls, created_at
       )
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE (SELECT COUNT(*) FROM game_submissions) < ${MAX_PENDING}
       RETURNING slug`
    )
    .bind(
      s.slug,
      s.title,
      s.tagline,
      s.author_handle,
      s.source_kind,
      s.play_url,
      s.remix_url,
      s.thumbnail_url,
      s.manifest_json,
      s.tags_json,
      s.has_live_controls,
      s.created_at
    )
    .first();
  return saved !== null;
}

export async function listSubmissions(db: D1DatabaseLike) {
  const rows = await db
    .prepare('SELECT slug, title, tagline, author_handle, play_url, created_at FROM game_submissions ORDER BY created_at LIMIT 100')
    .all<GameSubmission>();
  return rows.results.map((s) => ({
    slug: s.slug,
    title: s.title,
    tagline: s.tagline,
    author: s.author_handle,
    playUrl: s.play_url,
    createdAt: s.created_at,
  }));
}

/** Publishes the exact URL the owner reviewed. */
export async function approveSubmission(db: D1DatabaseLike, slug: string, playUrl: string): Promise<boolean> {
  const now = Date.now();
  const added = await db
    .prepare(
      `INSERT OR IGNORE INTO games (
         slug, title, tagline, author_handle, source_kind, play_url, remix_url, thumbnail_url,
         manifest_json, tags_json, has_daily_seed, has_live_controls, visibility, created_at, updated_at
       )
       SELECT slug, title, tagline, author_handle, source_kind, play_url, remix_url, thumbnail_url,
         manifest_json, tags_json, 1, has_live_controls, 'public', ?, ?
       FROM game_submissions WHERE slug = ? AND play_url = ?
       RETURNING slug`
    )
    .bind(now, now, slug, playUrl)
    .first();
  if (added) await rejectSubmission(db, slug, playUrl);
  return added !== null;
}

export async function rejectSubmission(db: D1DatabaseLike, slug: string, playUrl: string): Promise<boolean> {
  const removed = await db
    .prepare('DELETE FROM game_submissions WHERE slug = ? AND play_url = ? RETURNING slug')
    .bind(slug, playUrl)
    .first();
  return removed !== null;
}
