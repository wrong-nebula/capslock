import { creatorName } from './creatorProfiles';
import type { Creator } from './creators';
import { platformLabel, type GameLink } from './gameLinks';
import { SHARED_BASE_CSS, escapeHtml } from './playPages';
import type { D1DatabaseLike } from './registry';

const DAY_MS = 86_400_000;
const WEEK = 7;
const MONTH = 30;

export const REPORT_PATH = /^\/report\/([a-f0-9]{64})$/;

/** The address is the only key to a report, so it must not be cached, indexed or passed on to other sites. */
export const REPORT_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'private, no-store',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashToken(token: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

/** Makes a new link and returns its code, which cannot be shown again. An earlier link for this creator stops working. */
export async function createReportLink(db: D1DatabaseLike, creator: Creator): Promise<string> {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await db
    .prepare(
      `INSERT INTO creator_reports (creator, token_hash, created_at) VALUES (?, ?, ?)
       ON CONFLICT(creator) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at`
    )
    .bind(creator.x, await hashToken(token), Date.now())
    .run();
  return token;
}

export async function turnOffReportLink(db: D1DatabaseLike, creator: Creator): Promise<void> {
  await db.prepare('DELETE FROM creator_reports WHERE creator = ?').bind(creator.x).run();
}

/** X handle to the time its link was made, for creators whose link works. */
export async function listReportLinks(db: D1DatabaseLike): Promise<Map<string, number>> {
  const { results } = await db.prepare('SELECT creator, created_at FROM creator_reports').all<{ creator: string; created_at: number }>();
  return new Map(results.map((row) => [row.creator, row.created_at]));
}

/** The X handle a report belongs to, or null when the code is wrong or was turned off. */
export async function findReportOwner(db: D1DatabaseLike, token: string): Promise<string | null> {
  const row = await db.prepare('SELECT creator FROM creator_reports WHERE token_hash = ?').bind(await hashToken(token)).first<{ creator: string }>();
  return row?.creator ?? null;
}

export interface Count {
  week: number;
  month: number;
}

export interface GameStats {
  visits: Count;
  plays: Count;
  /** Visitors who tapped "I did it" on a daily goal. */
  goals: Count;
  /** By platform key. */
  clicks: Map<string, Count>;
}

const none = (): Count => ({ week: 0, month: 0 });

/**
 * Counts for the last 7 and 30 days, today included. One visitor counts once a day for each thing they do, as in
 * `fetchPlayCounts`. Throws when the database fails, because a report full of zeros would be wrong.
 */
export async function fetchGameStats(db: D1DatabaseLike, slugs: string[], now = Date.now()): Promise<Map<string, GameStats>> {
  const today = Math.floor(now / DAY_MS);
  const firstDay = today - MONTH + 1;
  const { results } = await db
    .prepare(
      `SELECT target,
              CASE WHEN kind = 'app_play' THEN 'browser_play' ELSE kind END AS what,
              CASE WHEN kind = 'platform_open' THEN meta ELSE '' END AS platform,
              COUNT(DISTINCT CASE WHEN day >= ? THEN visitor_key || ':' || day END) AS week,
              COUNT(DISTINCT visitor_key || ':' || day) AS month
       FROM analytics_events
       WHERE kind IN ('game_view', 'browser_play', 'app_play', 'platform_open', 'goal_done') AND ts >= ? AND visitor_key != ''
         AND target IN (SELECT value FROM json_each(?))
       GROUP BY 1, 2, 3`
    )
    .bind(today - WEEK + 1, firstDay * DAY_MS, JSON.stringify(slugs.map((slug) => slug.toLowerCase())))
    .all<{ target: string; what: string; platform: string; week: number; month: number }>();

  const stats = new Map(slugs.map((slug) => [slug.toLowerCase(), { visits: none(), plays: none(), goals: none(), clicks: new Map() } as GameStats]));
  for (const { target, what, platform, week, month } of results) {
    const game = stats.get(target);
    if (!game) continue;
    if (what === 'platform_open') game.clicks.set(platform, { week, month });
    else game[what === 'game_view' ? 'visits' : what === 'goal_done' ? 'goals' : 'plays'] = { week, month };
  }
  return stats;
}

/** Day of the first click ever counted, when it is recent enough that the 30-day column is not full yet. */
export async function clicksCountedSince(db: D1DatabaseLike, now = Date.now()): Promise<string | null> {
  const row = await db.prepare(`SELECT MIN(ts) AS first FROM analytics_events WHERE kind = 'platform_open'`).first<{ first: number | null }>();
  if (!row?.first || row.first < (Math.floor(now / DAY_MS) - MONTH + 1) * DAY_MS) return null;
  return new Date(row.first).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
}

export interface ReportGame {
  slug: string;
  title: string;
  links: GameLink[];
  hasGoals: boolean;
  stats: GameStats;
}

function renderGame({ slug, title, links, hasGoals, stats }: ReportGame): string {
  const row = (label: string, { week, month }: Count) =>
    `<tr><th scope="row">${label}</th><td>${week.toLocaleString('en-US')}</td><td>${month.toLocaleString('en-US')}</td></tr>`;
  const shown = links.map((link) => link.platform);
  const removed = [...stats.clicks.keys()].filter((platform) => !shown.includes(platform)).sort();
  const clicks = [
    ...shown.map((platform) => row(escapeHtml(platformLabel(platform)), stats.clicks.get(platform) ?? none())),
    ...removed.map((platform) => row(`${escapeHtml(platformLabel(platform))} <small>link removed</small>`, stats.clicks.get(platform)!)),
  ];
  return `<section class="game" aria-labelledby="g-${escapeHtml(slug)}">
        <h2 id="g-${escapeHtml(slug)}"><a href="/play/${encodeURIComponent(slug)}">${escapeHtml(title)}</a></h2>
        <table>
          <thead><tr><td></td><th scope="col">7 days</th><th scope="col">30 days</th></tr></thead>
          <tbody>
            ${row('Page visits', stats.visits)}
            ${row('Plays on CAPSLOCK', stats.plays)}
            ${hasGoals || stats.goals.month > 0 ? row('Daily goal marked done', stats.goals) : ''}
          </tbody>
          <tbody>
            <tr class="group"><th colspan="3" scope="rowgroup">Clicks to other platforms</th></tr>
            ${clicks.length > 0 ? clicks.join('\n            ') : '<tr><td class="empty" colspan="3">This game has no links to other platforms yet.</td></tr>'}
          </tbody>
        </table>
      </section>`;
}

export function renderReportPageHtml(creator: Creator, games: ReportGame[], clicksSince: string | null): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="#0b0d10" />
  <title>Private creator report | CAPSLOCK</title>
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    ${SHARED_BASE_CSS}
    main { max-width: 680px; margin: 0 auto; padding: 44px max(16px, env(safe-area-inset-left, 0px)) 64px; }
    h1 { margin: 0 0 8px; font-size: clamp(1.7rem, 5vw, 2.2rem); line-height: 1.12; letter-spacing: -0.03em; overflow-wrap: anywhere; }
    .intro, .notes { color: var(--ink-secondary); font-size: 0.94rem; line-height: 1.55; }
    .intro { margin: 0; }
    .game { margin-top: 20px; padding: 18px 20px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
    .game h2 { margin: 0 0 6px; font-size: 1.1rem; letter-spacing: -0.02em; overflow-wrap: anywhere; }
    .game h2 a { color: var(--ink); text-decoration: none; }
    .game h2 a:hover { text-decoration: underline; text-underline-offset: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { padding: 9px 0; text-align: right; font-weight: 500; font-variant-numeric: tabular-nums; }
    td { width: 76px; font-weight: 600; }
    tbody tr { border-top: 1px solid rgba(255, 255, 255, 0.06); }
    tbody th { text-align: left; }
    thead th, .group th, .empty, small { color: var(--ink-secondary); font-size: 0.82rem; font-weight: 500; }
    .group th { padding-top: 18px; }
    .empty { text-align: left; }
    small { margin-left: 6px; }
    .notes { margin: 28px 0 0; padding: 0 0 0 18px; }
    .notes li + li { margin-top: 6px; }
    .notes a { color: var(--ink); }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(creatorName(creator))}’s games on CAPSLOCK</h1>
    <p class="intro">Private report. Anyone who has this link can open it, so share it with care.</p>
    ${games.length > 0 ? games.map(renderGame).join('\n      ') : '<p class="game">None of your games are listed right now.</p>'}
    <ul class="notes">
      <li>Clicks are not plays. We count when someone leaves for another platform, not what they do there.</li>
      <li>Each visitor counts once a day. Days follow UTC, and today is included.</li>
      ${clicksSince ? `<li>Clicks have been counted since ${clicksSince}, so the 30-day column is not full yet.</li>` : ''}
      <li>The real numbers can be higher, because visitors can choose <a href="/privacy">not to be counted</a>.</li>
    </ul>
  </main>
</body>
</html>`;
}
