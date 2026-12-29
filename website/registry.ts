import { resolveShowcase } from './src/data/homeShowcase';
import { CHALLENGE_PATH, createChallenge, loadChallenge, type Challenge } from './challenges';
import { renderChallengeCard } from './challengeCard';
import { checkPlayerName, hasBlockedLanguage } from './playerName';
import { isCatalogOwner } from './analytics';
import {
  approveSubmission,
  findUrlConflict,
  isSlugTaken,
  listSubmissions,
  rejectSubmission,
  saveSubmission,
} from './submissions';
import { checkGoals, loadGoals, saveGoals } from './gameGoals';
import { checkGameLinks, loadGameLinks, platformLabel, saveGameLinks, type GameLink } from './gameLinks';
import {
  clicksCountedSince,
  createReportLink,
  fetchGameStats,
  findReportOwner,
  listReportLinks,
  renderReportPageHtml,
  REPORT_HEADERS,
  REPORT_PATH,
  turnOffReportLink,
} from './creatorReports';
import { claimPostSlot } from './postLimit';
import { CREATORS, rankCreators, rankingUpdatedOn } from './creators';
import { loadBoard, readPlayer } from './dailyBoard';
import { renderBoardRows } from './challengeUi';
import { renamedTo } from './renamedGames';
import { canPostResults, handleRunRoutes, resultKind } from './runs';
import { renderCreatorsPageHtml } from './creatorsPage';
import { fetchPlayCounts } from './playCounts';
import { findCreator, renderBadgePageHtml, renderBadgeSvg } from './creatorBadge';
import { renderCreatorPageHtml } from './creatorPage';
import { CREATOR_PROFILES, creatorName, creatorPath } from './creatorProfiles';
import { escapeHtml, renderGamesDirectoryHtml, renderPlayMarkdown, renderPlayPageHtml } from './playPages';
import { CATEGORY_HUBS, findCategoryHub, inferGameCategories } from './categories';
import {
  findRelatedGames,
  hybridSearchGames,
  reindexGameEmbeddings,
  upsertSingleGameEmbedding,
  type WorkersAiLike,
} from './embeddings';
import { analyzeClayTasteAndRecommend, exchangeClayAuthCode } from './clayTaste';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  /** Runs every statement or none of them. */
  batch(statements: D1PreparedStatementLike[]): Promise<unknown>;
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
  AI?: WorkersAiLike;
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
  popularity_score?: number;
  created_at: number;
  updated_at: number;
}

export interface GhostRow {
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
  pinUri: string;
  remixUrl: string;
  thumbnailUrl: string | null;
  previewVideoUrl?: string | null;
  hasDailySeed: boolean;
  hasLiveControls: boolean;
  visibility: string;
  tags: string[];
  bundleVersion?: string | null;
  updatedAt: number;
}

const RESERVED_SLUGS = new Set(['api', 'i', 'r', 'play', 'hosted', 'downloads', 'sdk', 'admin', 'analytics', 'www', 'health']);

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

