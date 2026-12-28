import type { D1DatabaseLike } from './registry';
import type { ChallengeKind } from './challenges';

export interface BoardRow {
  id: string;
  handle: string;
  kind: ChallengeKind;
  value: number;
  place: number;
}

/** Where a result would land today, and who is just ahead. `by` is a score or milliseconds. */
export interface Placing {
  place: number;
  ahead: { handle: string; by: number } | null;
}

export const BOARD_SIZE = 10;

/** Everyone's best posted result on one day's course. Names ignore upper and lower case. */
const BEST_PER_PLAYER = (order: string) => `
  best AS (
    SELECT id, handle, kind, value, created_at,
           ROW_NUMBER() OVER (PARTITION BY lower(handle) ORDER BY value ${order}, created_at) AS attempt
    FROM challenges
    WHERE slug = ?1 AND seed = ?2 AND kind = ?3 AND hidden = 0 AND run_id IS NOT NULL
  )`;
const bestFirst = (kind: ChallengeKind) => (kind === 'time' ? 'ASC' : 'DESC');

/** A name sent by the browser. It only picks out the player's own row. */
export function readPlayer(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^@/, '').slice(0, 20).toLowerCase() : '';
}

/** The day's top 10, plus the player's own row when they are further down. The first to reach a result wins a tie. */
export async function loadBoard(
  db: D1DatabaseLike | undefined,
  slug: string,
  seed: string,
  kind: ChallengeKind,
  player = ''
): Promise<BoardRow[]> {
  if (!db) return [];
  const order = bestFirst(kind);
  const rows = await db
    .prepare(
      `WITH ${BEST_PER_PLAYER(order)},
       ranked AS (
         SELECT id, handle, kind, value, ROW_NUMBER() OVER (ORDER BY value ${order}, created_at) AS place
         FROM best WHERE attempt = 1
       )
       SELECT * FROM ranked WHERE place <= ?4 OR lower(handle) = ?5 ORDER BY place`
    )
    .bind(slug, seed, kind, BOARD_SIZE, player)
    .all<BoardRow>();
  return rows.results;
}

/** Compares a result with everyone else's best. The player's own posts do not count against them. */
export async function findPlacing(
  db: D1DatabaseLike,
  slug: string,
  seed: string,
  kind: ChallengeKind,
  value: number,
  player: string
): Promise<Placing> {
  const isTime = kind === 'time';
  const next = await db
    .prepare(
      `WITH ${BEST_PER_PLAYER(bestFirst(kind))}
       SELECT handle, value, COUNT(*) OVER () AS ahead FROM best
       WHERE attempt = 1 AND lower(handle) <> ?4 AND value ${isTime ? '<=' : '>='} ?5
       ORDER BY value ${isTime ? 'DESC' : 'ASC'}, created_at DESC LIMIT 1`
    )
    .bind(slug, seed, kind, player, value)
    .first<{ handle: string; value: number; ahead: number }>();
  if (!next) return { place: 1, ahead: null };
  return { place: next.ahead + 1, ahead: { handle: next.handle, by: Math.abs(next.value - value) } };
}
