import '../web-sdk/neon-dash-sim.js';
import type { ChallengeKind } from './challenges';
import { findPlacing, readPlayer } from './dailyBoard';
import type { D1DatabaseLike } from './registry';
import { posterKey } from './postLimit';

/** Works a result out from what the player pressed. Returns null when the presses are impossible. */
interface ReplayGame {
  kind: ChallengeKind;
  replay(seed: string, inputs: number[]): { value: number; durationMs: number } | null;
}

interface NeonDashSim {
  replay(seed: string, jumps: number[]): { score: number; elapsedMs: number } | null;
}
const neonDash = (globalThis as unknown as { NeonDashSim: NeonDashSim }).NeonDashSim;

/**
 * The only games whose results can be posted. A score or time that a browser reports can be
 * made up, so a game belongs here only when the server can play the run again by itself.
 */
const REPLAY_GAMES: Record<string, ReplayGame> = {
  'neon-dash': {
    kind: 'score',
    replay(seed, jumps) {
      const run = neonDash.replay(seed, jumps);
      return run && { value: run.score, durationMs: run.elapsedMs };
    },
  },
};

const DAY = 86_400_000;
const MAX_STARTS_PER_TEN_MINUTES = 200;
const MAX_BODY_BYTES = 65_536;
const MAX_INPUTS = 8_000;
const RUN_ID = /^[0-9a-f]{32}$/;
const FINISH_PATH = /^\/api\/v1\/runs\/([0-9a-f]{32})\/finish$/;

/** Both ends are read on our clock. A run cannot take less time than it lasted. */
const CLOCK_SLACK_MS = 250;
/** Room for the network and slow frames. Slow motion or pausing goes past it. */
const maxOverrunMs = (durationMs: number) => 3_000 + durationMs * 0.02;

/** What a game is ranked by, or null when its results cannot be posted. */
export function resultKind(slug: string): ChallengeKind | null {
  return canPostResults(slug) ? REPLAY_GAMES[slug].kind : null;
}

export function canPostResults(slug: string): boolean {
  return Object.hasOwn(REPLAY_GAMES, slug);
}

/** The server replays these from the day's seed. No other listed game is known to read the seed we send. */
export const usesDailySeed = canPostResults;

export function isRunId(value: unknown): value is string {
  return typeof value === 'string' && RUN_ID.test(value);
}

function reply(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

const fail = (status: number, error: string) => reply({ ok: false, error }, status);

/** Reads a JSON object from our own pages. Other sites cannot use a visitor's browser to call this. */
async function readBody(request: Request, origin: string): Promise<Record<string, unknown> | Response> {
  if (request.headers.get('origin') !== origin) return fail(403, 'Play the game on CAPSLOCK.');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fail(413, 'That request is too large.');
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail(413, 'That request is too large.');
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Falls through to the same answer as a body that is not an object.
  }
  return fail(400, 'That request could not be read.');
}

async function startRun(request: Request, db: D1DatabaseLike, origin: string, today: string): Promise<Response> {
  const body = await readBody(request, origin);
  if (body instanceof Response) return body;
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!canPostResults(slug)) return fail(404, 'Results cannot be posted for this game.');

  // Today's course, or the one a friend was challenged on. Players cannot shop for an easy one.
  let seed = today;
  if (typeof body.seed === 'string' && body.seed !== today) {
    const known = await db
      .prepare('SELECT seed FROM challenges WHERE slug = ? AND seed = ? AND hidden = 0 AND run_id IS NOT NULL LIMIT 1')
      .bind(slug, body.seed.slice(0, 64))
      .first<{ seed: string }>();
    if (known) seed = known.seed;
  }

  const key = await posterKey(db, request);
  await db.prepare('DELETE FROM runs WHERE started_at < ?').bind(Date.now() - DAY).run();
  const id = crypto.randomUUID().replace(/-/g, '');
  const now = Date.now();
  const started = await db
    .prepare(
      `INSERT INTO runs (id, slug, seed, poster_key, started_at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT COUNT(*) FROM runs WHERE poster_key = ?4 AND started_at > ?6) < ?7
       RETURNING id`
    )
    .bind(id, slug, seed, key, now, now - 600_000, MAX_STARTS_PER_TEN_MINUTES)
    .first<{ id: string }>();
  return started ? reply({ ok: true, id, seed }) : fail(429, 'Too many runs. Try again in 10 minutes.');
}

async function finishRun(request: Request, db: D1DatabaseLike, origin: string, today: string, id: string): Promise<Response> {
  const arrivedAt = Date.now();
  const body = await readBody(request, origin);
  if (body instanceof Response) return body;
  const inputs = body.inputs;
  if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS || !inputs.every((n) => Number.isSafeInteger(n) && n >= 0)) {
    return fail(422, 'That run could not be checked.');
  }

  const run = await db
    .prepare('SELECT slug, seed, started_at FROM runs WHERE id = ? AND finished_at IS NULL')
    .bind(id)
    .first<{ slug: string; seed: string; started_at: number }>();
  if (!run || !canPostResults(run.slug)) return fail(409, 'That run is already over.');

  const game = REPLAY_GAMES[run.slug];
  const result = game.replay(run.seed, inputs as number[]);
  const took = arrivedAt - run.started_at;
  const isReal =
    result !== null &&
    took >= result.durationMs - CLOCK_SLACK_MS &&
    took <= result.durationMs + maxOverrunMs(result.durationMs);

  // A run gets one answer, so a rejected one cannot be tried again with other inputs.
  const saved = await db
    .prepare('UPDATE runs SET finished_at = ?, kind = ?, value = ? WHERE id = ? AND finished_at IS NULL RETURNING id')
    .bind(arrivedAt, isReal ? game.kind : null, isReal ? result.value : null, id)
    .first<{ id: string }>();
  if (!saved) return fail(409, 'That run is already over.');
  if (!isReal) {
    const wasSlow = result !== null && took > result.durationMs;
    return fail(422, wasSlow ? 'Paused or slowed down, so it cannot be posted.' : 'That run could not be checked.');
  }
  // Older courses have no place today, and a run still counts when its place cannot be read.
  const placing =
    run.seed === today
      ? await findPlacing(db, run.slug, run.seed, game.kind, result.value, readPlayer(body.player)).catch(() => null)
      : null;
  return reply({ ok: true, id, kind: game.kind, value: result.value, placing });
}

export async function handleRunRoutes(
  request: Request,
  db: D1DatabaseLike | undefined,
  origin: string,
  today: string
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== '/api/v1/runs' && !path.startsWith('/api/v1/runs/')) return null;
  const finishId = FINISH_PATH.exec(path)?.[1];
  if (request.method !== 'POST' || (path !== '/api/v1/runs' && !finishId)) return fail(404, 'Not found.');
  if (!db) return fail(503, 'Runs are unavailable right now.');
  try {
    return finishId ? await finishRun(request, db, origin, today, finishId) : await startRun(request, db, origin, today);
  } catch (err) {
    console.error(JSON.stringify({ event: 'run_error', message: String(err) }));
    return fail(503, 'Runs are unavailable right now.');
  }
}