function buildClayRemixUrl(
  playUrl: string,
  sourceKind: string,
  slug: string,
  title?: string,
  tagline?: string,
  tags?: string[]
): string {
  try {
    const u = new URL(playUrl);
    if (sourceKind === 'clay' || u.hostname.includes('clay.now') || u.hostname.includes('clay.wrong.systems')) {
      const exp = u.searchParams.get('exp') || slug;
      return `https://clay.now/?exp=${encodeURIComponent(exp)}`;
    }
  } catch {
    // fall through
  }
  const cleanTitle = (title || slug).trim().slice(0, 60);
  const cleanTagline = (tagline || '').trim().slice(0, 120);
  const topTags = Array.isArray(tags) ? tags.filter((t) => t && t !== 'url' && t !== 'web').slice(0, 4).join(', ') : '';
  const remixPrompt = `Build a playable WebGPU remix inspired by ${cleanTitle}${cleanTagline ? `: ${cleanTagline}` : ''}${topTags ? ` (${topTags})` : ''}`;
  return `https://clay.now/?import=${encodeURIComponent(playUrl)}&remix_prompt=${encodeURIComponent(remixPrompt)}`;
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
        ? 'Hosted · CAPSLOCK'
        : platform === 'spawn'
          ? 'Spawn · Multiplayer'
          : platform === 'itch'
            ? 'Indie · itch.io'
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
    pinUri: `capslock://pin/${encodeURIComponent(row.slug)}`,
    remixUrl:
      row.source_kind === 'clay'
        ? row.remix_url || buildClayRemixUrl(row.play_url, row.source_kind, row.slug, row.title, row.tagline, tags)
        : buildClayRemixUrl(row.play_url, row.source_kind, row.slug, row.title, row.tagline, tags),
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

let clayFeedCache: { origin: string; today: string; items: FeedGameItem[]; loadedAt: number } | null = null;
const CLAY_FEED_CACHE_TTL_MS = 60 * 1000;

async function fetchClayLiveGames(origin: string, today: string): Promise<FeedGameItem[]> {
  if (
    clayFeedCache &&
    clayFeedCache.origin === origin &&
    clayFeedCache.today === today &&
    Date.now() - clayFeedCache.loadedAt < CLAY_FEED_CACHE_TTL_MS
  ) {
    return clayFeedCache.items;
  }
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
        const mapped = data.games.map((g) => ({
          id: `clay-${g.slug}`,
          slug: g.slug,
          title: g.title,
          tagline: g.tagline || `Built on Clay by @${g.authorHandle ?? 'clay'}`,
          authorHandle: g.authorHandle || 'clay',
          sourceKind: 'clay' as const,
          platform: 'clay',
          genre: 'WebGPU · Clay',
          playUrl: g.playUrl,
          dailySeedUrl: g.dailySeedUrl || buildDailySeedUrl(g.playUrl, 'clay', g.slug, today),
          playPageUrl: `${origin}/play/${encodeURIComponent(g.slug)}`,
          portalUri: `capslock://launch/${encodeURIComponent(g.slug)}`,
          pinUri: `capslock://pin/${encodeURIComponent(g.slug)}`,
          remixUrl: g.remixUrl || `https://clay.now/?exp=${encodeURIComponent(g.slug)}`,
          thumbnailUrl: g.thumbnailUrl ?? `${clayOrigin}/api/v1/experiences/${encodeURIComponent(g.slug)}/thumbnail`,
          hasDailySeed: g.hasDailySeed !== false,
          hasLiveControls: g.hasLiveControls !== false,
          visibility: 'public',
          tags: Array.isArray(g.tags) ? g.tags : ['clay', 'webgpu', 'live-sliders', 'daily-seed'],
          updatedAt: g.createdAt || Date.now(),
        }));
        clayFeedCache = { origin, today, items: mapped, loadedAt: Date.now() };
        return mapped;
      }
    }

    // 2. Fallback to Clay's existing public /api/v1/experiences endpoint (works immediately at $0!)
    const expResp = await fetch(`${clayOrigin}/api/v1/experiences?limit=12`, {
      headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
    });
    const clayFlagships: FeedGameItem[] = [
      {
        id: 'clay-isles',
        slug: 'pocket-isles',
        title: 'Pocket Isles',
        tagline: 'Miniature 3D island diorama builder with tactile physics and instant remixing.',
        authorHandle: 'clay',
        sourceKind: 'clay',
        platform: 'clay',
        genre: '3D Stage · Clay',
        playUrl: 'https://clay.now/isles',
        dailySeedUrl: buildDailySeedUrl('https://clay.now/isles', 'clay', 'pocket-isles', today),
        playPageUrl: `${origin}/play/pocket-isles`,
        portalUri: 'capslock://launch/pocket-isles',
        pinUri: 'capslock://pin/pocket-isles',
        remixUrl: 'https://clay.now/isles',
        thumbnailUrl: 'https://clay.now/isles/preview.webp',
        hasDailySeed: true,
        hasLiveControls: true,
        visibility: 'public',
        tags: ['clay', '3d', 'builder', 'live-sliders'],
        updatedAt: Date.now() - 2000,
      },
      {
        id: 'clay-fluid',
        slug: 'fluid',
        title: 'Fluid Lab',
        tagline: 'Interactive WebGPU Navier-Stokes fluid sandbox with real-time viscosity sliders.',
        authorHandle: 'clay',
        sourceKind: 'clay',
        platform: 'clay',
        genre: 'WebGPU · Clay',
        playUrl: 'https://clay.now/fluid',
        dailySeedUrl: buildDailySeedUrl('https://clay.now/fluid', 'clay', 'fluid', today),
        playPageUrl: `${origin}/play/fluid`,
        portalUri: 'capslock://launch/fluid',
        pinUri: 'capslock://pin/fluid',
        remixUrl: 'https://clay.now/fluid',
        thumbnailUrl: 'https://clay.now/fluid/preview.webp',
        hasDailySeed: true,
        hasLiveControls: true,
        visibility: 'public',
        tags: ['clay', 'webgpu', 'fluid', 'live-sliders'],
        updatedAt: Date.now() - 3000,
      },
    ];
    if (!expResp.ok) {
      clayFeedCache = { origin, today, items: clayFlagships, loadedAt: Date.now() };
      return clayFlagships;
    }
    const expData = (await expResp.json()) as {
      experiences?: Array<{
        slug: string;
        title: string;
        tagline?: string;
        ownerHandle?: string;
        kind?: string;
        uniqueUrl?: string;
        previewSpec?: { mode?: string; assetUrl?: string };
        createdAt?: number;
      }>;
    };
    const list = Array.isArray(expData.experiences) ? expData.experiences : [];
    const liveItems = list
      .filter((e) => e && e.slug && (e.kind === 'playground' || e.kind === '3d' || !e.kind))
      .slice(0, 12)
      .map((e) => {
        const playUrl = e.uniqueUrl || `https://clay.now/?exp=${encodeURIComponent(e.slug)}`;
        const specAsset = e.previewSpec?.assetUrl
          ? e.previewSpec.assetUrl.startsWith('http')
            ? e.previewSpec.assetUrl
            : `https://clay.now${e.previewSpec.assetUrl.startsWith('/') ? '' : '/'}${e.previewSpec.assetUrl}`
          : null;
        const previewVideoUrl = specAsset && specAsset.endsWith('.mp4') ? specAsset : null;
        const thumbnailUrl =
          specAsset && !specAsset.endsWith('.mp4')
            ? specAsset
            : `${clayOrigin}/api/v1/experiences/${encodeURIComponent(e.slug)}/thumbnail`;
        return {
          id: `clay-${e.slug}`,
          slug: e.slug,
          title: e.title || e.slug,
          tagline: e.tagline || `Interactive ${e.kind ?? 'WebGPU'} experience built on Clay`,
          authorHandle: e.ownerHandle || 'clay',
          sourceKind: 'clay' as const,
          platform: 'clay',
          genre: e.kind === '3d' ? '3D Stage · Clay' : 'WebGPU · Clay',
          playUrl,
          dailySeedUrl: buildDailySeedUrl(playUrl, 'clay', e.slug, today),
          playPageUrl: `${origin}/play/${encodeURIComponent(e.slug)}`,
          portalUri: `capslock://launch/${encodeURIComponent(e.slug)}`,
          pinUri: `capslock://pin/${encodeURIComponent(e.slug)}`,
          remixUrl: `https://clay.now/?exp=${encodeURIComponent(e.slug)}`,
          thumbnailUrl,
          previewVideoUrl,
          hasDailySeed: true,
          hasLiveControls: true,
          visibility: 'public',
          tags: ['clay', 'webgpu', 'live-sliders', 'daily-seed'],
          updatedAt: e.createdAt || Date.now(),
        };
      });
    const combined = [...clayFlagships, ...liveItems];
    clayFeedCache = { origin, today, items: combined, loadedAt: Date.now() };
    return combined;
  } catch {
    return [];
  }
}

const CLAY_FLAGSHIP_POPULARITY: Record<string, number> = {
  'pocket-isles': 95.5,
  fluid: 92.1,
};

/** Every game in the library, for pages that list or search all of it. */
const FULL_LIBRARY_LIMIT = 1000;

const BADGE_RANKS_MS = 10 * 60_000;
let badgeRanksCache: { loadedAt: number; ranks: Map<string, number> } | null = null;

