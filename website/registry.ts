export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface R2ObjectLike {
  body: ReadableStream | null;
  size: number;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
}

export interface R2PutOptionsLike {
  httpMetadata?: { contentType?: string };
}

export interface R2BucketRWLike {
  get(key: string): Promise<R2ObjectLike | null>;
  head(key: string): Promise<Omit<R2ObjectLike, 'body'> | null>;
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: R2PutOptionsLike): Promise<unknown>;
}

export interface RegistryEnv {
  REGISTRY_DB?: D1DatabaseLike;
  BUILDS?: R2BucketRWLike;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface GameRow {
  slug: string;
  title: string;
  tagline: string;
  author_handle: string;
  source_kind: 'clay' | 'url' | 'bundle';
  play_url: string;
  remix_url: string | null;
  thumbnail_url: string | null;
  manifest_json: string | null;
  tags_json: string;
  has_daily_seed: number;
  has_live_controls: number;
  visibility: 'public' | 'unlisted' | 'squad';
  bundle_version: string | null;
  bundle_files_count: number;
  bundle_bytes: number;
  created_at: number;
  updated_at: number;
}

interface GhostRow {
  id: string;
  slug: string;
  seed: string;
  player_handle: string;
  score: number;
  elapsed_ms: number;
  ghost_hash: string;
  checkpoints_json: string;
  created_at: number;
}

export interface FeedGameItem {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  authorHandle: string;
  sourceKind: 'clay' | 'url' | 'bundle';
  platform: string;
  genre: string;
  playUrl: string;
  dailySeedUrl: string;
  playPageUrl: string;
  portalUri: string;
  remixUrl: string;
  thumbnailUrl: string | null;
  hasDailySeed: boolean;
  hasLiveControls: boolean;
  visibility: string;
  tags: string[];
  bundleVersion?: string | null;
  updatedAt: number;
}

const RESERVED_SLUGS = new Set(['api', 'i', 'play', 'hosted', 'downloads', 'sdk', 'admin', 'www', 'health']);

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

function slugify(input: string): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean && !RESERVED_SLUGS.has(clean) ? clean : `game-${Date.now().toString(36).slice(-5)}`;
}

export function buildDailySeedToken(slug: string, dateStr: string): string {
  const payload = JSON.stringify({ v: 1, source: 'capslock', slug, date: dateStr });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function buildDailySeedUrl(playUrl: string, sourceKind: string, slug: string, dateStr: string): string {
  try {
    const u = new URL(playUrl);
    if (sourceKind === 'clay' || u.hostname.includes('clay.now') || u.hostname.includes('clay.wrong.systems')) {
      u.searchParams.set('seed', buildDailySeedToken(slug, dateStr));
      u.searchParams.set('capslock', '1');
    } else {
      u.searchParams.set('seed', dateStr);
    }
    return u.toString();
  } catch {
    return playUrl;
  }
}

function buildClayRemixUrl(playUrl: string, sourceKind: string, slug: string): string {
  try {
    const u = new URL(playUrl);
    if (sourceKind === 'clay' || u.hostname.includes('clay.now') || u.hostname.includes('clay.wrong.systems')) {
      const exp = u.searchParams.get('exp') || slug;
      return `https://clay.now/?exp=${encodeURIComponent(exp)}`;
    }
  } catch {
    // fall through
  }
  return `https://clay.now/?import=${encodeURIComponent(playUrl)}`;
}

function inferPlatformFromUrl(playUrl: string, sourceKind: string): string {
  if (sourceKind === 'clay') return 'clay';
  const lower = playUrl.toLowerCase();
  if (lower.includes('clay.now') || lower.includes('clay.wrong.systems')) return 'clay';
  if (lower.includes('swingverse.app')) return 'swingverse';
  if (lower.includes('spawn.co')) return 'spawn';
  if (lower.includes('itch.io')) return 'itch';
  if (lower.includes('meshy.land')) return 'meshy';
  return 'web';
}

function rowToFeedItem(row: GameRow, origin: string, today: string): FeedGameItem {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags_json);
    if (Array.isArray(parsed)) tags = parsed.map(String).slice(0, 10);
  } catch {
    tags = [];
  }
  const platform = inferPlatformFromUrl(row.play_url, row.source_kind);
  const genre =
    row.source_kind === 'clay'
      ? 'WebGPU · Clay'
      : row.source_kind === 'bundle'
        ? 'Hosted WebGL · CAPSLOCK'
        : 'Playable Web';
  return {
    id: `${row.source_kind}-${row.slug}`,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline || `Published by @${row.author_handle}`,
    authorHandle: row.author_handle,
    sourceKind: row.source_kind,
    platform,
    genre,
    playUrl: row.play_url,
    dailySeedUrl: buildDailySeedUrl(row.play_url, row.source_kind, row.slug, today),
    playPageUrl: `${origin}/play/${encodeURIComponent(row.slug)}`,
    portalUri: `capslock://launch/${encodeURIComponent(row.slug)}`,
    remixUrl: row.remix_url || buildClayRemixUrl(row.play_url, row.source_kind, row.slug),
    thumbnailUrl: row.thumbnail_url,
    hasDailySeed: row.has_daily_seed === 1,
    hasLiveControls: row.has_live_controls === 1,
    visibility: row.visibility,
    tags,
    bundleVersion: row.bundle_version,
    updatedAt: row.updated_at,
  };
}

