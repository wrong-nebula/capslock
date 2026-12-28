import type { D1DatabaseLike } from './registry';

/** Plays per game slug. */
export type PlayCounts = Map<string, number>;

/** Below this, a creator's plays are left out: a handful of plays says nothing about the games. */
export const MIN_SHOWN_PLAYS = 50;

/**
 * Plays started on the website or in the app. One player counts once a day per game, so reloading adds nothing.
 * Plays without a visitor key are left out because repeats cannot be told apart.
 */
export async function fetchPlayCounts(db: D1DatabaseLike | undefined): Promise<PlayCounts> {
  if (!db) return new Map();
  try {
    const { results } = await db
      .prepare(
        `SELECT target, COUNT(DISTINCT visitor_key || ':' || day) AS plays
         FROM analytics_events
         WHERE kind IN ('browser_play', 'app_play') AND visitor_key != ''
         GROUP BY target`
      )
      .all<{ target: string; plays: number }>();
    return new Map(results.map((row) => [row.target, row.plays]));
  } catch {
    return new Map(); // The ranking works without play counts.
  }
}