/** Rank by X handle. Kept in memory because other sites load a badge on every visit. Null when the library is unreachable. */
async function badgeRanks(env: RegistryEnv, origin: string, today: string): Promise<Map<string, number> | null> {
  if (badgeRanksCache && Date.now() - badgeRanksCache.loadedAt < BADGE_RANKS_MS) return badgeRanksCache.ranks;
  try {
    const feed = await fetchMergedFeed(env, origin, today, FULL_LIBRARY_LIMIT, true);
    const ranks = new Map(rankCreators(feed.games).map((entry, index) => [entry.creator.x, index + 1]));
    if (feed.registryCount === 0) return null;
    badgeRanksCache = { loadedAt: Date.now(), ranks };
    return ranks;
  } catch {
    return badgeRanksCache?.ranks ?? null;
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
  const scoreMap = new Map<string, number>();
  const dbLimit = Math.max(limit, FULL_LIBRARY_LIMIT);

  if (env.REGISTRY_DB) {
    let rows: { results: GameRow[] };
    try {
      rows = await env.REGISTRY_DB.prepare(
        `SELECT * FROM games WHERE visibility = 'public' AND removed_at IS NULL ORDER BY popularity_score DESC, updated_at DESC LIMIT ?`
      )
        .bind(dbLimit)
        .all<GameRow>();
    } catch {
      rows = await env.REGISTRY_DB.prepare(
        `SELECT * FROM games WHERE visibility = 'public' AND removed_at IS NULL ORDER BY updated_at DESC LIMIT ?`
      )
        .bind(dbLimit)
        .all<GameRow>();
    }
    dbGames = rows.results.map((r) => {
      scoreMap.set(r.slug, typeof r.popularity_score === 'number' ? r.popularity_score : 60);
      return rowToFeedItem(r, origin, today);
    });
  }

  const clayGames = includeClay ? await fetchClayLiveGames(origin, today) : [];
  clayGames.forEach((g, idx) => {
    if (!scoreMap.has(g.slug)) {
      const score = CLAY_FLAGSHIP_POPULARITY[g.slug] ?? Math.max(58, 73.4 - idx * 0.7);
      scoreMap.set(g.slug, score);
    }
  });

  const seen = new Set<string>();
  const merged: FeedGameItem[] = [];
  for (const g of [...dbGames, ...clayGames]) {
    if (seen.has(g.slug)) continue;
    seen.add(g.slug);
    merged.push(g);
  }

  merged.sort((a, b) => {
    const sb = scoreMap.get(b.slug) ?? 60;
    const sa = scoreMap.get(a.slug) ?? 60;
    if (sb !== sa) return sb - sa;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  return {
    games: merged.slice(0, limit),
    registryCount: dbGames.length,
    clayCount: clayGames.length,
  };
}

let cachedTotalGames: { day: string; count: number; showcase: string[]; expiresAt: number } | null = null;

export function invalidateGamesCountCache(): void {
  cachedTotalGames = null;
}

export async function getLiveTotalGamesCount(
  env: RegistryEnv,
  origin: string,
  today: string
): Promise<number> {
  return (await getHomepageSnapshot(env, origin, today)).count;
}

/** Live catalog size plus the slugs of the top live games eligible for the homepage showcase. */
export async function getHomepageSnapshot(
  env: RegistryEnv,
  origin: string,
  today: string
): Promise<{ count: number; showcase: string[] }> {
  const now = Date.now();
  if (cachedTotalGames && cachedTotalGames.day === today && cachedTotalGames.expiresAt > now) {
    return cachedTotalGames;
  }
  const feed = await fetchMergedFeed(env, origin, today, 1000, true);
  const count = feed.games.length;
  const showcase = resolveShowcase(feed.games.map((g) => g.slug)).map((g) => g.slug);
  cachedTotalGames = { day: today, count, showcase, expiresAt: now + 60_000 };
  return cachedTotalGames;
}

async function findGameBySlug(
  env: RegistryEnv,
  slug: string,
  origin: string,
  today: string
): Promise<FeedGameItem | null> {
  const row = await env.REGISTRY_DB?.prepare('SELECT * FROM games WHERE slug = ? AND removed_at IS NULL').bind(slug).first<GameRow>();
  if (row) return rowToFeedItem(row, origin, today);
  const newSlug = renamedTo(slug);
  if (newSlug) return findGameBySlug(env, newSlug, origin, today);
  return (await fetchClayLiveGames(origin, today)).find((g) => g.slug === slug) ?? null;
}

/** Renders once per edge location, then serves from cache. Falls back to the game cover if rendering fails. */
async function serveChallengeCard(
  request: Request,
  env: RegistryEnv,
  challenge: Challenge,
  origin: string,
  today: string
): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(`${origin}/r/${challenge.id}/card.png`);
  const cached = await cache.match(cacheKey);
  if (cached) return new Response(request.method === 'HEAD' ? null : cached.body, cached);

  const game = await findGameBySlug(env, challenge.slug, origin, today);
  if (!game) return new Response('Not found', { status: 404 });
  try {
    const png = await renderChallengeCard(challenge, game, origin, env.ASSETS);
    const response = new Response(png, {
      headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' },
    });
    await cache.put(cacheKey, response.clone());
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (err) {
    console.error(JSON.stringify({ event: 'challenge_card_error', message: String(err) }));
    return Response.redirect(game.thumbnailUrl || `${origin}/images/ui-play.webp`, 302);
  }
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
        search: `${url.origin}/api/v1/search`,
        taste: `${url.origin}/api/v1/taste/recommend`,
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

  // 1b. GEO / SEO Machine-Readable Endpoints: /robots.txt, /sitemap.xml, /llms.txt
  if (path === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
    const robots = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /analytics',
      '',
      '# Explicitly welcome AI search and answer-engine crawlers',
      'User-agent: GPTBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Google-Extended',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Applebot-Extended',
      'Allow: /',
      'Disallow: /api/',
      '',
      `Sitemap: ${url.origin}/sitemap.xml`,
      '',
    ].join('\n');
    return new Response(request.method === 'HEAD' ? null : robots, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=3600',
      },
    });
  }

  if (path === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const urls: string[] = [
      `  <url><loc>${url.origin}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
      `  <url><loc>${url.origin}/games</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
      `  <url><loc>${url.origin}/creators</loc><lastmod>${rankingUpdatedOn(feed.games)}</lastmod><changefreq>daily</changefreq><priority>0.85</priority></url>`,
      ...CREATOR_PROFILES.map(
        (p) =>
          `  <url><loc>${url.origin}${creatorPath(p)}</loc><lastmod>${p.checked}</lastmod><changefreq>monthly</changefreq><priority>0.80</priority></url>`
      ),
    ];
    for (const hub of CATEGORY_HUBS) {
      urls.push(
        `  <url><loc>${url.origin}/games/${encodeURIComponent(hub.slug)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.85</priority></url>`
      );
    }
    for (const g of feed.games) {
      const mod = g.updatedAt ? new Date(g.updatedAt).toISOString().slice(0, 10) : today;
      urls.push(
        `  <url><loc>${url.origin}/play/${encodeURIComponent(g.slug)}</loc><lastmod>${mod}</lastmod><changefreq>weekly</changefreq><priority>0.75</priority></url>`
      );
    }
    for (const g of feed.games.slice(0, 40)) {
      urls.push(
        `  <url><loc>${url.origin}/games/like/${encodeURIComponent(g.slug)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.70</priority></url>`
      );
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
    return new Response(request.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=1800',
      },
    });
  }

  if (path === '/llms.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const hubLines = CATEGORY_HUBS.map(
      (h) => `- [${h.label}](${url.origin}/games/${h.slug}): ${h.answerSummary}`
    ).join('\n');
    const featuredLines = feed.games
      .slice(0, 32)
      .map(
        (g) =>
          `- [${g.title}](${url.origin}/play/${encodeURIComponent(g.slug)}) ([Markdown](${url.origin}/play/${encodeURIComponent(g.slug)}.md)): ${g.tagline}`
      )
      .join('\n');
    const llms = [
      '# CAPSLOCK',
      '',
      `> One key for games, agents, and your friends. CAPSLOCK is a native desktop overlay for macOS, Windows, and Linux/Omarchy plus a zero-download directory of ${feed.games.length} free browser, WebGPU, itch.io, and Clay games. The overlay adds encrypted squad voice.`,
      '',
      '## Key URLs',
      `- [CAPSLOCK Home](${url.origin}/): Native overlay overview, HUD studio, and installers`,
      `- [Play Free Browser Games (${feed.games.length} titles)](${url.origin}/games): Instant no-download web, WebGPU, itch.io, and Clay directory with semantic search and Clay.now taste recommendations`,
      `- [Top Browser Game Creators](${url.origin}/creators): Ranking of the people on X who made the games and remixes, with their GitHub`,
      ...CREATOR_PROFILES.map((p) => `- [${p.name}](${url.origin}${creatorPath(p)}): ${p.summary}`),
      `- [Semantic Search API](${url.origin}/api/v1/search?q=relaxing+driving): Hybrid lexical + Workers AI BGE-small embedding search`,
      `- [Unified Game Feed (capslock/0.1)](${url.origin}/api/v1/feed): JSON catalog of all public games`,
      `- [Protocol Manifest](${url.origin}/.well-known/capslock.json): Open capslock/0.1 discovery metadata`,
      '',
      '## Category Hubs',
      hubLines,
      '',
      '## Featured Playable Games (Markdown twins available at /play/<slug>.md)',
      featuredLines,
      '',
    ].join('\n');
    return new Response(request.method === 'HEAD' ? null : llms, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=1800',
      },
    });
  }

  // 1c. Ultra-Fast Hybrid Semantic Search (Workers AI @cf/baai/bge-small-en-v1.5 + RAM Float32Array vectors)
  if (path === '/api/v1/search' && request.method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim();
    const limitRaw = Number(url.searchParams.get('limit') ?? 40);
    const limit = Math.max(1, Math.min(120, Number.isFinite(limitRaw) ? limitRaw : 40));
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const result = await hybridSearchGames(env, feed.games, q, limit);
    return jsonResponse({ ok: true, ...result }, 200, { 'cache-control': 'public, max-age=15' });
  }

  // 1d. Batch Reindex Embeddings into D1 (runs Workers AI in 32-item batches)
  if (path === '/api/v1/embeddings/reindex' && request.method === 'POST') {
    // Spends paid Workers AI quota.
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Only the CAPSLOCK owner can rebuild the search index.' }, 403);
    }
    const force = url.searchParams.get('force') === '1';
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const stats = await reindexGameEmbeddings(env, feed.games, force);
    return jsonResponse({ ok: true, model: '@cf/baai/bge-small-en-v1.5', ...stats });
  }

  // 1e. Clay.now Account OAuth Code Exchange Bridge
  if (path === '/api/v1/clay/exchange' && request.method === 'POST') {
    try {
      const body = (await request.json()) as { code?: string };
      const code = (body.code || '').trim();
      if (code.length < 16) {
        return jsonResponse({ ok: false, error: 'Missing or invalid Clay sign-in code.' }, 400);
      }
      const exchanged = await exchangeClayAuthCode(code);
      return jsonResponse(exchanged, exchanged.ok ? 200 : 401);
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid exchange payload.' }, 400);
    }
  }

  // 1f. Clay.now Taste Profile Analyzer -> Next Games to Play
  if (path === '/api/v1/taste/recommend' && request.method === 'GET') {
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const handle = (url.searchParams.get('handle') || '').trim() || undefined;
    const refresh = url.searchParams.get('refresh') === '1';
    if (!token && !handle) {
      return jsonResponse(
        { ok: false, error: 'Sign in with Clay or pass ?handle=<clay-handle> to analyze your taste.' },
        400
      );
    }
    const excludeRaw = (url.searchParams.get('exclude') || '').trim();
    const likedRaw = (url.searchParams.get('liked') || '').trim();
    const excludeSlugs = excludeRaw
      ? excludeRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 32)
      : [];
    const likedSlugs = likedRaw
      ? likedRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 32)
      : [];
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const result = await analyzeClayTasteAndRecommend(env, feed.games, {
      handle,
      token,
      refresh,
      limit: 6,
      excludeSlugs,
      likedSlugs,
    });
    return jsonResponse(result, result.ok ? 200 : 404);
  }

  // 1c. Lightweight live games total count (matches /games catalog exactly)
  if (path === '/api/v1/games/count' && request.method === 'GET') {
    const count = await getLiveTotalGamesCount(env, url.origin, today);
    return jsonResponse({ ok: true, count }, 200, { 'cache-control': 'public, max-age=60' });
  }

  // 2. Unified Live Play Feed (D1 Path 1 + Path 2 + live Clay public experiences)
  if (path === '/api/v1/feed' && request.method === 'GET') {
    const includeClay = url.searchParams.get('includeClay') !== '0';
    const limitRaw = Number(url.searchParams.get('limit') ?? 260);
    const limit = Math.max(1, Math.min(1000, Number.isFinite(limitRaw) ? limitRaw : 260));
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

  // 2b. Live Playable Games Directory (/games, /games/like/:slug, /games/:category, and /play)
  if (
    (path === '/games' || path === '/games/' || path === '/play' || path === '/play/') &&
    request.method === 'GET'
  ) {
    const feed = await fetchMergedFeed(env, url.origin, today, 1000, true);
    const initialQuery = (url.searchParams.get('q') || '').trim().slice(0, 80);

    // Deterministic Daily Challenge rotation across flagship daily-seed titles
    const dailyPool = [
      'swingverse',
      'low-sun',
      'polytrack',
      'slow-roads',
      'earth-modded',
      'tetrio',
      'pocket-isles',
    ];
    const dayIndex = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
    const preferredSlug = dailyPool[((dayIndex % dailyPool.length) + dailyPool.length) % dailyPool.length];
    const dailyGame =
      feed.games.find((g) => g.slug === preferredSlug) ||
      feed.games.find((g) => g.slug === 'swingverse') ||
      feed.games[0] ||
      null;

    let dailyGhosts: GhostRow[] = [];
    if (dailyGame && env.REGISTRY_DB) {
      try {
        const gRows = await env.REGISTRY_DB.prepare(
          `SELECT * FROM ghost_runs WHERE slug = ? AND seed = ? ORDER BY score DESC, elapsed_ms ASC LIMIT 3`
        )
          .bind(dailyGame.slug, today)
          .all<GhostRow>();
        dailyGhosts = gRows.results;
      } catch {
        dailyGhosts = [];
      }
    }

    return new Response(
      renderGamesDirectoryHtml(feed.games, today, {
        origin: url.origin,
        initialQuery,
        allCount: feed.games.length,
        dailyChallenge: dailyGame ? { game: dailyGame, ghosts: dailyGhosts } : null,
      }),
      {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=30',
        },
      }
    );
  }

  // 2c. Auto-generated Semantic "Games Like X" Pages (/games/like/:slug)
  if (path.startsWith('/games/like/') && request.method === 'GET') {
    const rawSlug = decodeURIComponent(path.slice('/games/like/'.length).replace(/\/+$/, ''));
    const targetSlug = slugify(rawSlug);
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const anchor = feed.games.find((g) => g.slug === targetSlug);
    if (!anchor) {
      return Response.redirect(`${url.origin}/games`, 302);
    }
    const related = await findRelatedGames(env, anchor, feed.games, 18);
    const initialQuery = (url.searchParams.get('q') || '').trim().slice(0, 80);
    return new Response(
      renderGamesDirectoryHtml(
        related.map((r) => r.game),
        today,
        {
          origin: url.origin,
          initialQuery,
          allCount: feed.games.length,
          similarTo: {
            anchor,
            reasons: Object.fromEntries(related.map((r) => [r.game.slug, r.reason])),
          },
        }
      ),
      {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=60',
        },
      }
    );
  }

  // 2d. Ranking of the people behind the games
  if (path === '/games/creators' || path === '/games/creators/' || path === '/creators/') {
    return Response.redirect(`${url.origin}/creators`, 301);
  }
  if (path === '/creators' && (request.method === 'GET' || request.method === 'HEAD')) {
    const [feed, plays] = await Promise.all([
      fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true),
      fetchPlayCounts(env.REGISTRY_DB),
    ]);
    const html = renderCreatorsPageHtml(rankCreators(feed.games), url.origin, rankingUpdatedOn(feed.games), plays);
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    });
  }

  // 2d-2. The badge a ranked creator can put on their own site, and the page with its code
  if (path === '/badge' && (request.method === 'GET' || request.method === 'HEAD')) {
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const html = renderBadgePageHtml(rankCreators(feed.games), findCreator(url.searchParams.get('x') ?? ''), url.origin);
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
    });
  }
  const badge = /^\/badge\/([^/]+)\.svg$/.exec(path);
  if (badge && (request.method === 'GET' || request.method === 'HEAD')) {
    const creator = findCreator(badge[1]);
    if (!creator) return null; // The worker answers with the 404 page.
    const ranks = await badgeRanks(env, url.origin, today);
    return new Response(request.method === 'HEAD' ? null : renderBadgeSvg(ranks?.get(creator.x) ?? null), {
      status: 200,
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        // Without the ranking the badge has no rank, so ask again soon.
        'cache-control': `public, max-age=${ranks ? 3600 : 60}`,
        'cross-origin-resource-policy': 'cross-origin',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  // 2e. One creator: a sourced profile for some, their games for everyone else
  if (path.startsWith('/creators/') && (request.method === 'GET' || request.method === 'HEAD')) {
    const creator = findCreator(path.slice('/creators/'.length).replace(/\/+$/, ''));
    if (!creator) return null; // The worker answers with the 404 page.
    if (path !== creatorPath(creator)) return Response.redirect(`${url.origin}${creatorPath(creator)}`, 301);
    const [feed, plays] = await Promise.all([
      fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true),
      fetchPlayCounts(env.REGISTRY_DB),
    ]);
    const ranking = rankCreators(feed.games);
    const index = ranking.findIndex((entry) => entry.creator === creator);
    if (index < 0) return null;
    const html = renderCreatorPageHtml(ranking, index, url.origin, plays);
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    });
  }

  if (path.startsWith('/games/') && request.method === 'GET') {
    const catSlug = decodeURIComponent(path.slice('/games/'.length).replace(/\/+$/, ''));
    const hub = findCategoryHub(catSlug);
    if (!hub) return null; // The worker answers with the 404 page.
    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
    const filtered = feed.games.filter((g) => hub.match(g));
    // Showing every game instead is fine for a genre, but would call them all AI-made here.
    const gamesToRender = filtered.length > 0 || hub.notAGenre ? filtered : feed.games;
    const initialQuery = (url.searchParams.get('q') || '').trim().slice(0, 80);
    return new Response(
      renderGamesDirectoryHtml(gamesToRender, today, {
        origin: url.origin,
        category: hub,
        initialQuery,
        allCount: feed.games.length,
      }),
      {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=30',
        },
      }
    );
  }

  // 3. Path 1: submit a game by URL. It waits for the owner's approval and can never change an existing game.
  if (path === '/api/v1/publish/url' && request.method === 'POST') {
    if (!env.REGISTRY_DB) {
      return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    }
    const requestOrigin = request.headers.get('origin');
    if (requestOrigin && requestOrigin !== url.origin) {
      return jsonResponse({ ok: false, error: 'Submit games from the CAPSLOCK site.' }, 403);
    }
    try {
      const rawBody = await request.text();
      if (rawBody.length > 4096) return jsonResponse({ ok: false, error: 'That request is too large.' }, 413);
      const body = (JSON.parse(rawBody) ?? {}) as {
        url?: string;
        slug?: string;
        title?: string;
        tagline?: string;
        authorHandle?: string;
        tags?: string[];
      };

      const rawUrl = String(body.url ?? '').trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          return jsonResponse({ ok: false, error: 'URL must start with https:// or http://.' }, 400);
        }
        // "https://known-site.com@evil.com" opens evil.com, so refuse embedded credentials.
        if (parsedUrl.username || parsedUrl.password || rawUrl.length > 500) {
          return jsonResponse({ ok: false, error: 'Enter a valid game URL.' }, 400);
        }
      } catch {
        return jsonResponse({ ok: false, error: 'Enter a valid game URL.' }, 400);
      }

      const isClay = /(^|\.)clay\.(now|wrong\.systems)$/.test(parsedUrl.hostname.toLowerCase());
      const clayExpSlug = isClay ? parsedUrl.searchParams.get('exp')?.trim() || '' : '';

      let title = String(body.title ?? '').trim();
      let tagline = String(body.tagline ?? '').trim();
      let thumbnailUrl: string | null = null;
      let manifestJson: string | null = null;
      let hasLiveControls = isClay;
      let authorHandle = isClay ? 'clay' : 'indie';
      if (body.authorHandle) {
        const author = checkPlayerName(body.authorHandle);
        if (!author.ok) return jsonResponse({ ok: false, error: author.error }, 422);
        authorHandle = author.name;
      }

      const conflict = await findUrlConflict(env.REGISTRY_DB, parsedUrl.toString());
      if (conflict) return jsonResponse({ ok: false, error: conflict }, 409);
      // Claimed before the lookups below, since those fetch pages chosen by the caller.
      if (!(await claimPostSlot(env.REGISTRY_DB, request))) {
        return jsonResponse({ ok: false, error: 'Too many submissions from your network. Try again in 10 minutes.' }, 429, { 'retry-after': '600' });
      }

      // Probe optional /.well-known/capslock.json (or Clay native manifest endpoint)
      const manifestProbeUrl =
        isClay && clayExpSlug
          ? `https://clay.wrong.systems/api/v1/experiences/${encodeURIComponent(clayExpSlug)}/capslock.json`
          : `${parsedUrl.origin}/.well-known/capslock.json`;

      try {
        const mResp = await fetch(manifestProbeUrl, {
          headers: { 'user-agent': 'CAPSLOCK-Registry/0.1 (+https://capslock.run)' },
          signal: AbortSignal.timeout(6000),
        });
        if (mResp.ok) {
          const manifest = (await mResp.json()) as {
            title?: string;
            tagline?: string;
            author?: string;
            artwork?: { cover?: string };
            liveOps?: { controls?: unknown[] };
          };
          const serialized = JSON.stringify(manifest);
          if (serialized.length <= 20_000) manifestJson = serialized;
          if (!title && manifest.title) title = String(manifest.title).trim();
          if (!tagline && manifest.tagline) tagline = String(manifest.tagline).trim();
          const author = checkPlayerName(manifest.author);
          if (author.ok) authorHandle = author.name;
          if (manifest.artwork?.cover) thumbnailUrl = String(manifest.artwork.cover);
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
            signal: AbortSignal.timeout(6000),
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
      if (hasBlockedLanguage(`${finalTitle} ${tagline}`)) {
        return jsonResponse({ ok: false, error: 'That title or description is not allowed.' }, 422);
      }
      if (thumbnailUrl && !/^https:\/\//i.test(thumbnailUrl)) thumbnailUrl = null;

      let slug = slugify(String(body.slug || clayExpSlug || finalTitle));
      const liveClaySlugs = (await fetchClayLiveGames(url.origin, today)).map((g) => g.slug);
      if (clayExpSlug && liveClaySlugs.includes(clayExpSlug)) {
        return jsonResponse({ ok: false, error: 'That game is already on CAPSLOCK.' }, 409);
      }
      if (liveClaySlugs.includes(slug) || (await isSlugTaken(env.REGISTRY_DB, slug))) {
        if (body.slug) return jsonResponse({ ok: false, error: 'That short name is taken. Try another one.' }, 409);
        slug = `${slug.slice(0, 42)}-${crypto.randomUUID().slice(0, 5)}`;
      }

      const sourceKind: 'clay' | 'url' = isClay ? 'clay' : 'url';
      const tags = Array.isArray(body.tags) && body.tags.length > 0
        ? body.tags.slice(0, 8).map((t) => String(t).slice(0, 32)).filter((t) => !hasBlockedLanguage(t))
        : [isClay ? 'clay' : 'web', ...(hasLiveControls ? ['live-sliders'] : []), 'daily-seed'];

      const saved = await saveSubmission(env.REGISTRY_DB, {
        slug,
        title: finalTitle,
        tagline: tagline.slice(0, 220),
        author_handle: authorHandle,
        source_kind: sourceKind,
        play_url: parsedUrl.toString(),
        remix_url: buildClayRemixUrl(parsedUrl.toString(), sourceKind, slug),
        thumbnail_url: thumbnailUrl,
        manifest_json: manifestJson,
        tags_json: JSON.stringify(tags),
        has_live_controls: hasLiveControls ? 1 : 0,
        created_at: Date.now(),
      });
      if (!saved) return jsonResponse({ ok: false, error: 'Could not take that submission right now. Please try again later.' }, 503);
      return jsonResponse({ ok: true, status: 'pending', slug, title: finalTitle }, 202);
    } catch (err) {
      if (err instanceof SyntaxError) return jsonResponse({ ok: false, error: 'That request could not be read.' }, 400);
      console.error(JSON.stringify({ event: 'submission_error', message: String(err) }));
      return jsonResponse({ ok: false, error: 'Could not submit that game. Please try again.' }, 500);
    }
  }

  // 3b. Review queue, for the catalog owner only
  if (path === '/api/v1/submissions' && (request.method === 'GET' || request.method === 'POST')) {
    if (!env.REGISTRY_DB) return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Only the CAPSLOCK owner can review games.' }, 403);
    }
    if (request.method === 'GET') {
      return jsonResponse({ ok: true, submissions: await listSubmissions(env.REGISTRY_DB) });
    }
    const body = (await request.json().catch(() => null)) as { action?: string; slug?: string; playUrl?: string } | null;
    const slug = String(body?.slug ?? '');
    const playUrl = String(body?.playUrl ?? '');
    if (body?.action === 'reject') {
      return (await rejectSubmission(env.REGISTRY_DB, slug, playUrl))
        ? jsonResponse({ ok: true })
        : jsonResponse({ ok: false, error: 'That submission is no longer waiting.' }, 404);
    }
    if (body?.action !== 'approve') return jsonResponse({ ok: false, error: 'Unknown action.' }, 400);
    if (!(await approveSubmission(env.REGISTRY_DB, slug, playUrl))) {
      return jsonResponse({ ok: false, error: 'That submission is no longer waiting, or its short name is taken.' }, 409);
    }
    invalidateGamesCountCache();
    const game = await findGameBySlug(env, slug, url.origin, today);
    if (game) await upsertSingleGameEmbedding(env, game);
    return jsonResponse({ ok: true, playPageUrl: `${url.origin}/play/${encodeURIComponent(slug)}` });
  }

  // 3c. Other places to play a game, for the catalog owner only. Saving replaces the whole list.
  if (path === '/api/v1/game-links' && (request.method === 'GET' || request.method === 'POST')) {
    if (!env.REGISTRY_DB) return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Only the CAPSLOCK owner can edit play links.' }, 403);
    }
    const body =
      request.method === 'POST'
        ? ((await request.json().catch(() => null)) as { slug?: unknown; links?: unknown } | null)
        : { slug: url.searchParams.get('slug') };
    const game = typeof body?.slug === 'string' && body.slug ? await findGameBySlug(env, body.slug, url.origin, today) : null;
    if (!game) return jsonResponse({ ok: false, error: 'No game has that short name.' }, 404);
    const { slug, title } = game; // Not always the name that was sent, because an old one also finds the game.
    const withLabels = (list: GameLink[]) => list.map((link) => ({ ...link, label: platformLabel(link.platform) }));
    if (request.method === 'GET') {
      return jsonResponse({ ok: true, slug, title, links: withLabels(await loadGameLinks(env.REGISTRY_DB, slug)) });
    }
    const links = checkGameLinks((body as { links?: unknown }).links, game.playUrl);
    if (!links.ok) return jsonResponse({ ok: false, error: links.error }, 422);
    await saveGameLinks(env.REGISTRY_DB, slug, links.value);
    return jsonResponse({ ok: true, slug, title, links: withLabels(links.value), playPageUrl: game.playPageUrl });
  }

  // 3c-2. A game's seven daily goals, for the catalog owner only. Saving replaces all of them.
  if (path === '/api/v1/game-goals' && (request.method === 'GET' || request.method === 'POST')) {
    if (!env.REGISTRY_DB) return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Only the CAPSLOCK owner can edit daily goals.' }, 403);
    }
    const body =
      request.method === 'POST'
        ? ((await request.json().catch(() => null)) as { slug?: unknown; goals?: unknown } | null)
        : { slug: url.searchParams.get('slug') };
    const game = typeof body?.slug === 'string' && body.slug ? await findGameBySlug(env, body.slug, url.origin, today) : null;
    if (!game) return jsonResponse({ ok: false, error: 'No game has that short name.' }, 404);
    const { slug, title } = game; // Not always the name that was sent, because an old one also finds the game.
    if (canPostResults(slug)) {
      return jsonResponse({ ok: false, error: `${title} already has a checked top 10 every day.` }, 409);
    }
    if (request.method === 'GET') {
      return jsonResponse({ ok: true, slug, title, goals: await loadGoals(env.REGISTRY_DB, slug) });
    }
    const goals = checkGoals((body as { goals?: unknown }).goals);
    if (!goals.ok) return jsonResponse({ ok: false, error: goals.error }, 422);
    await saveGoals(env.REGISTRY_DB, slug, goals.value);
    return jsonResponse({ ok: true, slug, title, goals: goals.value });
  }

  // 3d. Private report links, for the catalog owner only. A link's code is sent once, when it is made.
  if (path === '/api/v1/creator-reports' && (request.method === 'GET' || request.method === 'POST')) {
    if (!env.REGISTRY_DB) return jsonResponse({ ok: false, error: 'Registry database not configured.' }, 503);
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Only the CAPSLOCK owner can manage creator reports.' }, 403);
    }
    if (request.method === 'GET') {
      const links = await listReportLinks(env.REGISTRY_DB);
      const creators = CREATORS.map((c) => ({ x: c.x, name: creatorName(c), linkMadeAt: links.get(c.x) ?? null }));
      return jsonResponse({ ok: true, creators });
    }
    const body = (await request.json().catch(() => null)) as { action?: unknown; creator?: unknown } | null;
    const creator = typeof body?.creator === 'string' ? findCreator(body.creator) : null;
    if (!creator) return jsonResponse({ ok: false, error: 'That creator is not in the creators list.' }, 404);
    if (body?.action === 'create') {
      const token = await createReportLink(env.REGISTRY_DB, creator);
      return jsonResponse({ ok: true, url: `${url.origin}/report/${token}` });
    }
    if (body?.action === 'turn-off') {
      await turnOffReportLink(env.REGISTRY_DB, creator);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'Unknown action.' }, 400);
  }

  // 3e. A creator's private report
  const report = REPORT_PATH.exec(path);
  if (report && env.REGISTRY_DB && (request.method === 'GET' || request.method === 'HEAD')) {
    const db = env.REGISTRY_DB;
    try {
      const creator = findCreator((await findReportOwner(db, report[1])) ?? '');
      if (!creator) return null; // The worker answers with the 404 page.
      const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);
      const entry = rankCreators(feed.games).find((e) => e.creator === creator);
      const games = entry ? [...entry.games, ...entry.remixes] : [];
      const [stats, since, links, goals] = await Promise.all([
        fetchGameStats(db, games.map((g) => g.slug)),
        clicksCountedSince(db),
        Promise.all(games.map((g) => loadGameLinks(db, g.slug))),
        Promise.all(games.map((g) => loadGoals(db, g.slug))),
      ]);
      const rows = games.map((g, i) => ({ slug: g.slug, title: g.title, links: links[i], hasGoals: goals[i].length > 0, stats: stats.get(g.slug.toLowerCase())! }));
      const html = renderReportPageHtml(creator, rows, since);
      return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers: REPORT_HEADERS });
    } catch {
      return new Response('The report is not available right now. Try again in a few minutes.', {
        status: 503,
        headers: { ...REPORT_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
      });
    }
  }

  // 4. Path 2: Instant Static R2 Bundle Hosting (for vibecoders & game jams)
  if (path === '/api/v1/publish/bundle' && request.method === 'POST') {
    if (!env.REGISTRY_DB || !env.BUILDS) {
      return jsonResponse({ ok: false, error: 'Registry or builds bucket not configured.' }, 503);
    }
    // Hosts arbitrary HTML on this domain and can replace a game, so it stays owner-only until creator accounts exist.
    if (!(await isCatalogOwner(request, env))) {
      return jsonResponse({ ok: false, error: 'Bundle uploads are closed for now. Host your game elsewhere and submit its URL.' }, 403);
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
      invalidateGamesCountCache();

      const bundleRow = await env.REGISTRY_DB.prepare('SELECT * FROM games WHERE slug = ?')
        .bind(slug)
        .first<GameRow>();
      if (bundleRow) {
        await upsertSingleGameEmbedding(env, rowToFeedItem(bundleRow, url.origin, today));
      }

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

    // Results are posted through /api/v1/challenges, from runs the server has replayed.
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, { allow: 'GET' });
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

  // 6b. Runs the server replays and times itself
  const runResponse = await handleRunRoutes(request, env.REGISTRY_DB, url.origin, today);
  if (runResponse) return runResponse;

  // 6c. Player challenges: post a checked run, share it as /r/:id, and preview it as /r/:id/card.png
  if (path === '/api/v1/challenges' && request.method === 'POST') {
    return createChallenge(request, env.REGISTRY_DB, url.origin, today, (slug) => findGameBySlug(env, slug, url.origin, today));
  }

  // 6d. Today's top 10 as HTML rows, so an open game page can refresh them
  if (path.startsWith('/api/v1/boards/') && request.method === 'GET') {
    const slug = path.slice('/api/v1/boards/'.length);
    const kind = resultKind(slug);
    if (!kind) return new Response('Not found', { status: 404 });
    const player = readPlayer(url.searchParams.get('player'));
    try {
      const rows = await loadBoard(env.REGISTRY_DB, slug, today, kind, player);
      return new Response(renderBoardRows(rows, player, escapeHtml), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    } catch {
      return new Response('Unavailable', { status: 503 });
    }
  }

  let challenge: Challenge | null = null;
  if (path.startsWith('/r/') && (request.method === 'GET' || request.method === 'HEAD')) {
    const match = CHALLENGE_PATH.exec(path);
    challenge = match ? await loadChallenge(env.REGISTRY_DB, match[1]).catch(() => null) : null;
    if (!challenge) return match?.[2] ? new Response('Not found', { status: 404 }) : Response.redirect(`${url.origin}/games`, 302);
    if (match?.[2]) return serveChallengeCard(request, env, challenge, url.origin, today);
  }

  // 7. Playable Landing Card (/play/:slug, or /r/:id for a challenge) + GEO Markdown Twin (/play/:slug.md)
  if ((path.startsWith('/play/') && request.method === 'GET') || challenge) {
    const rawSegment = challenge ? challenge.slug : decodeURIComponent(path.slice('/play/'.length).replace(/\/+$/, ''));
    const isMarkdown = rawSegment.endsWith('.md');
    const cleanRaw = isMarkdown ? rawSegment.slice(0, -3) : rawSegment;
    const slug = slugify(cleanRaw);

    let game: FeedGameItem | null = null;
    let ghosts: GhostRow[] = [];

    const feed = await fetchMergedFeed(env, url.origin, today, FULL_LIBRARY_LIMIT, true);

    if (env.REGISTRY_DB) {
      const row = await env.REGISTRY_DB.prepare('SELECT * FROM games WHERE slug = ? AND removed_at IS NULL')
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
      game = feed.games.find((g) => g.slug === slug) ?? null;
    }

    const newSlug = game ? null : renamedTo(slug);
    if (newSlug) {
      const location = `${url.origin}/play/${newSlug}${isMarkdown ? '.md' : ''}${url.search}`;
      // Not cached for long, because the game that really has the old name could be added one day.
      return new Response(null, { status: 301, headers: { location, 'cache-control': 'public, max-age=3600' } });
    }

    if (!game) {
      return null; // The worker answers with the 404 page.
    }

    if (challenge && challenge.seed !== today) {
      game = { ...game, dailySeedUrl: buildDailySeedUrl(game.playUrl, game.sourceKind, game.slug, challenge.seed) };
    }

    if (challenge && canPostResults(game.slug)) {
      // Lets the game show who to beat. It has no effect on how a run is checked.
      const target = new URL(game.dailySeedUrl);
      target.searchParams.set('rival', challenge.handle);
      target.searchParams.set('target', String(challenge.value));
      game = { ...game, dailySeedUrl: target.toString() };
    }

    const categories = inferGameCategories(game);
    const boardKind = resultKind(game.slug);
    const [relatedGames, board, links, goals] = await Promise.all([
      findRelatedGames(env, game, feed.games, 6),
      boardKind ? loadBoard(env.REGISTRY_DB, game.slug, today, boardKind).catch(() => []) : [],
      loadGameLinks(env.REGISTRY_DB, game.slug).catch(() => []), // The page works without them.
      loadGoals(env.REGISTRY_DB, game.slug).catch(() => []),
    ]);

    if (isMarkdown) {
      return new Response(renderPlayMarkdown(game, url.origin, today, categories, relatedGames, links), {
        status: 200,
        headers: {
          'content-type': 'text/markdown; charset=utf-8',
          'cache-control': 'public, max-age=300',
        },
      });
    }

    return new Response(
      renderPlayPageHtml(game, ghosts, today, {
        origin: url.origin,
        relatedGames,
        categories,
        canPost: canPostResults(game.slug),
        challenge,
        board,
        links,
        goals,
      }),
      {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=30',
        },
      }
    );
  }

  return null;
}