function extractMeta(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(
    `<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const re2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`,
    'i'
  );
  const m = re1.exec(html) || re2.exec(html);
  return m ? decodeHtmlEntities(m[1].trim()) : null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mimeForBundlePath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.wasm')) return 'application/wasm';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  return 'application/octet-stream';
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function fetchClayLiveGames(origin: string, today: string): Promise<FeedGameItem[]> {
  const clayOrigin = 'https://clay.wrong.systems';
  try {
    // 1. Prefer Clay's dedicated capslock/0.1 feed if deployed
    const capslockFeedResp = await fetch(`${clayOrigin}/api/v1/capslock/feed?limit=12`, {
      headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
    });
    if (capslockFeedResp.ok) {
      const data = (await capslockFeedResp.json()) as {
        games?: Array<{
          slug: string;
          title: string;
          tagline?: string;
          authorHandle?: string;
          playUrl: string;
          dailySeedUrl?: string;
          remixUrl?: string;
          thumbnailUrl?: string | null;
          hasDailySeed?: boolean;
          hasLiveControls?: boolean;
          tags?: string[];
          createdAt?: number;
        }>;
      };
      if (Array.isArray(data.games) && data.games.length > 0) {
        return data.games.map((g) => ({
          id: `clay-${g.slug}`,
          slug: g.slug,
          title: g.title,
          tagline: g.tagline || `Built on Clay by @${g.authorHandle ?? 'clay'}`,
          authorHandle: g.authorHandle || 'clay',
          sourceKind: 'clay',
          platform: 'clay',
          genre: 'WebGPU · Clay',
          playUrl: g.playUrl,
          dailySeedUrl: g.dailySeedUrl || buildDailySeedUrl(g.playUrl, 'clay', g.slug, today),
          playPageUrl: `${origin}/play/${encodeURIComponent(g.slug)}`,
          portalUri: `capslock://launch/${encodeURIComponent(g.slug)}`,
          remixUrl: g.remixUrl || `https://clay.now/?exp=${encodeURIComponent(g.slug)}`,
          thumbnailUrl: g.thumbnailUrl ?? `${clayOrigin}/api/v1/experiences/${encodeURIComponent(g.slug)}/thumbnail`,
          hasDailySeed: g.hasDailySeed !== false,
          hasLiveControls: g.hasLiveControls !== false,
          visibility: 'public',
          tags: Array.isArray(g.tags) ? g.tags : ['clay', 'webgpu', 'live-sliders', 'daily-seed'],
          updatedAt: g.createdAt || Date.now(),
        }));
      }
    }

    // 2. Fallback to Clay's existing public /api/v1/experiences endpoint (works immediately at $0!)
    const expResp = await fetch(`${clayOrigin}/api/v1/experiences?limit=12`, {
      headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
    });
    if (!expResp.ok) return [];
    const expData = (await expResp.json()) as {
      experiences?: Array<{
        slug: string;
        title: string;
        tagline?: string;
        ownerHandle?: string;
        kind?: string;
        uniqueUrl?: string;
        createdAt?: number;
      }>;
    };
    const list = Array.isArray(expData.experiences) ? expData.experiences : [];
    return list
      .filter((e) => e && e.slug && (e.kind === 'playground' || e.kind === '3d' || !e.kind))
      .slice(0, 12)
      .map((e) => {
        const playUrl = e.uniqueUrl || `https://clay.now/?exp=${encodeURIComponent(e.slug)}`;
        return {
          id: `clay-${e.slug}`,
          slug: e.slug,
          title: e.title || e.slug,
          tagline: e.tagline || `Interactive ${e.kind ?? 'WebGPU'} experience built on Clay`,
          authorHandle: e.ownerHandle || 'clay',
          sourceKind: 'clay',
          platform: 'clay',
          genre: e.kind === '3d' ? '3D Stage · Clay' : 'WebGPU · Clay',
          playUrl,
          dailySeedUrl: buildDailySeedUrl(playUrl, 'clay', e.slug, today),
          playPageUrl: `${origin}/play/${encodeURIComponent(e.slug)}`,
          portalUri: `capslock://launch/${encodeURIComponent(e.slug)}`,
          remixUrl: `https://clay.now/?exp=${encodeURIComponent(e.slug)}`,
          thumbnailUrl: `${clayOrigin}/api/v1/experiences/${encodeURIComponent(e.slug)}/thumbnail`,
          hasDailySeed: true,
          hasLiveControls: true,
          visibility: 'public',
          tags: ['clay', 'webgpu', 'live-sliders', 'daily-seed'],
          updatedAt: e.createdAt || Date.now(),
        };
      });
  } catch {
    return [];
  }
}

async function fetchMergedFeed(
  env: RegistryEnv,
  origin: string,
  today: string,
  limit = 32,
  includeClay = true
): Promise<{ games: FeedGameItem[]; registryCount: number; clayCount: number }> {
  let dbGames: FeedGameItem[] = [];
  if (env.REGISTRY_DB) {
    const rows = await env.REGISTRY_DB.prepare(
      `SELECT * FROM games WHERE visibility = 'public' ORDER BY updated_at DESC LIMIT ?`
    )
      .bind(limit)
      .all<GameRow>();
    dbGames = rows.results.map((r) => rowToFeedItem(r, origin, today));
  }

  const clayGames = includeClay ? await fetchClayLiveGames(origin, today) : [];
  const seen = new Set<string>();
  const merged: FeedGameItem[] = [];
  for (const g of [...dbGames, ...clayGames]) {
    if (seen.has(g.slug)) continue;
    seen.add(g.slug);
    merged.push(g);
  }

  return {
    games: merged.slice(0, limit),
    registryCount: dbGames.length,
    clayCount: clayGames.length,
  };
}

function renderGamesDirectoryHtml(games: FeedGameItem[], today: string): string {
  const cardsHtml = games
    .map((g) => {
      const monogram = escapeHtml(g.title.slice(0, 2).toUpperCase());
      const thumb = g.thumbnailUrl
        ? `<div class="tile-cover"><div class="tile-fallback">${monogram}</div><img src="${escapeHtml(g.thumbnailUrl)}" alt="${escapeHtml(g.title)}" loading="lazy" onerror="this.remove()" /></div>`
        : `<div class="tile-cover"><div class="tile-fallback">${monogram}</div></div>`;
      return `
      <article class="tile" data-source="${escapeHtml(g.sourceKind)}" data-live="${g.hasLiveControls ? '1' : '0'}" data-seed="${g.hasDailySeed ? '1' : '0'}">
        <a href="${escapeHtml(g.playPageUrl)}" class="tile-link">${thumb}</a>
        <div class="tile-body">
          <div class="tile-badges">
            <span class="badge">${escapeHtml(g.genre)}</span>
            ${g.hasLiveControls ? '<span class="badge live">LIVE SLIDERS</span>' : ''}
          </div>
          <a href="${escapeHtml(g.playPageUrl)}" class="tile-title">${escapeHtml(g.title)}</a>
          <p class="tile-tagline">${escapeHtml(g.tagline)}</p>
          <div class="tile-actions">
            <a class="btn-sm primary" href="${escapeHtml(g.playPageUrl)}">Play</a>
            <a class="btn-sm ghost" href="${escapeHtml(g.portalUri)}">Open in CAPSLOCK</a>
            <a class="btn-sm ghost" href="${escapeHtml(g.remixUrl)}" target="_blank" rel="noopener">Remix in Clay</a>
          </div>
        </div>
      </article>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>CAPSLOCK Play · WebGPU, Clay & Hosted Indie Games</title>
  <meta name="description" content="Live playable web games from Clay, Swingverse, and R2-hosted CAPSLOCK builds with 1-click Ghost Races and live sliders." />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; background: #0c0e11; color: #f4f6f8;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif;
    }
    .wrap { max-width: 1120px; margin: 0 auto; padding: 28px 20px 64px; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding-bottom: 22px; border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .brand { display: inline-flex; align-items: center; gap: 10px; color: #f4f6f8; text-decoration: none; font-weight: 800; letter-spacing: -0.02em; }
    .brand-dot { width: 8px; height: 8px; border-radius: 999px; background: #4ade80; box-shadow: 0 0 12px rgba(74,222,128,0.65); }
    .nav-links { display: flex; align-items: center; gap: 14px; font-size: 0.86rem; }
    .nav-links a { color: #9aa4b2; text-decoration: none; }
    .nav-links a:hover { color: #f4f6f8; }
    .hero { padding: 34px 0 24px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px; }
    .hero h1 { margin: 0 0 6px; font-size: clamp(1.7rem, 3.2vw, 2.35rem); letter-spacing: -0.035em; }
    .hero p { margin: 0; color: #9aa4b2; max-width: 56ch; line-height: 1.5; }
    .submit-bar {
      margin: 8px 0 22px; display: flex; flex-wrap: wrap; gap: 10px;
      padding: 10px; border-radius: 16px; background: #13161b; border: 1px solid rgba(255,255,255,0.1);
    }
    .submit-bar input {
      flex: 1; min-width: 240px; height: 40px; padding: 0 14px; border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.1); background: #0b0d10; color: #f4f6f8;
      font-size: 0.9rem; outline: none;
    }
    .submit-bar input:focus { border-color: rgba(74,222,128,0.55); }
    .submit-bar button {
      height: 40px; padding: 0 18px; border-radius: 10px; border: 0; cursor: pointer;
      background: #4ade80; color: #05180c; font-weight: 700; font-size: 0.88rem;
    }
    .submit-msg { width: 100%; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #4ade80; display: none; }
    .filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 20px; }
    .chip {
      height: 32px; padding: 0 13px; border-radius: 999px; cursor: pointer;
      border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.04); color: #cbd5e1;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; font-weight: 600;
    }
    .chip[data-active="1"] { background: rgba(74,222,128,0.16); border-color: rgba(74,222,128,0.45); color: #4ade80; }
    .seed-pill { margin-left: auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #9aa4b2; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
    .tile {
      border-radius: 16px; overflow: hidden; background: #14171c;
      border: 1px solid rgba(255,255,255,0.09); display: flex; flex-direction: column;
      transition: transform 160ms ease, border-color 160ms ease;
    }
    .tile:hover { transform: translateY(-2px); border-color: rgba(74,222,128,0.34); }
    .tile-link { display: block; text-decoration: none; }
    .tile-cover {
      position: relative; width: 100%; height: 168px;
      background: radial-gradient(circle at 28% 24%, rgba(74,222,128,0.18), #0b0d10 72%);
      overflow: hidden;
    }
    .tile-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .tile-fallback {
      width: 100%; height: 100%; display: grid; place-items: center;
      font-size: 2.2rem; font-weight: 800; letter-spacing: -0.04em; color: #4ade80;
    }
    .tile-body { padding: 14px 15px 16px; display: flex; flex-direction: column; flex: 1; }
    .tile-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; font-weight: 700;
      padding: 3px 8px; border-radius: 999px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1;
    }
    .badge.live { background: rgba(74,222,128,0.14); border-color: rgba(74,222,128,0.42); color: #4ade80; }
    .tile-title {
      color: #f4f6f8; text-decoration: none; font-size: 1.05rem; font-weight: 700;
      letter-spacing: -0.02em; margin-bottom: 5px; display: block;
    }
    .tile-tagline {
      margin: 0 0 14px; font-size: 0.84rem; color: #9aa4b2; line-height: 1.45;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      flex: 1;
    }
    .tile-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .btn-sm {
      display: inline-flex; align-items: center; justify-content: center; height: 32px;
      padding: 0 11px; border-radius: 999px; text-decoration: none; font-size: 0.78rem; font-weight: 600;
    }
    .btn-sm.primary { background: #4ade80; color: #05180c; }
    .btn-sm.ghost { background: rgba(255,255,255,0.06); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.1); }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <a class="brand" href="/"><span class="brand-dot"></span><span>CAPSLOCK PLAY</span></a>
      <nav class="nav-links">
        <a href="/">Home</a>
        <a href="/api/v1/feed">JSON Feed</a>
        <a href="https://clay.now" target="_blank" rel="noopener">Build on Clay</a>
      </nav>
    </header>

    <section class="hero">
      <div>
        <h1>Playable web &amp; Clay games.</h1>
        <p>Every game below launches in a native frameless CAPSLOCK window with 65% Ghost HUD, deterministic daily seeds, live sliders, and 1-click Remix in Clay.</p>
      </div>
    </section>

    <form class="submit-bar" id="publish-form">
      <input id="publish-url" type="url" required placeholder="Paste any Clay, Swingverse, itch.io, or WebGPU game URL to ship to CAPSLOCK..." />
      <button type="submit" id="publish-btn">Publish URL ($0)</button>
      <div class="submit-msg" id="publish-msg"></div>
    </form>

    <div class="filters" role="group" aria-label="Filter games">
      <button type="button" class="chip" data-filter="all" data-active="1">All (${games.length})</button>
      <button type="button" class="chip" data-filter="clay" data-active="0">Clay Live</button>
      <button type="button" class="chip" data-filter="bundle" data-active="0">Hosted R2</button>
      <button type="button" class="chip" data-filter="url" data-active="0">Web URLs</button>
      <span class="seed-pill">DAILY SEED · ${escapeHtml(today)}</span>
    </div>

    <section class="grid" id="games-grid">
      ${cardsHtml}
    </section>
  </div>

  <script>
    document.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.getAttribute('data-filter');
        document.querySelectorAll('.chip').forEach((b) => b.setAttribute('data-active', b === btn ? '1' : '0'));
        document.querySelectorAll('.tile').forEach((tile) => {
          const src = tile.getAttribute('data-source');
          tile.style.display = f === 'all' || src === f ? '' : 'none';
        });
      });
    });

    const form = document.getElementById('publish-form');
    const urlInput = document.getElementById('publish-url');
    const msg = document.getElementById('publish-msg');
    const submitBtn = document.getElementById('publish-btn');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      submitBtn.textContent = 'Publishing...';
      msg.style.display = 'block';
      msg.style.color = '#9aa4b2';
      msg.textContent = 'Checking capslock.json & OpenGraph metadata...';
      try {
        const res = await fetch('/api/v1/publish/url', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: urlInput.value.trim(), visibility: 'public' }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          msg.style.color = '#f87171';
          msg.textContent = data.error || 'Could not publish URL.';
        } else {
          msg.style.color = '#4ade80';
          msg.innerHTML = 'Live! Open <a href="' + data.playPageUrl + '" style="color:#4ade80">' + data.playPageUrl + '</a>';
          urlInput.value = '';
        }
      } catch (err) {
        msg.style.color = '#f87171';
        msg.textContent = 'Network error while publishing.';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publish URL ($0)';
      }
    });
  </script>
</body>
</html>`;
}

function renderPlayPageHtml(game: FeedGameItem, ghosts: GhostRow[], today: string): string {
  const monogram = escapeHtml(game.title.slice(0, 2).toUpperCase());
  const coverHtml = game.thumbnailUrl
    ? `<div class="cover-wrap"><div class="cover cover-fallback"><span>${monogram}</span></div><img src="${escapeHtml(game.thumbnailUrl)}" alt="${escapeHtml(game.title)}" class="cover cover-img" onerror="this.remove()" /></div>`
    : `<div class="cover-wrap"><div class="cover cover-fallback"><span>${monogram}</span></div></div>`;

  const ghostRowsHtml =
    ghosts.length > 0
      ? ghosts
          .slice(0, 5)
          .map(
            (g, i) => `
        <div class="ghost-row">
          <span class="rank">#${i + 1}</span>
          <span class="player">@${escapeHtml(g.player_handle)}</span>
          <span class="score">${g.score.toLocaleString()} pts</span>
          <span class="time">${(g.elapsed_ms / 1000).toFixed(2)}s</span>
        </div>`
          )
          .join('')
      : `<p class="ghost-empty">No runs posted yet for daily seed <code>${escapeHtml(today)}</code>. Be the first ghost to beat.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(game.title)} · CAPSLOCK Play</title>
  <meta property="og:title" content="${escapeHtml(game.title)} on CAPSLOCK" />
  <meta property="og:description" content="${escapeHtml(game.tagline)}" />
  ${game.thumbnailUrl ? `<meta property="og:image" content="${escapeHtml(game.thumbnailUrl)}" />` : ''}
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; background: #0d0f12; color: #f4f6f8;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif;
      display: grid; place-items: center; padding: 24px;
    }
    .card {
      width: 100%; max-width: 680px; border-radius: 22px; overflow: hidden;
      background: #14171c; border: 1px solid rgba(255,255,255,0.12);
      box-shadow: 0 32px 80px rgba(0,0,0,0.55);
    }
    .cover-wrap { position: relative; width: 100%; height: 260px; background: radial-gradient(circle at 30% 25%, rgba(74,222,128,0.18), #0a0c0f 70%); overflow: hidden; }
    .cover { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cover-img { position: absolute; inset: 0; }
    .cover-fallback { display: grid; place-items: center; font-size: 3.2rem; font-weight: 800; letter-spacing: -0.04em; color: #4ade80; }
    .body { padding: 24px; }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700;
      padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1;
    }
    .badge.live { background: rgba(74,222,128,0.14); border-color: rgba(74,222,128,0.42); color: #4ade80; }
    h1 { margin: 0 0 8px; font-size: 1.75rem; letter-spacing: -0.03em; }
    p.tagline { margin: 0 0 20px; color: #9aa4b2; line-height: 1.5; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    a.btn, button.btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      height: 44px; padding: 0 18px; border-radius: 999px; text-decoration: none;
      font-weight: 600; font-size: 0.9rem; cursor: pointer; font-family: inherit;
      transition: transform 140ms ease, opacity 140ms ease;
    }
    a.btn:active, button.btn:active { transform: scale(0.97); }
    .btn.primary { background: #4ade80; color: #05180c; border: 0; }
    .btn.secondary { background: rgba(255,255,255,0.09); color: #f8fafc; border: 1px solid rgba(255,255,255,0.14); }
    .btn.clay { background: rgba(255,255,255,0.04); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.1); }
    .top-crumb {
      position: absolute; top: 14px; left: 14px; z-index: 3;
      padding: 6px 12px; border-radius: 999px; background: rgba(11,13,16,0.72);
      border: 1px solid rgba(255,255,255,0.14); color: #f4f6f8; text-decoration: none;
      font-size: 0.78rem; font-weight: 600; backdrop-filter: blur(8px);
    }
    .ghost-box {
      margin-top: 22px; padding: 14px 16px; border-radius: 14px;
      background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
    }
    .ghost-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #9aa4b2;
    }
    .ghost-row {
      display: grid; grid-template-columns: 36px 1fr auto auto; gap: 12px; padding: 6px 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    .ghost-row .rank { color: #4ade80; font-weight: 700; }
    .ghost-row .score { color: #f4f6f8; font-weight: 700; }
    .ghost-row .time { color: #9aa4b2; }
    .ghost-empty { margin: 0; font-size: 0.84rem; color: #9aa4b2; }
    .foot {
      margin-top: 18px; display: flex; justify-content: space-between; align-items: center;
      font-size: 0.78rem; color: #64748b;
    }
    .foot a { color: #94a3b8; text-decoration: none; }
  </style>
</head>
<body>
  <article class="card" style="position:relative">
    <a class="top-crumb" href="/games">← All Games</a>
    ${coverHtml}
    <div class="body">
      <div class="badges">
        <span class="badge">${escapeHtml(game.genre)}</span>
        ${game.hasLiveControls ? '<span class="badge live">CAPSLOCK LIVE · SLIDERS</span>' : ''}
        ${game.hasDailySeed ? `<span class="badge">DAILY SEED · ${escapeHtml(today)}</span>` : ''}
        <span class="badge">@${escapeHtml(game.authorHandle)}</span>
      </div>
      <h1>${escapeHtml(game.title)}</h1>
      <p class="tagline">${escapeHtml(game.tagline)}</p>
      <div class="actions">
        <a class="btn primary" href="${escapeHtml(game.portalUri)}">Open in CAPSLOCK</a>
        <a class="btn secondary" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener">${game.sourceKind === 'bundle' ? 'Play Hosted' : 'Race Daily Seed'}</a>
        <a class="btn clay" href="${escapeHtml(game.remixUrl)}" target="_blank" rel="noopener">Remix in Clay</a>
        <button type="button" class="btn clay" id="copy-portal-btn" data-uri="${escapeHtml(game.portalUri)}">Copy Squad Link</button>
      </div>
      <div class="ghost-box">
        <div class="ghost-head">
          <span>VERIFIED DAILY GHOSTS</span>
          <span>SEED ${escapeHtml(today)}</span>
        </div>
        ${ghostRowsHtml}
      </div>
      <div class="foot">
        <span>capslock/0.1 · One key for games, agents, and your friends</span>
        <a href="https://capslock.run">Get CAPSLOCK</a>
      </div>
    </div>
  </article>
  <script>
    const copyBtn = document.getElementById('copy-portal-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const uri = copyBtn.getAttribute('data-uri') || '';
        try {
          await navigator.clipboard.writeText(uri);
          copyBtn.textContent = 'Copied capslock://';
          setTimeout(() => { copyBtn.textContent = 'Copy Squad Link'; }, 1800);
        } catch {}
      });
    }
  </script>
</body>
</html>`;
}

export async function handleRegistryRoutes(request: Request, env: RegistryEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const today = new Date().toISOString().slice(0, 10);

  if (request.method === 'OPTIONS' && path.startsWith('/api/v1/')) {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type, Authorization',
        'access-control-max-age': '86400',
      },
    });
  }

  // 1. Canonical /.well-known/capslock.json for capslock.run itself
  if (path === '/.well-known/capslock.json' && request.method === 'GET') {
    return jsonResponse(
      {
        spec: 'capslock/0.1',
        registry: `${url.origin}/api/v1/feed`,
        publishUrl: `${url.origin}/api/v1/publish/url`,
        publishBundle: `${url.origin}/api/v1/publish/bundle`,
        ghosts: `${url.origin}/api/v1/ghosts/{slug}`,
        sdk: `${url.origin}/sdk/capslock-live.js`,
        partners: ['clay.now', 'swingverse.app', 'spawn.co'],
      },
      200,
      { 'cache-control': 'public, max-age=300' }
    );
  }

  // 2. Unified Live Play Feed (D1 Path 1 + Path 2 + live Clay public experiences)
  if (path === '/api/v1/feed' && request.method === 'GET') {
    const includeClay = url.searchParams.get('includeClay') !== '0';
    const limitRaw = Number(url.searchParams.get('limit') ?? 32);
    const limit = Math.max(1, Math.min(60, Number.isFinite(limitRaw) ? limitRaw : 32));
    const feed = await fetchMergedFeed(env, url.origin, today, limit, includeClay);

    return jsonResponse(
      {
        ok: true,
        spec: 'capslock/0.1',
        dailySeed: today,
        count: feed.games.length,
        sources: {
          registry: feed.registryCount,
          clay: feed.clayCount,
        },
        games: feed.games,
      },
      200,
      { 'cache-control': 'public, max-age=45' }
    );
  }

  // 2b. Live Playable Games Directory (/games and /play)
  if ((path === '/games' || path === '/games/' || path === '/play' || path === '/play/') && request.method === 'GET') {
    const feed = await fetchMergedFeed(env, url.origin, today, 36, true);
    return new Response(renderGamesDirectoryHtml(feed.games, today), {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=30',
      },
    });
  }

  // 3. Path 1: Zero-Friction URL Publish (Clay, Swingverse, itch.io, Vercel, custom domains)
  if (path === '/api/v1/publish/url' && request.method === 'POST') {
    if (!env.REGISTRY_DB) {
      return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    }
    try {
      const body = (await request.json()) as {
        url?: string;
        slug?: string;
        title?: string;
        tagline?: string;
        authorHandle?: string;
        visibility?: 'public' | 'unlisted' | 'squad';
        tags?: string[];
      };

      const rawUrl = (body.url ?? '').trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          return jsonResponse({ ok: false, error: 'URL must start with https:// or http://.' }, 400);
        }
      } catch {
        return jsonResponse({ ok: false, error: 'Enter a valid game URL.' }, 400);
      }

      const hostLower = parsedUrl.hostname.toLowerCase();
      const isClay = hostLower.includes('clay.now') || hostLower.includes('clay.wrong.systems');
      const clayExpSlug = isClay ? parsedUrl.searchParams.get('exp')?.trim() || '' : '';

      let title = (body.title ?? '').trim();
      let tagline = (body.tagline ?? '').trim();
      let thumbnailUrl: string | null = null;
      let manifestJson: string | null = null;
      let hasLiveControls = isClay;
      let authorHandle = (body.authorHandle ?? '').trim().replace(/^@/, '') || (isClay ? 'clay' : 'indie');

      // Probe optional /.well-known/capslock.json (or Clay native manifest endpoint)
      const manifestProbeUrl =
        isClay && clayExpSlug
          ? `https://clay.wrong.systems/api/v1/experiences/${encodeURIComponent(clayExpSlug)}/capslock.json`
          : `${parsedUrl.origin}/.well-known/capslock.json`;

      try {
        const mResp = await fetch(manifestProbeUrl, {
          headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
        });
        if (mResp.ok) {
          const manifest = (await mResp.json()) as {
            title?: string;
            tagline?: string;
            author?: string;
            artwork?: { cover?: string };
            liveOps?: { controls?: unknown[] };
          };
          manifestJson = JSON.stringify(manifest);
          if (!title && manifest.title) title = manifest.title;
          if (!tagline && manifest.tagline) tagline = manifest.tagline;
          if (manifest.author) authorHandle = manifest.author.replace(/^@/, '');
          if (manifest.artwork?.cover) thumbnailUrl = manifest.artwork.cover;
          if (manifest.liveOps) hasLiveControls = true;
        }
      } catch {
        // Manifest is optional on Path 1
      }

      // Auto-scrape OpenGraph metadata if title or cover is still missing
      if (!title || !thumbnailUrl) {
        try {
          const pageResp = await fetch(parsedUrl.toString(), {
            headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
          });
          if (pageResp.ok && (pageResp.headers.get('content-type') || '').includes('text/html')) {
            const html = (await pageResp.text()).slice(0, 40000);
            if (!title) {
              const ogTitle = extractMeta(html, 'property', 'og:title');
              const titleTag = /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1]?.trim();
              title = ogTitle || (titleTag ? decodeHtmlEntities(titleTag) : '');
            }
            if (!tagline) {
              tagline =
                extractMeta(html, 'property', 'og:description') ||
                extractMeta(html, 'name', 'description') ||
                '';
            }
            if (!thumbnailUrl) {
              const ogImg = extractMeta(html, 'property', 'og:image');
              if (ogImg) {
                try {
                  thumbnailUrl = new URL(ogImg, parsedUrl.origin).toString();
                } catch {
                  thumbnailUrl = null;
                }
              }
            }
          }
        } catch {
          // Non-fatal
        }
      }

      if (isClay && clayExpSlug && !thumbnailUrl) {
        thumbnailUrl = `https://clay.wrong.systems/api/v1/experiences/${encodeURIComponent(clayExpSlug)}/thumbnail`;
      }

      const finalTitle = (title || clayExpSlug || parsedUrl.hostname).slice(0, 96);
      const slug = slugify(body.slug || clayExpSlug || finalTitle);
      const sourceKind: 'clay' | 'url' = isClay ? 'clay' : 'url';
      const visibility =
        body.visibility === 'unlisted' || body.visibility === 'squad' ? body.visibility : 'public';
      const remixUrl = buildClayRemixUrl(parsedUrl.toString(), sourceKind, slug);
      const tags = Array.isArray(body.tags) && body.tags.length > 0
        ? body.tags.slice(0, 8)
        : [isClay ? 'clay' : 'web', ...(hasLiveControls ? ['live-sliders'] : []), 'daily-seed'];

      const now = Date.now();
      await env.REGISTRY_DB.prepare(
        `INSERT INTO games (
          slug, title, tagline, author_handle, source_kind, play_url, remix_url,
          thumbnail_url, manifest_json, tags_json, has_daily_seed, has_live_controls,
          visibility, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
        ON CONFLICT(slug) DO UPDATE SET
          title = excluded.title,
          tagline = excluded.tagline,
          author_handle = excluded.author_handle,
          source_kind = excluded.source_kind,
          play_url = excluded.play_url,
          remix_url = excluded.remix_url,
          thumbnail_url = COALESCE(excluded.thumbnail_url, games.thumbnail_url),
          manifest_json = COALESCE(excluded.manifest_json, games.manifest_json),
          tags_json = excluded.tags_json,
          has_live_controls = excluded.has_live_controls,
          visibility = excluded.visibility,
          updated_at = excluded.updated_at`
      )
        .bind(
          slug,
          finalTitle,
          tagline.slice(0, 220),
          authorHandle.slice(0, 32),
          sourceKind,
          parsedUrl.toString(),
          remixUrl,
          thumbnailUrl,
          manifestJson,
          JSON.stringify(tags),
          hasLiveControls ? 1 : 0,
          visibility,
          now,
          now
        )
        .run();

      const row = await env.REGISTRY_DB.prepare('SELECT * FROM games WHERE slug = ?')
        .bind(slug)
        .first<GameRow>();

      const game = row ? rowToFeedItem(row, url.origin, today) : null;
      return jsonResponse({
        ok: true,
        path: 'url',
        slug,
        playPageUrl: `${url.origin}/play/${encodeURIComponent(slug)}`,
        portalUri: `capslock://launch/${encodeURIComponent(slug)}`,
        remixInClayUrl: remixUrl,
        manifestDetected: Boolean(manifestJson),
        game,
      });
    } catch (err) {
      return jsonResponse({ ok: false, error: `Publish failed: ${String(err)}` }, 500);
    }
  }

  // 4. Path 2: Instant Static R2 Bundle Hosting (for vibecoders & game jams)
  if (path === '/api/v1/publish/bundle' && request.method === 'POST') {
    if (!env.REGISTRY_DB || !env.BUILDS) {
      return jsonResponse({ ok: false, error: 'Registry or builds bucket not configured.' }, 503);
    }
    try {
      const body = (await request.json()) as {
        slug?: string;
        title?: string;
        tagline?: string;
        authorHandle?: string;
        visibility?: 'public' | 'unlisted' | 'squad';
        withHud?: boolean;
        tags?: string[];
        files?: Array<{ path: string; contentBase64: string; contentType?: string }>;
      };

      const files = Array.isArray(body.files) ? body.files : [];
      if (files.length === 0 || files.length > 60) {
        return jsonResponse({ ok: false, error: 'Bundle must contain between 1 and 60 files.' }, 400);
      }

      const title = (body.title ?? '').trim().slice(0, 96) || 'Untitled Web Game';
      const slug = slugify(body.slug || title);
      const version = `v${Date.now().toString(36)}`;
      const withHud = body.withHud !== false;
      const visibility =
        body.visibility === 'public' || body.visibility === 'squad' ? body.visibility : 'unlisted';
      const authorHandle = (body.authorHandle ?? '').trim().replace(/^@/, '').slice(0, 32) || 'builder';
      const tagline = (body.tagline ?? '').trim().slice(0, 220) || 'Hosted live on CAPSLOCK Play';

      let hasIndex = false;
      let totalBytes = 0;
      const MAX_TOTAL_BYTES = 12 * 1024 * 1024;
      const uploadedPaths: string[] = [];

      for (const file of files) {
        const rel = String(file.path ?? '')
          .replace(/^\/+/, '')
          .replace(/\\/g, '/');
        if (!rel || rel.includes('..') || !/^[A-Za-z0-9._/-]+$/.test(rel)) {
          return jsonResponse({ ok: false, error: `Invalid file path: ${rel}` }, 400);
        }
        let bytes = base64ToBytes(file.contentBase64 ?? '');
        totalBytes += bytes.byteLength;
        if (totalBytes > MAX_TOTAL_BYTES) {
          return jsonResponse({ ok: false, error: 'Bundle exceeds 12 MB limit.' }, 413);
        }

        const isIndex = rel.toLowerCase() === 'index.html';
        if (isIndex) {
          hasIndex = true;
          if (withHud) {
            let html = new TextDecoder().decode(bytes);
            // Rewrite local/relative capslock-live.js references to canonical hosted SDK
            html = html.replace(
              /src=["'](?:\.?\/|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/v1\/sdk)?\/)?capslock-live\.js(\?[^"']*)?["']/gi,
              (_match, qs = '') => `src="${url.origin}/sdk/capslock-live.js${qs}"`
            );
            if (!html.includes('/sdk/capslock-live.js')) {
              const snippet = `\n<script src="${url.origin}/sdk/capslock-live.js?auto=1"></script>\n`;
              html = html.includes('</body>')
                ? html.replace('</body>', `${snippet}</body>`)
                : `${html}${snippet}`;
            }
            bytes = new TextEncoder().encode(html);
          }
        }

        const contentType = file.contentType || mimeForBundlePath(rel);
        await env.BUILDS.put(`bundles/${slug}/${version}/${rel}`, bytes, {
          httpMetadata: { contentType },
        });
        uploadedPaths.push(rel);
      }

      if (!hasIndex) {
        return jsonResponse({ ok: false, error: 'Bundle must include an index.html file.' }, 400);
      }

      const hostedUrl = `${url.origin}/hosted/${encodeURIComponent(slug)}/`;
      const remixUrl = `https://clay.now/?import=${encodeURIComponent(hostedUrl)}`;
      const tags = Array.isArray(body.tags) && body.tags.length > 0
        ? body.tags.slice(0, 8)
        : ['hosted', 'webgpu', ...(withHud ? ['live-sliders'] : []), 'daily-seed'];

      const now = Date.now();
      await env.REGISTRY_DB.prepare(
        `INSERT INTO games (
          slug, title, tagline, author_handle, source_kind, play_url, remix_url,
          thumbnail_url, manifest_json, tags_json, has_daily_seed, has_live_controls,
          visibility, bundle_version, bundle_files_count, bundle_bytes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'bundle', ?, ?, NULL, NULL, ?, 1, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(slug) DO UPDATE SET
          title = excluded.title,
          tagline = excluded.tagline,
          author_handle = excluded.author_handle,
          source_kind = 'bundle',
          play_url = excluded.play_url,
          remix_url = excluded.remix_url,
          tags_json = excluded.tags_json,
          has_live_controls = excluded.has_live_controls,
          visibility = excluded.visibility,
          bundle_version = excluded.bundle_version,
          bundle_files_count = excluded.bundle_files_count,
          bundle_bytes = excluded.bundle_bytes,
          updated_at = excluded.updated_at`
      )
        .bind(
          slug,
          title,
          tagline,
          authorHandle,
          hostedUrl,
          remixUrl,
          JSON.stringify(tags),
          withHud ? 1 : 0,
          visibility,
          version,
          uploadedPaths.length,
          totalBytes,
          now,
          now
        )
        .run();

      return jsonResponse({
        ok: true,
        path: 'bundle',
        slug,
        version,
        filesUploaded: uploadedPaths.length,
        totalBytes,
        withHud,
        hostedUrl,
        playPageUrl: `${url.origin}/play/${encodeURIComponent(slug)}`,
        portalUri: `capslock://launch/${encodeURIComponent(slug)}`,
        remixInClayUrl: remixUrl,
      });
    } catch (err) {
      return jsonResponse({ ok: false, error: `Bundle upload failed: ${String(err)}` }, 500);
    }
  }

  // 5. Shared Deterministic Daily Seed & Rival Ghost Leaderboard API
  if (path.startsWith('/api/v1/ghosts/')) {
    if (!env.REGISTRY_DB) {
      return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    }
    const slug = slugify(decodeURIComponent(path.slice('/api/v1/ghosts/'.length)));
    const seed = (url.searchParams.get('seed') || today).slice(0, 64);

    if (request.method === 'GET') {
      const rows = await env.REGISTRY_DB.prepare(
        `SELECT * FROM ghost_runs WHERE slug = ? AND seed = ? ORDER BY score DESC, elapsed_ms ASC LIMIT 20`
      )
        .bind(slug, seed)
        .all<GhostRow>();
      return jsonResponse({
        ok: true,
        slug,
        seed,
        claySeedToken: buildDailySeedToken(slug, seed),
        runs: rows.results.map((r) => ({
          id: r.id,
          playerHandle: r.player_handle,
          score: r.score,
          elapsedMs: r.elapsed_ms,
          ghostHash: r.ghost_hash,
          checkpoints: JSON.parse(r.checkpoints_json || '[]'),
          createdAt: r.created_at,
        })),
      });
    }

    if (request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          seed?: string;
          playerHandle?: string;
          score?: number;
          elapsedMs?: number;
          ghostHash?: string;
          checkpoints?: number[];
        };
        const runSeed = (body.seed || today).slice(0, 64);
        const player = (body.playerHandle || 'player').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 32) || 'player';
        const score = Math.max(0, Math.round(Number(body.score) || 0));
        const elapsedMs = Math.max(1, Math.round(Number(body.elapsedMs) || 1000));
        const ghostHash =
          (body.ghostHash || `gh_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`).slice(0, 48);
        const checkpoints = Array.isArray(body.checkpoints) ? body.checkpoints.slice(0, 32) : [];
        const id = `${slug}-${runSeed}-${ghostHash}`;
        const now = Date.now();

        await env.REGISTRY_DB.prepare(
          `INSERT OR REPLACE INTO ghost_runs (id, slug, seed, player_handle, score, elapsed_ms, ghost_hash, checkpoints_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(id, slug, runSeed, player, score, elapsedMs, ghostHash, JSON.stringify(checkpoints), now)
          .run();

        return jsonResponse({ ok: true, id, slug, seed: runSeed, score, elapsedMs, ghostHash });
      } catch (err) {
        return jsonResponse({ ok: false, error: `Ghost save failed: ${String(err)}` }, 400);
      }
    }
  }

  // 6. Serve Path 2 Hosted Static Bundles from R2 with COOP/COEP headers for WASM threads
  if (path.startsWith('/hosted/') && (request.method === 'GET' || request.method === 'HEAD')) {
    if (!env.REGISTRY_DB || !env.BUILDS) {
      return new Response('Builds storage not configured', { status: 503 });
    }
    const rest = path.slice('/hosted/'.length);
    const slashIdx = rest.indexOf('/');
    const rawSlug = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
    const slug = slugify(decodeURIComponent(rawSlug));
    if (slashIdx === -1) {
      return Response.redirect(`${url.origin}/hosted/${encodeURIComponent(slug)}/`, 301);
    }
    const relPath = rest.slice(slashIdx + 1).replace(/^\/+/, '').replace(/\.\./g, '') || 'index.html';

    const row = await env.REGISTRY_DB.prepare('SELECT bundle_version FROM games WHERE slug = ? AND source_kind = \'bundle\'')
      .bind(slug)
      .first<{ bundle_version: string | null }>();
    if (!row?.bundle_version) {
      return new Response('Hosted game not found', { status: 404 });
    }

    const r2Key = `bundles/${slug}/${row.bundle_version}/${relPath}`;
    const obj = request.method === 'HEAD' ? await env.BUILDS.head(r2Key) : await env.BUILDS.get(r2Key);
    if (!obj) {
      return new Response('Bundle file not found', { status: 404 });
    }

    const headers = new Headers({
      'content-type': obj.httpMetadata?.contentType || mimeForBundlePath(relPath),
      'content-length': String(obj.size),
      etag: obj.httpEtag,
      'cache-control': relPath === 'index.html' ? 'public, max-age=60' : 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'credentialless',
      'cross-origin-resource-policy': 'cross-origin',
      'content-security-policy': [
        "default-src 'self' blob: data:",
        `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: ${url.origin} https://static.cloudflareinsights.com`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' blob: data: https:",
        `connect-src 'self' ${url.origin} https://cloudflareinsights.com http://127.0.0.1:4820 http://127.0.0.1:1337 https://clay.now https://clay.wrong.systems`,
      ].join('; '),
    });

    return new Response(request.method === 'HEAD' ? null : (obj as R2ObjectLike).body, {
      status: 200,
      headers,
    });
  }

  // 7. Playable Landing Card (/play/:slug) with Open in CAPSLOCK + Race Daily Seed + Remix in Clay
  if (path.startsWith('/play/') && request.method === 'GET') {
    const slug = slugify(decodeURIComponent(path.slice('/play/'.length).replace(/\/+$/, '')));
    let game: FeedGameItem | null = null;
    let ghosts: GhostRow[] = [];

    if (env.REGISTRY_DB) {
      const row = await env.REGISTRY_DB.prepare('SELECT * FROM games WHERE slug = ?')
        .bind(slug)
        .first<GameRow>();
      if (row) {
        game = rowToFeedItem(row, url.origin, today);
      }
      const gRows = await env.REGISTRY_DB.prepare(
        `SELECT * FROM ghost_runs WHERE slug = ? AND seed = ? ORDER BY score DESC, elapsed_ms ASC LIMIT 5`
      )
        .bind(slug, today)
        .all<GhostRow>();
      ghosts = gRows.results;
    }

    if (!game) {
      const clayGames = await fetchClayLiveGames(url.origin, today);
      game = clayGames.find((g) => g.slug === slug) ?? null;
    }

    if (!game) {
      return new Response('Game not found on CAPSLOCK Play', { status: 404 });
    }

    return new Response(renderPlayPageHtml(game, ghosts, today), {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=30',
      },
    });
  }

  return null;
}
