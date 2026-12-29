import type { D1DatabaseLike } from './registry';

export interface GameLink {
  platform: string;
  url: string;
}

interface Platform {
  label: string;
  /** Every address on these hosts belongs to the platform, so none of them can pass as a creator's own site. */
  host: RegExp;
  /** A page for one game. The platform's home page or a creator's profile does not count. */
  path: RegExp;
  /** The part of the query that picks the game. Everything else is dropped, such as tracking tags. */
  param?: { name: string; value: RegExp };
}

const PLATFORMS: Record<string, Platform> = {
  itch: { label: 'itch.io', host: /^([a-z0-9_-]+\.)?itch\.io$/, path: /^\/[a-z0-9_-]+$/i },
  steam: { label: 'Steam', host: /^store\.steampowered\.com$/, path: /^\/app\/\d+(\/[^/]+)?$/ },
  epic: { label: 'Epic Games', host: /^(store|www)\.epicgames\.com$/, path: /^(\/[a-z]{2}(-[a-z]+)?)?\/p\/[a-z0-9-]+$/i },
  newgrounds: { label: 'Newgrounds', host: /^(www\.)?newgrounds\.com$/, path: /^\/portal\/view\/\d+$/ },
  gamejolt: { label: 'Game Jolt', host: /^(www\.)?gamejolt\.com$/, path: /^\/games\/[^/]+\/\d+$/ },
  crazygames: { label: 'CrazyGames', host: /^(www\.)?crazygames\.com$/, path: /^\/game\/[a-z0-9-]+$/i },
  poki: { label: 'Poki', host: /^(www\.)?poki\.com$/, path: /^\/[a-z]{2}\/g\/[a-z0-9-]+$/i },
  gamepix: { label: 'GamePix', host: /^(www\.)?gamepix\.com$/, path: /^\/play\/[a-z0-9-]+$/i },
  y8: { label: 'Y8', host: /^(www\.)?y8\.com$/, path: /^\/games\/[a-z0-9_-]+$/i },
  playgama: { label: 'Playgama', host: /^(www\.)?playgama\.(com|ai)$/, path: /^\/(game|play)\/[a-z0-9-]+$/i },
  'app-store': { label: 'App Store', host: /^apps\.apple\.com$/, path: /^(\/[a-z]{2})?\/app(\/[^/]+)?\/id\d+$/i },
  'google-play': {
    label: 'Google Play',
    host: /^play\.google\.com$/,
    path: /^\/store\/apps\/details$/,
    param: { name: 'id', value: /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i },
  },
};
const SITE_LABEL = 'Creator’s site';
const MAX_URL_LENGTH = 500;
export const MAX_GAME_LINKS = 8;

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const refuse = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function platformLabel(platform: string): string {
  return Object.hasOwn(PLATFORMS, platform) ? PLATFORMS[platform].label : SITE_LABEL;
}

/** True for every platform a link can have, including "site" for a creator's own website. */
export const isPlatform = (platform: string) => platform === 'site' || Object.hasOwn(PLATFORMS, platform);

/** Works the platform out from the address, so a link can never carry another platform's name. */
export function checkGameLink(raw: unknown): Checked<GameLink> {
  const text = typeof raw === 'string' ? raw.trim() : '';
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return refuse('Enter a full link, starting with https://.');
  }
  if (url.protocol !== 'https:') return refuse('Links must start with https://.');
  // "https://known-site.com@evil.com" opens evil.com, so refuse embedded credentials.
  if (url.username || url.password || url.port || text.length > MAX_URL_LENGTH) return refuse('That link is not valid.');

  const host = url.hostname.replace(/\.$/, '');
  const path = url.pathname.replace(/\/+$/, '');
  const known = Object.entries(PLATFORMS).find(([, p]) => p.host.test(host));
  if (known) {
    const [platform, { label, path: gamePath, param }] = known;
    const id = param ? (url.searchParams.get(param.name) ?? '') : '';
    // On itch.io the game is on the creator's own subdomain. itch.io/<name> is a list or an account page.
    const isGame = gamePath.test(path) && (!param || param.value.test(id)) && !/^(www\.)?itch\.io$/.test(host);
    if (!isGame) return refuse(`That ${label} link does not open a game's page.`);
    return { ok: true, value: { platform, url: `https://${host}${path}${param ? `?${param.name}=${id}` : ''}` } };
  }

  // Needs a real domain name: "localhost", IP addresses and local network names are refused.
  if (!/\.([a-z]{2,}|xn--[a-z0-9-]+)$/.test(host) || /\.(local|localhost|internal|test|invalid|example)$/.test(host)) {
    return refuse('That link is not on a public website.');
  }
  if (/(^|\.)capslock\.run$/.test(host)) return refuse('Link to another place to play, not to CAPSLOCK.');
  url.hostname = host;
  url.hash = '';
  return { ok: true, value: { platform: 'site', url: url.toString() } };
}

