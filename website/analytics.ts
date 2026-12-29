import { isPlatform } from './gameLinks';
import type { D1DatabaseLike } from './registry';
import { CLAY_API_ORIGIN } from './clayTaste';
import { renderAnalyticsDashboardHtml } from './analyticsPage';
import { searchConsoleReport } from './searchConsole';

export const ANALYTICS_AREAS = [
  'Home',
  'Games',
  'GamePage',
  'Search',
  'ClayTaste',
  'EarlyAccess',
  'Download',
  'Publish',
  'CategoryHub',
  'PortalLaunch',
] as const;

export const ANALYTICS_SOURCES = [
  'Direct',
  'Google',
  'GitHub',
  'X',
  'Reddit',
  'Hacker News',
  'YouTube',
  'Discord',
  'Instagram',
  'Clay',
  'Friend invite',
  'ChatGPT',
  'Perplexity',
  'Claude',
  'Gemini',
  'Copilot',
  'Other',
] as const;

export const ANALYTICS_EVENT_KINDS = new Set([
  'game_view',
  'portal_launch',
  'browser_play',
  'platform_open',
  'goal_done',
  'clay_remix',
  'copy_link',
  'search',
  'download',
  'early_access_unlock',
  'clay_signin',
  'game_publish',
  'waitlist',
  'x_share',
  'challenge_post',
  'challenge_open',
  'search_pick',
  'play_end',
  'play_load',
  'play_fail',
  'app_open',
  'app_play',
]);

/** Longest play session we record. Anything above this is an abandoned tab. */
const MAX_PLAY_SECONDS = 4 * 3600;
/** Load times are in milliseconds and capped at two minutes. */
const MAX_LOAD_MS = 120_000;

/**
 * Search text is only useful for finding games, so anything that looks like an email address,
 * link, phone number or handle is dropped before it is stored.
 */
export function cleanSearchText(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 64);
  if (/@|:\/\/|www\./.test(text)) return '';
  if (/\d(?:[\s().+-]*\d){6,}/.test(text)) return '';
  return text;
}

export const AUTOMATED_AGENT_RE =
  /headless|phantomjs|playwright|puppeteer|lighthouse|bot|crawler|spider|facebookexternalhit|preview|curl\/|wget\/|python-|go-http-client|postmanruntime|node-fetch|^node$/i;

const DEFAULT_ADMIN_GITHUB = 'wrong-nebula,heyhaigh';
/** The only GitHub account that may change the game catalog. Viewing analytics does not grant this. */
const CATALOG_OWNER_GITHUB = 'wrong-nebula';
const DEFAULT_SHARE_SECRET = 'capslock-early-access-hmac-v1-capslock.run';
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface AnalyticsEnv {
  REGISTRY_DB?: D1DatabaseLike;
  ANALYTICS_ADMIN_GITHUB?: string;
  INVITE_SECRET?: string;
  CAPSLOCK_SEARCH_CONSOLE?: string;
  CLAY_SEARCH_CONSOLE?: string;
}

type RequestWithCf = Request & {
  cf?: {
    country?: string;
  };
};

function jsonResp(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function classifyDevice(ua: string): 'desktop' | 'mobile' | 'tablet' | 'other' {
  if (!ua) return 'other';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) return 'mobile';
  if (/macintosh|windows|linux|cros|x11/i.test(ua)) return 'desktop';
  return 'other';
}

function extractCountry(request: Request): string {
  const cfCountry = (request as RequestWithCf).cf?.country;
  if (typeof cfCountry === 'string' && /^[A-Z]{2}$/.test(cfCountry)) return cfCountry;
  const hdr = request.headers.get('cf-ipcountry');
  if (hdr && /^[A-Z]{2}$/.test(hdr)) return hdr;
  return '';
}

function hasOptOut(request: Request): boolean {
  return request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1';
}

function isAutomatedRequest(request: Request): boolean {
  const ua = request.headers.get('user-agent') || '';
  if (!ua) return true;
  return AUTOMATED_AGENT_RE.test(ua);
}

function parseAllowedGithubLogins(env: AnalyticsEnv): Set<string> {
  const raw = env.ANALYTICS_ADMIN_GITHUB || DEFAULT_ADMIN_GITHUB;
  return new Set(
    raw
      .split(/[\s,]+/)
      .map((s) => s.trim().toLowerCase().replace(/^@/, ''))
      .filter(Boolean)
  );
}

function extractGithubLogin(user: {
  githubUrl?: string;
  githubSuggestion?: { login?: string } | null;
}): string | null {
  // Strictly require GitHub OAuth identity (githubUrl is only populated on Clay when auth_identities.provider = 'github')
  if (!user.githubUrl || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/?$/i.test(user.githubUrl.trim())) {
    return null;
  }
  const fromSuggestion = user.githubSuggestion?.login?.trim();
  if (fromSuggestion && /^[A-Za-z0-9_.-]+$/.test(fromSuggestion)) {
    return fromSuggestion.toLowerCase();
  }
  const fromUrl = user.githubUrl.trim().replace(/\/+$/, '').split('/').pop();
  return fromUrl && /^[A-Za-z0-9_.-]+$/.test(fromUrl) ? fromUrl.toLowerCase() : null;
}

