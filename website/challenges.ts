import type { D1DatabaseLike } from './registry';
import { checkPlayerName } from './playerName';
import { claimPostSlot } from './postLimit';
import { isRunId } from './runs';

export type ChallengeKind = 'score' | 'time';

export interface Challenge {
  id: string;
  slug: string;
  handle: string;
  kind: ChallengeKind;
  value: number;
  seed: string;
  parent_id: string | null;
  created_at: number;
}

const COLUMNS = 'id, slug, handle, kind, value, seed, parent_id, created_at';
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const ID_LENGTH = 10;
const MAX_BODY_BYTES = 2048;
const RUN_GONE = 'That run was already posted or is too old. Play again to post a new one.';

/** Matches /r/<id> and /r/<id>/card.png. */
export const CHALLENGE_PATH = new RegExp(`^/r/([${ID_ALPHABET}]{${ID_LENGTH}})(/card\\.png)?/?$`);

function newChallengeId(): string {
  let id = '';
  while (id.length < ID_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(ID_LENGTH * 2))) {
      // Reject the tail of the byte range so every character stays equally likely.
      if (byte < 248 && id.length < ID_LENGTH) id += ID_ALPHABET[byte % ID_ALPHABET.length];
    }
  }
  return id;
}

export function formatAmount(kind: ChallengeKind, value: number): string {
  if (kind === 'score') return value.toLocaleString('en-US');
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = ((value % 60_000) / 1000).toFixed(3).replace(/\.?0+$/, '') || '0';
  if (!hours && !minutes) return `${seconds}s`;
  const [whole, fraction] = seconds.split('.');
  const tail = whole.padStart(2, '0') + (fraction ? `.${fraction}` : '');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`;
}

/** "12,400 points" / "1:23.4", for sentences. */
export function describeResult(kind: ChallengeKind, value: number): string {
  if (kind === 'time') return formatAmount(kind, value);
  return `${formatAmount(kind, value)} ${value === 1 ? 'point' : 'points'}`;
}

export function challengeHeadline(c: Pick<Challenge, 'handle' | 'kind' | 'value'>): string {
  return c.kind === 'time'
    ? `@${c.handle} finished in ${formatAmount(c.kind, c.value)}`
    : `@${c.handle} scored ${formatAmount(c.kind, c.value)}`;
}

export async function loadChallenge(db: D1DatabaseLike | undefined, id: string): Promise<Challenge | null> {
  if (!db) return null;
  return db.prepare(`SELECT ${COLUMNS} FROM challenges WHERE id = ? AND hidden = 0 AND run_id IS NOT NULL`).bind(id).first<Challenge>();
}

/** Newest first, one per player. Not ranked, because each day has its own course. */
export async function loadRecentChallenges(db: D1DatabaseLike | undefined, slug: string): Promise<Challenge[]> {
  if (!db) return [];
  try {
    const rows = await db
      .prepare(`SELECT ${COLUMNS} FROM challenges WHERE slug = ? AND hidden = 0 AND run_id IS NOT NULL ORDER BY created_at DESC LIMIT 30`)
      .bind(slug)
      .all<Challenge>();
    const seen = new Set<string>();
    return rows.results
      .filter((c) => {
        const key = c.handle.toLowerCase();
        return seen.has(key) ? false : Boolean(seen.add(key));
      })
      .slice(0, 5);
  } catch {
    return [];
  }
}

function reply(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function fail(status: number, error: string, field?: 'name' | 'run', headers?: Record<string, string>): Response {
  return reply({ ok: false, error, field }, status, headers);
}

function compareToParent(kind: ChallengeKind, value: number, parent: Challenge) {
  const lead = kind === 'time' ? parent.value - value : value - parent.value;
  return {
    outcome: lead > 0 ? ('beat' as const) : lead === 0 ? ('tied' as const) : ('missed' as const),
    margin: formatAmount(kind, Math.abs(lead)),
  };
}

/** Posts a run the server has already checked. The result is read from that run, never from the request. */
export async function createChallenge(
  request: Request,
  db: D1DatabaseLike | undefined,
  origin: string,
  findGame: (slug: string) => Promise<{ slug: string; title: string } | null>
): Promise<Response> {
  if (!db) return fail(503, 'Posting is unavailable right now.');
  // No CORS headers and a strict origin check: other sites cannot post on a visitor's behalf.
  if (request.headers.get('origin') !== origin) return fail(403, 'Post from the game page on CAPSLOCK.');

  let body: Record<string, unknown>;
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fail(413, 'That request is too large.');
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail(413, 'That request is too large.');
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return fail(400, 'That request could not be read.');
  }

  const name = checkPlayerName(body.handle);
  if (!name.ok) return fail(422, name.error, 'name');

  const run = isRunId(body.runId)
    ? await db
        .prepare(
          `SELECT id, slug, seed, kind, value FROM runs
           WHERE id = ? AND value IS NOT NULL AND NOT EXISTS (SELECT 1 FROM challenges WHERE run_id = runs.id)`
        )
        .bind(body.runId)
        .first<{ id: string; slug: string; seed: string; kind: ChallengeKind; value: number }>()
    : null;
  if (!run) return fail(409, RUN_GONE, 'run');
  const { kind, value, seed } = run;

  const game = await findGame(run.slug);
  if (!game) return fail(404, 'That game is no longer listed.');

  let parent: Challenge | null = null;
  if (typeof body.parentId === 'string' && CHALLENGE_PATH.test(`/r/${body.parentId}`)) {
    parent = await loadChallenge(db, body.parentId);
    // Only runs on the same course can be compared.
    if (parent && (parent.slug !== game.slug || parent.seed !== seed || parent.kind !== kind)) parent = null;
  }

  try {
    if (!(await claimPostSlot(db, request))) {
      return fail(429, 'Too many posts from your network. Try again in 10 minutes.', undefined, { 'retry-after': '600' });
    }
    const id = newChallengeId();
    const saved = await db
      .prepare(
        `INSERT INTO challenges (id, slug, handle, kind, value, seed, parent_id, created_at, run_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (run_id) DO NOTHING RETURNING id`
      )
      .bind(id, game.slug, name.name, kind, value, seed, parent?.id ?? null, Date.now(), run.id)
      .first<{ id: string }>();
    if (!saved) return fail(409, RUN_GONE, 'run');

    const url = `${origin}/r/${id}`;
    const result = parent ? compareToParent(kind, value, parent) : null;
    const line =
      parent && result?.outcome === 'beat'
        ? `${describeResult(kind, value)}, beating ${parent.handle} by ${result.margin}`
        : describeResult(kind, value);
    return reply({
      ok: true,
      id,
      url,
      shareText: `${game.title} on CAPSLOCK\n${line}\nCan you beat it? ${url}`,
      postText: `${line} in ${game.title}. Can you beat it?`,
      versus: parent && result ? { handle: parent.handle, ...result } : null,
    });
  } catch (err) {
    console.error(JSON.stringify({ event: 'challenge_post_error', message: String(err) }));
    return fail(503, 'Could not save your run. Please try again.');
  }
}