/** Checks a whole list for one game. An empty list is fine and hides the row. */
export function checkGameLinks(raw: unknown, mainUrl: string): Checked<GameLink[]> {
  if (!Array.isArray(raw)) return refuse('Send the links as a list.');
  if (raw.length > MAX_GAME_LINKS) return refuse(`A game can have up to ${MAX_GAME_LINKS} other links.`);
  const main = checkGameLink(mainUrl);
  const links: GameLink[] = [];
  for (const item of raw) {
    const link = checkGameLink(item);
    if (!link.ok) return refuse(`${link.error} (${String(item).slice(0, 80)})`);
    const { platform, url } = link.value;
    if (main.ok && (main.value.url === url || (platform !== 'site' && main.value.platform === platform))) {
      return refuse(`“Play now” already opens this game on ${platformLabel(platform)}.`);
    }
    if (links.some((l) => l.platform === platform)) return refuse(`There are two links for ${platformLabel(platform)}. Keep one.`);
    links.push(link.value);
  }
  return { ok: true, value: links };
}

/** Rows are checked again here, because a migration or the D1 console can write to the table too. */
export async function loadGameLinks(db: D1DatabaseLike | undefined, slug: string): Promise<GameLink[]> {
  if (!db) return [];
  const rows = await db
    .prepare('SELECT platform, url FROM game_links WHERE slug = ? ORDER BY position')
    .bind(slug)
    .all<GameLink>();
  return rows.results.filter((row) => {
    const link = checkGameLink(row.url);
    return link.ok && link.value.platform === row.platform;
  });
}

/** Replaces a game's whole list in one step, so a page never shows half of it. */
export async function saveGameLinks(db: D1DatabaseLike, slug: string, links: GameLink[]): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM game_links WHERE slug = ?').bind(slug),
    ...links.map((link, position) =>
      db.prepare('INSERT INTO game_links (slug, platform, url, position) VALUES (?, ?, ?, ?)').bind(slug, link.platform, link.url, position)
    ),
  ]);
}

export const GAME_LINKS_CSS = `
    .also-on { margin-top: 22px; }
    .also-on h2 { margin: 0 0 10px; font-size: 0.88rem; line-height: 1.3; font-weight: 600; color: var(--ink-secondary); }
    .also-on-list { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
    .also-on-list a {
      display: inline-flex; align-items: center; gap: 7px; height: 44px; padding: 0 16px; border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.15); background: rgba(255, 255, 255, 0.05); color: var(--ink);
      font-size: 0.88rem; font-weight: 600; text-decoration: none; white-space: nowrap;
      transition: transform 150ms var(--ease-out), background-color 150ms ease, border-color 150ms ease;
    }
    .also-on-list a:active { transform: scale(0.97); }
    .also-on-list svg { color: var(--ink-secondary); }
    @media (hover: hover) and (pointer: fine) {
      .also-on-list a:hover { background: rgba(255, 255, 255, 0.10); border-color: rgba(255, 255, 255, 0.26); }
    }
`;

/** Empty when "Play now" is the only place to play. */
export function renderGameLinks(slug: string, links: GameLink[], esc: (text: string) => string): string {
  if (links.length === 0) return '';
  return `
        <section class="also-on" aria-labelledby="also-on-title">
          <h2 id="also-on-title">Also play on</h2>
          <ul class="also-on-list">${links
            .map((link) => {
              const label = esc(platformLabel(link.platform));
              return `
            <li><a href="${esc(link.url)}" target="_blank" rel="noopener" aria-label="${label}, opens in a new tab" data-cl-track="platform_open" data-cl-target="${esc(slug)}" data-cl-meta="${esc(link.platform)}">${label}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg></a></li>`;
            })
            .join('')}
          </ul>
        </section>`;
}