async function verifyClayAnalyticsOwner(bearer: string): Promise<boolean> {
  try {
    const resp = await fetch(`${CLAY_API_ORIGIN}/analytics/data/launch`, {
      headers: {
        authorization: `Bearer ${bearer}`,
        'user-agent': 'CAPSLOCK-Analytics/1.0 (+https://capslock.run)',
      },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function createShareToken(secret: string): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = Date.now() + HOUR_MS;
  const nonce = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const payload = `${expiresAt}.${nonce}`;
  const sig = (await hmacHex(secret, `analytics-share:${payload}`)).slice(0, 24);
  return { token: `${payload}.${sig}`, expiresAt };
}

async function verifyShareToken(
  secret: string,
  token: string
): Promise<{ valid: boolean; expiresAt: number }> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return { valid: false, expiresAt: 0 };
  const [expStr, nonce, sig] = parts;
  const expiresAt = Number(expStr);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    return { valid: false, expiresAt: 0 };
  }
  if (!/^[a-f0-9]{12}$/i.test(nonce) || !/^[a-f0-9]{24}$/i.test(sig)) {
    return { valid: false, expiresAt: 0 };
  }
  const expected = (await hmacHex(secret, `analytics-share:${expStr}.${nonce}`)).slice(0, 24);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  }
  return { valid: diff === 0, expiresAt };
}

export type AnalyticsAuthResult =
  | {
      ok: true;
      mode: 'admin';
      githubLogin: string;
      handle: string;
      canShare: true;
      ownsCatalog: boolean;
    }
  | {
      ok: true;
      mode: 'share';
      expiresAt: number;
      canShare: false;
    }
  | {
      ok: false;
      status: 401 | 403;
      error: string;
      signedInAs?: string;
    };

export async function verifyAnalyticsAccess(
  request: Request,
  env: AnalyticsEnv,
  allowShare = true
): Promise<AnalyticsAuthResult> {
  const url = new URL(request.url);
  const shareSecret = env.INVITE_SECRET || DEFAULT_SHARE_SECRET;

  if (allowShare) {
    const shareParam =
      request.headers.get('x-analytics-share') || url.searchParams.get('share') || '';
    if (shareParam) {
      const check = await verifyShareToken(shareSecret, shareParam);
      if (check.valid) {
        return { ok: true, mode: 'share', expiresAt: check.expiresAt, canShare: false };
      }
      return {
        ok: false,
        status: 401,
        error: 'This analytics share link has expired or is invalid.',
      };
    }
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) {
    return {
      ok: false,
      status: 401,
      error: 'Connect your GitHub account to view CAPSLOCK analytics.',
    };
  }

  try {
    const meResp = await fetch(`${CLAY_API_ORIGIN}/api/v1/auth/me`, {
      headers: {
        authorization: `Bearer ${bearer}`,
        'user-agent': 'CAPSLOCK-Analytics/1.0 (+https://capslock.run)',
      },
    });
    if (!meResp.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Session expired. Connect with GitHub again.',
      };
    }
    const meData = (await meResp.json()) as {
      user?: {
        id?: string;
        handle?: string;
        githubUrl?: string;
        githubSuggestion?: { login?: string } | null;
      };
    };
    const user = meData.user;
    if (!user) {
      return { ok: false, status: 401, error: 'Invalid session.' };
    }
    const ghLogin = extractGithubLogin(user);
    const allowed = parseAllowedGithubLogins(env);
    if (ghLogin && allowed.has(ghLogin)) {
      return {
        ok: true,
        mode: 'admin',
        githubLogin: ghLogin,
        handle: user.handle || ghLogin,
        canShare: true,
        ownsCatalog: ghLogin === CATALOG_OWNER_GITHUB,
      };
    }

    // Fallback: verify against clay.now/analytics owner & GitHub contributor gate directly
    if (await verifyClayAnalyticsOwner(bearer)) {
      return {
        ok: true,
        mode: 'admin',
        githubLogin: ghLogin || user.handle || 'owner',
        handle: user.handle || ghLogin || 'owner',
        canShare: true,
        ownsCatalog: false,
      };
    }

    if (!ghLogin) {
      return {
        ok: false,
        status: 403,
        error: 'GitHub sign-in is required for analytics access.',
        signedInAs: user.handle ? `@${user.handle}` : undefined,
      };
    }
    return {
      ok: false,
      status: 403,
      error: `GitHub account @${ghLogin} does not have analytics access.`,
      signedInAs: `@${ghLogin}`,
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Could not verify GitHub session right now.',
    };
  }
}

/** True only for the catalog owner, signed in through GitHub. Share links never qualify. */
export async function isCatalogOwner(request: Request, env: AnalyticsEnv): Promise<boolean> {
  const auth = await verifyAnalyticsAccess(request, env, false);
  return auth.ok && auth.mode === 'admin' && auth.ownsCatalog;
}

