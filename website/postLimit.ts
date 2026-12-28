import type { D1DatabaseLike } from './registry';

const MINUTE = 60_000;
const LIMITS = { perTenMinutes: 8, perDay: 60, siteWidePerHour: 600 };

let cachedSalt: { day: string; salt: string } | null = null;

/** IPv6 users control a whole /64, so count that as one poster. */
export function addressBucket(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return full.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, '')).join(':');
}

async function saltForDay(db: D1DatabaseLike, day: string): Promise<string> {
  if (cachedSalt?.day === day) return cachedSalt.salt;
  await db.prepare('INSERT OR IGNORE INTO post_salts (day, salt) VALUES (?, ?)').bind(day, crypto.randomUUID()).run();
  const row = await db.prepare('SELECT salt FROM post_salts WHERE day = ?').bind(day).first<{ salt: string }>();
  if (!row) throw new Error('post salt unavailable');
  await db.prepare('DELETE FROM post_salts WHERE day < ?').bind(day).run();
  await db.prepare('DELETE FROM post_log WHERE created_at < ?').bind(Date.parse(day)).run();
  cachedSalt = { day, salt: row.salt };
  return row.salt;
}

/** Same caller, same key, for one day. Cannot be turned back into an address. */
export async function posterKey(db: D1DatabaseLike, request: Request): Promise<string> {
  const salt = await saltForDay(db, new Date().toISOString().slice(0, 10));
  const address = addressBucket(request.headers.get('cf-connecting-ip') || 'unknown');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${address}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Claims one post for this caller. Counting and recording happen in a single
 * statement, so parallel requests cannot slip past the limit together.
 */
export async function claimPostSlot(db: D1DatabaseLike, request: Request): Promise<boolean> {
  const now = Date.now();
  const key = await posterKey(db, request);

  const claimed = await db
    .prepare(
      `INSERT INTO post_log (poster_key, created_at)
       SELECT ?1, ?2
       WHERE (SELECT COUNT(*) FROM post_log WHERE poster_key = ?1 AND created_at > ?3) < ?4
         AND (SELECT COUNT(*) FROM post_log WHERE poster_key = ?1) < ?5
         AND (SELECT COUNT(*) FROM post_log WHERE created_at > ?6) < ?7
       RETURNING created_at`
    )
    .bind(key, now, now - 10 * MINUTE, LIMITS.perTenMinutes, LIMITS.perDay, now - 60 * MINUTE, LIMITS.siteWidePerHour)
    .first<{ created_at: number }>();
  return claimed !== null;
}