export async function recordTrafficHit(
  env: AnalyticsEnv,
  request: Request
): Promise<void> {
  if (!env.REGISTRY_DB) return;
  try {
    const bucketHour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
    const isBot = isAutomatedRequest(request) ? 1 : 0;
    await env.REGISTRY_DB.prepare(
      `INSERT INTO analytics_traffic_buckets (bucket_hour, is_bot, requests)
       VALUES (?, ?, 1)
       ON CONFLICT(bucket_hour, is_bot) DO UPDATE SET requests = requests + 1`
    )
      .bind(bucketHour, isBot)
      .run();
  } catch {
    // non-fatal
  }
}

export async function recordServerAnalyticsEvent(
  env: AnalyticsEnv,
  request: Request,
  kind: string,
  target: string,
  meta = '',
  /** `visitor` is the random id from the site's own script. `fromInstaller` lets our curl-based installer count. */
  { visitor = '', fromInstaller = false }: { visitor?: string; fromInstaller?: boolean } = {}
): Promise<void> {
  if (!env.REGISTRY_DB || !ANALYTICS_EVENT_KINDS.has(kind)) return;
  if (hasOptOut(request) || (!fromInstaller && isAutomatedRequest(request))) return;
  try {
    const host = new URL(request.url).hostname.toLowerCase().replace(/^www\./, '');
    const visitorKey = /^[\w-]{8,80}$/.test(visitor) ? await sha256Hex(`${host}:v:${visitor}`) : '';
    const now = Date.now();
    const day = Math.floor(now / DAY_MS);
    const cleanTarget = target.trim().toLowerCase().slice(0, 80);
    if (!cleanTarget) return;
    const country = extractCountry(request);
    const device = classifyDevice(request.headers.get('user-agent') || '');
    await env.REGISTRY_DB.prepare(
      `INSERT INTO analytics_events (ts, day, kind, target, meta, visitor_key, country, device)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(now, day, kind, cleanTarget, meta.slice(0, 80), visitorKey, country, device)
      .run();
  } catch {
    // non-fatal
  }
}

function getRangeBounds(range: string): {
  range: 'today' | '7d' | '30d';
  startMs: number;
  endMs: number;
  hourly: boolean;
} {
  const now = Date.now();
  const todayStart = Math.floor(now / DAY_MS) * DAY_MS;
  if (range === 'today' || range === '24h') {
    return { range: 'today', startMs: todayStart, endMs: now, hourly: true };
  }
  if (range === '30d') {
    return { range: '30d', startMs: todayStart - 29 * DAY_MS, endMs: now, hourly: false };
  }
  return { range: '7d', startMs: todayStart - 6 * DAY_MS, endMs: now, hourly: false };
}

async function buildAnalyticsReport(env: AnalyticsEnv, rangeParam: string) {
  const { range, startMs, endMs, hourly } = getRangeBounds(rangeParam);
  const db = env.REGISTRY_DB!;

  const bucketExpr = hourly
    ? `CAST(started_at / ${HOUR_MS} AS INTEGER) * ${HOUR_MS}`
    : `CAST(started_at / ${DAY_MS} AS INTEGER) * ${DAY_MS}`;
  const trafficBucketExpr = hourly
    ? `bucket_hour`
    : `CAST(bucket_hour / ${DAY_MS} AS INTEGER) * ${DAY_MS}`;

  const [
    summaryRow,
    returningRow,
    seriesRows,
    trafficTotalsRows,
    trafficSeriesRows,
    sourceRows,
    countryRows,
    deviceRows,
    featureRows,
    topViewedRows,
    topLaunchRows,
    topPlayRows,
    topRemixRows,
    topSearchRows,
    downloadRows,
    unlockRows,
    actionCountsRows,
    catalogRow,
    platformRows,
    embedCountRow,
    ghostCountRow,
    playRows,
    missedSearchRows,
    playerRow,
    playLengthRow,
    visitRows,
    nextDayRow,
    loadRows,
    loadTotalsRow,
    growthRows,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT
           COUNT(*) AS sessions,
           COUNT(DISTINCT visitor_key) AS visitors,
           COALESCE(SUM(pageviews), 0) AS pageviews,
           COALESCE(AVG(seconds), 0) AS avg_seconds,
           COALESCE(SUM(error), 0) AS error_sessions,
           COALESCE(SUM(crash), 0) AS crash_sessions,
           COALESCE(SUM(converted), 0) AS conversions
         FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ?`
      )
      .bind(startMs, endMs)
      .first<{
        sessions: number;
        visitors: number;
        pageviews: number;
        avg_seconds: number;
        error_sessions: number;
        crash_sessions: number;
        conversions: number;
      }>(),
    db
      .prepare(
        `SELECT COUNT(DISTINCT s.visitor_key) AS returning_visitors
         FROM analytics_sessions s
         WHERE s.started_at >= ? AND s.started_at <= ?
           AND EXISTS (
             SELECT 1 FROM analytics_sessions prev
             WHERE prev.visitor_key = s.visitor_key
               AND CAST(prev.started_at / ${DAY_MS} AS INTEGER) < CAST(s.started_at / ${DAY_MS} AS INTEGER)
           )`
      )
      .bind(startMs, endMs)
      .first<{ returning_visitors: number }>(),
    db
      .prepare(
        `SELECT ${bucketExpr} AS bucket,
                COUNT(DISTINCT visitor_key) AS visitors,
                COUNT(*) AS sessions,
                COALESCE(SUM(pageviews), 0) AS pageviews
         FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ?
         GROUP BY bucket
         ORDER BY bucket ASC`
      )
      .bind(startMs, endMs)
      .all<{ bucket: number; visitors: number; sessions: number; pageviews: number }>(),
    db
      .prepare(
        `SELECT is_bot, COALESCE(SUM(requests), 0) AS requests
         FROM analytics_traffic_buckets
         WHERE bucket_hour >= ? AND bucket_hour <= ?
         GROUP BY is_bot`
      )
      .bind(Math.floor(startMs / HOUR_MS) * HOUR_MS, endMs)
      .all<{ is_bot: number; requests: number }>(),
    db
      .prepare(
        `SELECT ${trafficBucketExpr} AS bucket, is_bot, COALESCE(SUM(requests), 0) AS requests
         FROM analytics_traffic_buckets
         WHERE bucket_hour >= ? AND bucket_hour <= ?
         GROUP BY bucket, is_bot
         ORDER BY bucket ASC`
      )
      .bind(Math.floor(startMs / HOUR_MS) * HOUR_MS, endMs)
      .all<{ bucket: number; is_bot: number; requests: number }>(),
    db
      .prepare(
        `SELECT source AS label, COUNT(DISTINCT visitor_key) AS visitors, COUNT(*) AS value
         FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ?
         GROUP BY source
         ORDER BY value DESC
         LIMIT 16`
      )
      .bind(startMs, endMs)
      .all<{ label: string; visitors: number; value: number }>(),
    db
      .prepare(
        `SELECT CASE WHEN country = '' THEN 'Unknown' ELSE country END AS label,
                COUNT(DISTINCT visitor_key) AS value
         FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ?
         GROUP BY label
         ORDER BY value DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT device AS label, COUNT(DISTINCT visitor_key) AS value
         FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ?
         GROUP BY device
         ORDER BY value DESC`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT features FROM analytics_sessions
         WHERE started_at >= ? AND started_at <= ? AND features > 0`
      )
      .bind(startMs, endMs)
      .all<{ features: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value, COUNT(DISTINCT NULLIF(visitor_key, '')) AS visitors
         FROM analytics_events
         WHERE kind = 'game_view' AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number; visitors: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'portal_launch' AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC
         LIMIT 10`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'browser_play' AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC
         LIMIT 10`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'clay_remix' AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC
         LIMIT 8`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT CASE WHEN kind = 'search' THEN target ELSE meta END AS label,
                SUM(kind = 'search') AS value,
                SUM(kind = 'search_pick') AS picks
         FROM analytics_events
         WHERE kind IN ('search', 'search_pick') AND ts >= ? AND ts <= ?
         GROUP BY 1
         HAVING SUM(kind = 'search') > 0
         ORDER BY SUM(kind = 'search') DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number; picks: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'download' AND target NOT IN ('install.sh', 'install.ps1') AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC
         LIMIT 10`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'early_access_unlock' AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY value DESC`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT kind, COUNT(*) AS value
         FROM analytics_events
         WHERE ts >= ? AND ts <= ?
         GROUP BY kind`
      )
      .bind(startMs, endMs)
      .all<{ kind: string; value: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS total FROM games WHERE visibility = 'public' AND removed_at IS NULL`)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT
           CASE
             WHEN source_kind = 'clay' THEN 'Clay'
             WHEN source_kind = 'bundle' THEN 'Hosted'
             WHEN LOWER(play_url) LIKE '%spawn.co%' THEN 'Spawn'
             WHEN LOWER(play_url) LIKE '%itch.io%' THEN 'itch.io'
             ELSE 'Web'
           END AS label,
           COUNT(*) AS value
         FROM games
         WHERE visibility = 'public' AND removed_at IS NULL
         GROUP BY label
         ORDER BY value DESC`
      )
      .all<{ label: string; value: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS total FROM game_embeddings`)
      .first<{ total: number }>()
      .catch(() => ({ total: 0 })),
    db
      .prepare(`SELECT COUNT(*) AS total FROM ghosts`)
      .first<{ total: number }>()
      .catch(() => ({ total: 0 })),
    // Every play, website and app together, with the average length where we could measure it.
    db
      .prepare(
        `SELECT target AS label,
                SUM(kind != 'play_end') AS value,
                SUM(kind = 'app_play') AS appPlays,
                COUNT(DISTINCT CASE WHEN kind != 'play_end' THEN NULLIF(visitor_key, '') END) AS players,
                ROUND(AVG(CASE WHEN kind = 'play_end' AND value >= 3 AND meta != 'unloaded' THEN value END)) AS avgSeconds
         FROM analytics_events
         WHERE kind IN ('browser_play', 'app_play', 'play_end') AND ts >= ? AND ts <= ?
         GROUP BY target
         HAVING SUM(kind != 'play_end') > 0
         ORDER BY SUM(kind != 'play_end') DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number; appPlays: number; players: number; avgSeconds: number | null }>(),
    // Searches whose words matched no title, tag or description: games people want that we lack.
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS value
         FROM analytics_events
         WHERE kind = 'search' AND value = 0 AND ts >= ? AND ts <= ?
         GROUP BY target
         ORDER BY COUNT(*) DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; value: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS players, COALESCE(SUM(days > 1), 0) AS repeatPlayers
         FROM (
           SELECT visitor_key, COUNT(DISTINCT day) AS days
           FROM analytics_events
           WHERE kind = 'browser_play' AND visitor_key != '' AND ts >= ? AND ts <= ?
           GROUP BY visitor_key
         )`
      )
      .bind(startMs, endMs)
      .first<{ players: number; repeatPlayers: number }>(),
    db
      .prepare(
        `SELECT ROUND(AVG(value)) AS avgSeconds, COUNT(*) AS measured
         FROM analytics_events
         WHERE kind = 'play_end' AND value >= 3 AND meta != 'unloaded' AND ts >= ? AND ts <= ?`
      )
      .bind(startMs, endMs)
      .first<{ avgSeconds: number | null; measured: number }>(),
    // Visits to a game page (one per person, game and day) and how many led to a play on the site.
    db
      .prepare(
        `SELECT target AS label, COUNT(*) AS visits, SUM(played) AS played
         FROM (
           SELECT target, MAX(kind = 'game_view') AS viewed, MAX(kind = 'browser_play') AS played
           FROM analytics_events
           WHERE kind IN ('game_view', 'browser_play') AND surface = 'web' AND visitor_key != ''
             AND ts >= ? AND ts <= ?
           GROUP BY target, visitor_key, day
         )
         WHERE viewed = 1
         GROUP BY target`
      )
      .bind(startMs, endMs)
      .all<{ label: string; visits: number; played: number }>(),
    // Next-day return: people whose first play was in this range, and who played again the day after.
    // Yesterday's and today's new players are left out because their next day is not over yet.
    // App plays are left out because the app never sends a lasting id.
    db
      .prepare(
        `SELECT COUNT(*) AS newPlayers, COALESCE(SUM(EXISTS (
             SELECT 1 FROM analytics_events again
             WHERE again.kind = 'browser_play' AND again.visitor_key = firsts.visitor_key
               AND again.day = firsts.first_day + 1
           )), 0) AS cameBack
         FROM (
           SELECT visitor_key, MIN(day) AS first_day
           FROM analytics_events
           WHERE kind = 'browser_play' AND visitor_key != ''
           GROUP BY visitor_key
         ) firsts
         WHERE first_day >= ? AND first_day <= ?`
      )
      .bind(Math.floor(startMs / DAY_MS), Math.floor(endMs / DAY_MS) - 2)
      .first<{ newPlayers: number; cameBack: number }>(),
    // Per game: typical (median) load time, failed starts, and people who left right after it loaded.
    db
      .prepare(
        `WITH e AS (
           SELECT target, kind, meta, value,
                  ROW_NUMBER() OVER (PARTITION BY target, kind ORDER BY value) AS rn,
                  COUNT(*) OVER (PARTITION BY target, kind) AS n
           FROM analytics_events
           WHERE kind IN ('play_load', 'play_fail', 'play_end') AND surface = 'web' AND value IS NOT NULL
             AND ts >= ? AND ts <= ?
         )
         SELECT target AS label,
                SUM(kind = 'play_load') AS loads,
                SUM(kind = 'play_fail') AS fails,
                SUM(kind = 'play_end' AND meta = 'inline' AND value < 10) AS quickExits,
                MAX(CASE WHEN kind = 'play_load' AND rn = (n + 1) / 2 THEN value END) AS medianMs
         FROM e
         GROUP BY target
         HAVING SUM(kind IN ('play_load', 'play_fail')) > 0
         ORDER BY SUM(kind = 'play_fail') DESC,
                  SUM(kind = 'play_end' AND meta = 'inline' AND value < 10) DESC,
                  MAX(CASE WHEN kind = 'play_load' AND rn = (n + 1) / 2 THEN value END) DESC
         LIMIT 12`
      )
      .bind(startMs, endMs)
      .all<{ label: string; loads: number; fails: number; quickExits: number; medianMs: number | null }>(),
    db
      .prepare(
        `WITH e AS (
           SELECT kind, value,
                  ROW_NUMBER() OVER (PARTITION BY kind ORDER BY value) AS rn,
                  COUNT(*) OVER (PARTITION BY kind) AS n
           FROM analytics_events
           WHERE kind IN ('play_load', 'play_fail') AND surface = 'web' AND value IS NOT NULL
             AND ts >= ? AND ts <= ?
         )
         SELECT COALESCE(SUM(kind = 'play_load'), 0) AS loads,
                COALESCE(SUM(kind = 'play_fail'), 0) AS fails,
                MAX(CASE WHEN kind = 'play_load' AND rn = (n + 1) / 2 THEN value END) AS medianMs
         FROM e`
      )
      .bind(startMs, endMs)
      .first<{ loads: number; fails: number; medianMs: number | null }>(),
    // Downloads, X shares and unlocks, in this range and since the start.
    // A row without a visitor id (older rows, terminal installs) counts as one person.
    // Older rows for the install scripts are left out: fetching a script is not a download.
    db
      .prepare(
        `WITH e AS (
           SELECT CASE WHEN kind = 'early_access_unlock' THEN target ELSE kind END AS action,
                  COALESCE(NULLIF(visitor_key, ''), '#' || id) AS person,
                  ts >= ? AND ts <= ? AS recent
           FROM analytics_events
           WHERE kind IN ('download', 'x_share', 'early_access_unlock')
             AND target NOT IN ('install.sh', 'install.ps1')
         )
         SELECT action,
                SUM(recent) AS times,
                COUNT(DISTINCT CASE WHEN recent THEN person END) AS people,
                COUNT(DISTINCT person) AS peopleEver
         FROM e
         GROUP BY action`
      )
      .bind(startMs, endMs)
      .all<{ action: string; times: number; people: number; peopleEver: number }>(),
  ]);

  const growth = (action: string) => {
    const row = growthRows.results.find((r) => r.action === action);
    return { times: row?.times || 0, people: row?.people || 0, peopleEver: row?.peopleEver || 0 };
  };

  // Compute area bitmask counts
  const areaCounts = ANALYTICS_AREAS.map((label, idx) => {
    const bit = 1 << idx;
    let value = 0;
    for (const row of featureRows.results) {
      if ((row.features & bit) !== 0) value++;
    }
    return { label, value };
  }).sort((a, b) => b.value - a.value);

  // Build complete continuous time-series buckets (no gaps!)
  const stepMs = hourly ? HOUR_MS : DAY_MS;
  const sessionMap = new Map(seriesRows.results.map((r) => [r.bucket, r]));
  const humanReqMap = new Map<number, number>();
  const botReqMap = new Map<number, number>();
  for (const r of trafficSeriesRows.results) {
    if (r.is_bot === 1) botReqMap.set(r.bucket, (botReqMap.get(r.bucket) || 0) + r.requests);
    else humanReqMap.set(r.bucket, (humanReqMap.get(r.bucket) || 0) + r.requests);
  }

  const series: Array<{
    ts: number;
    visitors: number;
    sessions: number;
    pageviews: number;
    humanRequests: number;
    automatedRequests: number;
  }> = [];
  const alignedEnd = Math.floor(endMs / stepMs) * stepMs;
  for (let t = startMs; t <= alignedEnd; t += stepMs) {
    const s = sessionMap.get(t);
    series.push({
      ts: t,
      visitors: s?.visitors || 0,
      sessions: s?.sessions || 0,
      pageviews: s?.pageviews || 0,
      humanRequests: humanReqMap.get(t) || 0,
      automatedRequests: botReqMap.get(t) || 0,
    });
  }

  let humanRequests = 0;
  let automatedRequests = 0;
  for (const r of trafficTotalsRows.results) {
    if (r.is_bot === 1) automatedRequests += r.requests;
    else humanRequests += r.requests;
  }

  const actionsMap: Record<string, number> = {};
  for (const r of actionCountsRows.results) actionsMap[r.kind] = r.value;

  const visitsByGame = new Map(visitRows.results.map((r) => [r.label, r]));
  const visits = visitRows.results.reduce((sum, r) => sum + r.visits, 0);
  const visitsPlayed = visitRows.results.reduce((sum, r) => sum + r.played, 0);

  const sessions = summaryRow?.sessions || 0;
  const visitors = summaryRow?.visitors || 0;
  const conversions = summaryRow?.conversions || 0;

  return {
    range,
    hourly,
    start: new Date(startMs).toISOString(),
    updated: new Date(endMs).toISOString(),
    audience: {
      visitors,
      returningVisitors: returningRow?.returning_visitors || 0,
      sessions,
      pageviews: summaryRow?.pageviews || 0,
      avgSeconds: Math.round(summaryRow?.avg_seconds || 0),
      conversions,
      conversionRate: sessions > 0 ? Math.round((conversions / sessions) * 1000) / 10 : 0,
      errorSessions: summaryRow?.error_sessions || 0,
      crashSessions: summaryRow?.crash_sessions || 0,
    },
    traffic: {
      humanRequests,
      automatedRequests,
      totalRequests: humanRequests + automatedRequests,
    },
    series,
    sources: sourceRows.results,
    countries: countryRows.results,
    devices: deviceRows.results,
    areas: areaCounts,
    games: {
      topViewed: topViewedRows.results.map((r) => ({
        ...r,
        visits: visitsByGame.get(r.label)?.visits || 0,
        visitsPlayed: visitsByGame.get(r.label)?.played || 0,
      })),
      topPortalLaunches: topLaunchRows.results,
      topBrowserPlays: topPlayRows.results,
      topRemixes: topRemixRows.results,
      topPlays: playRows.results,
      loading: loadRows.results,
    },
    plays: {
      total: (actionsMap.browser_play || 0) + (actionsMap.app_play || 0),
      web: actionsMap.browser_play || 0,
      app: actionsMap.app_play || 0,
      players: playerRow?.players || 0,
      repeatPlayers: playerRow?.repeatPlayers || 0,
      avgSeconds: playLengthRow?.avgSeconds || 0,
      measured: playLengthRow?.measured || 0,
      appOpens: actionsMap.app_open || 0,
      searchPicks: actionsMap.search_pick || 0,
      visits,
      visitsPlayed,
      newPlayers: nextDayRow?.newPlayers || 0,
      cameBackNextDay: nextDayRow?.cameBack || 0,
      loads: loadTotalsRow?.loads || 0,
      failedStarts: loadTotalsRow?.fails || 0,
      medianLoadMs: loadTotalsRow?.medianMs ?? null,
    },
    searches: topSearchRows.results,
    missedSearches: missedSearchRows.results,
    growth: {
      downloads: growth('download'),
      xPosts: growth('x-post'),
      xShares: growth('x_share'),
      invites: growth('invite'),
    },
    acquisition: {
      downloads: downloadRows.results,
      unlocks: unlockRows.results,
      totals: {
        downloads: actionsMap.download || 0,
        unlocks: actionsMap.early_access_unlock || 0,
        claySignins: actionsMap.clay_signin || 0,
        portalLaunches: actionsMap.portal_launch || 0,
        browserPlays: actionsMap.browser_play || 0,
        remixes: actionsMap.clay_remix || 0,
        searches: actionsMap.search || 0,
        publishes: actionsMap.game_publish || 0,
        waitlist: actionsMap.waitlist || 0,
        challengePosts: actionsMap.challenge_post || 0,
        challengeOpens: actionsMap.challenge_open || 0,
      },
    },
    catalog: {
      publicGames: catalogRow?.total || 0,
      embeddedVectors: embedCountRow?.total || 0,
      ghostRuns: ghostCountRow?.total || 0,
      byPlatform: platformRows.results,
    },
  };
}

export async function handleAnalyticsRoutes(
  request: Request,
  env: AnalyticsEnv
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  // 1. Private Dashboard Page (/analytics)
  if ((path === '/analytics' || path === '/analytics/') && request.method === 'GET') {
    return new Response(renderAnalyticsDashboardHtml(url.origin), {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
      },
    });
  }

  // 2. Session Beacon Ingest (mirrors clay.now/api/v1/project-analytics/session)
  if (path === '/api/v1/analytics/session' && request.method === 'POST') {
    if (!env.REGISTRY_DB || hasOptOut(request)) return new Response(null, { status: 204 });
    if (isAutomatedRequest(request)) {
      await recordTrafficHit(env, request);
      return new Response(null, { status: 204 });
    }
    try {
      const body = (await request.json()) as {
        session?: string;
        visitor?: string;
        source?: string;
        seconds?: number;
        pageviews?: number;
        features?: number;
        error?: boolean;
        crash?: boolean;
        converted?: boolean;
      };
      const rawSession = typeof body.session === 'string' ? body.session.trim() : '';
      const rawVisitor = typeof body.visitor === 'string' ? body.visitor.trim() : '';
      if (rawSession.length < 8 || rawSession.length > 80 || rawVisitor.length < 8 || rawVisitor.length > 80) {
        return new Response(null, { status: 204 });
      }
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const [sessionKey, visitorKey] = await Promise.all([
        sha256Hex(`${host}:s:${rawSession}`),
        sha256Hex(`${host}:v:${rawVisitor}`),
      ]);
      const source = (ANALYTICS_SOURCES as readonly string[]).includes(body.source || '')
        ? (body.source as string)
        : 'Direct';
      const seconds = Math.max(0, Math.min(86400, Math.floor(Number(body.seconds) || 0)));
      const pageviews = Math.max(1, Math.min(500, Math.floor(Number(body.pageviews) || 1)));
      const maxMask = (1 << ANALYTICS_AREAS.length) - 1;
      const features = (Number(body.features) || 0) & maxMask;
      const error = body.error ? 1 : 0;
      const crash = body.crash ? 1 : 0;
      const converted = body.converted ? 1 : 0;
      const country = extractCountry(request);
      const device = classifyDevice(request.headers.get('user-agent') || '');
      const now = Date.now();

      await env.REGISTRY_DB.prepare(
        `INSERT INTO analytics_sessions (
           session_key, visitor_key, site, started_at, updated_at,
           source, country, device, features, seconds, pageviews, error, crash, converted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_key) DO UPDATE SET
           updated_at = excluded.updated_at,
           features = analytics_sessions.features | excluded.features,
           seconds = MAX(analytics_sessions.seconds, excluded.seconds),
           pageviews = MAX(analytics_sessions.pageviews, excluded.pageviews),
           error = MAX(analytics_sessions.error, excluded.error),
           crash = MAX(analytics_sessions.crash, excluded.crash),
           converted = MAX(analytics_sessions.converted, excluded.converted)`
      )
        .bind(
          sessionKey,
          visitorKey,
          host,
          now,
          now,
          source,
          country,
          device,
          features,
          seconds,
          pageviews,
          error,
          crash,
          converted
        )
        .run();
    } catch {
      // swallow malformed payloads cleanly
    }
    return new Response(null, { status: 204 });
  }

  // 3. Lightweight Product Event Ingest
  if (path === '/api/v1/analytics/event' && request.method === 'POST') {
    if (!env.REGISTRY_DB || hasOptOut(request) || isAutomatedRequest(request)) {
      return new Response(null, { status: 204 });
    }
    try {
      const body = (await request.json()) as {
        kind?: string;
        target?: string;
        meta?: string;
        visitor?: string;
        surface?: string;
        value?: number;
      };
      const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
      let target = typeof body.target === 'string' ? body.target.trim().toLowerCase().slice(0, 80) : '';
      let meta = typeof body.meta === 'string' ? body.meta.trim().slice(0, 80) : '';
      if (kind === 'search') target = cleanSearchText(target);
      if (kind === 'search_pick') meta = cleanSearchText(meta);
      if (!ANALYTICS_EVENT_KINDS.has(kind) || !target) return new Response(null, { status: 204 });
      if (kind === 'platform_open' && !isPlatform(meta)) return new Response(null, { status: 204 });
      const surface = body.surface === 'app' ? 'app' : 'web';
      const value =
        typeof body.value === 'number' && Number.isFinite(body.value)
          ? Math.max(0, Math.min(kind === 'play_load' || kind === 'play_fail' ? MAX_LOAD_MS : MAX_PLAY_SECONDS, Math.round(body.value)))
          : null;
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const visitorKey =
        typeof body.visitor === 'string' && body.visitor.length >= 8
          ? await sha256Hex(`${host}:v:${body.visitor.trim()}`)
          : '';
      const now = Date.now();
      const day = Math.floor(now / DAY_MS);
      const country = extractCountry(request);
      const device = classifyDevice(request.headers.get('user-agent') || '');

      await env.REGISTRY_DB.prepare(
        `INSERT INTO analytics_events (ts, day, kind, target, meta, visitor_key, country, device, surface, value)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(now, day, kind, target, meta, visitorKey, country, device, surface, value)
        .run();
    } catch {
      // non-fatal
    }
    return new Response(null, { status: 204 });
  }

  // 4. Protected Report API (Owner + heyhaigh via GitHub Connect, or 1-hour share token)
  if (path === '/api/v1/analytics/report' && request.method === 'GET') {
    if (!env.REGISTRY_DB) {
      return jsonResp({ ok: false, error: 'Analytics database not configured.' }, 503);
    }
    const auth = await verifyAnalyticsAccess(request, env, true);
    if (!auth.ok) {
      return jsonResp(
        { ok: false, error: auth.error, signedInAs: auth.signedInAs },
        auth.status
      );
    }
    const range = url.searchParams.get('range') || '7d';
    const report = await buildAnalyticsReport(env, range);
    return jsonResp({
      ok: true,
      viewer:
        auth.mode === 'admin'
          ? { mode: 'admin', githubLogin: auth.githubLogin, handle: auth.handle, canShare: true, ownsCatalog: auth.ownsCatalog }
          : { mode: 'share', expiresAt: auth.expiresAt, canShare: false },
      ...report,
    });
  }

  // 5. Google Search Console API (mirrors clay.now/analytics/data/search)
  if (
    path === '/api/v1/analytics/search' &&
    (request.method === 'GET' || request.method === 'POST')
  ) {
    const auth = await verifyAnalyticsAccess(request, env, true);
    if (!auth.ok) {
      return jsonResp({ ok: false, error: auth.error, signedInAs: auth.signedInAs }, auth.status);
    }
    const secret = (env.CAPSLOCK_SEARCH_CONSOLE || env.CLAY_SEARCH_CONSOLE || '').trim();
    if (!secret) {
      return jsonResp({ ok: true, configured: false });
    }
    try {
      const result = await searchConsoleReport(secret, request, url.searchParams);
      if (!result) return jsonResp({ ok: false, error: 'Invalid Search Console query parameters.' }, 400);
      return jsonResp({ ok: true, configured: true, ...result });
    } catch {
      return jsonResp({ ok: false, configured: true, error: 'Search Console temporarily unavailable.' }, 503);
    }
  }

  // 6. Create 1-Hour Read-Only Share Link (Admin only)
  if (path === '/api/v1/analytics/share' && request.method === 'POST') {
    const auth = await verifyAnalyticsAccess(request, env, false);
    if (!auth.ok) {
      return jsonResp({ ok: false, error: auth.error }, auth.status);
    }
    const shareSecret = env.INVITE_SECRET || DEFAULT_SHARE_SECRET;
    const share = await createShareToken(shareSecret);
    return jsonResp({ ok: true, ...share });
  }

  return null;
}
