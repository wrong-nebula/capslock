import type { D1DatabaseLike, FeedGameItem } from './registry';

export interface WorkersAiLike {
  run(model: string, input: { text: string[] }): Promise<{ data?: number[][] }>;
}

export interface EmbeddingsEnv {
  REGISTRY_DB?: D1DatabaseLike;
  AI?: WorkersAiLike;
}

export const EMBEDDING_MODEL = '@cf/baai/bge-small-en-v1.5';

interface EmbeddingRow {
  slug: string;
  vector_json: string;
  text_hash: string;
  updated_at: number;
}

// Isolate-scoped RAM cache: ~181 KB for 118 games x 384 float32s.
// Cosine similarity over 118 games in Worker RAM runs in < 0.15ms.
let ramVectors: Map<string, Float32Array> | null = null;
let ramHashes: Map<string, string> | null = null;
let ramLoadedAt = 0;
const RAM_TTL_MS = 5 * 60 * 1000;

export function invalidateEmbeddingRamCache(): void {
  ramVectors = null;
  ramHashes = null;
  ramLoadedAt = 0;
}

export function buildGameEmbeddingText(game: FeedGameItem): string {
  const features: string[] = [];
  if (game.hasLiveControls) features.push('live physics sliders interactive parameters');
  if (game.hasDailySeed) features.push('daily seed rival ghost speedrun leaderboard');
  if (game.sourceKind === 'clay') features.push('Clay WebGPU creative sandbox remixable');
  if (game.platform === 'itch') features.push('indie itch.io HTML5 game jam');
  return [
    game.title,
    game.tagline,
    `Genre: ${game.genre}`,
    `Platform: ${game.platform}`,
    `Creator: @${game.authorHandle}`,
    game.tags.length > 0 ? `Tags: ${game.tags.join(', ')}` : '',
    features.length > 0 ? `Features: ${features.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('. ')
    .slice(0, 900);
}

export function hashTextFast(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

export function normalizeVector(raw: number[] | Float32Array): Float32Array {
  const out = new Float32Array(raw.length);
  let norm = 0;
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i] || 0;
    out[i] = v;
    norm += v * v;
  }
  const inv = norm > 0 ? 1 / Math.sqrt(norm) : 1;
  for (let i = 0; i < out.length; i++) out[i] *= inv;
  return out;
}

export function dotUnit(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) sum += a[i] * b[i];
  return sum;
}

export function serializeVectorCompact(vec: Float32Array): string {
  const rounded = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    rounded[i] = Math.round(vec[i] * 10000) / 10000;
  }
  return JSON.stringify(rounded);
}

export async function embedTexts(ai: WorkersAiLike | undefined, texts: string[]): Promise<Float32Array[] | null> {
  if (!ai || texts.length === 0) return null;
  try {
    const cleaned = texts.map((t) => t.trim().slice(0, 900) || 'web game');
    const res = await ai.run(EMBEDDING_MODEL, { text: cleaned });
    if (!res?.data || !Array.isArray(res.data) || res.data.length !== cleaned.length) {
      return null;
    }
    return res.data.map((vec) => normalizeVector(vec));
  } catch (err) {
    console.error(JSON.stringify({ event: 'workers_ai_embed_error', message: String(err) }));
    return null;
  }
}

export async function loadAllGameEmbeddings(
  env: EmbeddingsEnv,
  forceReload = false
): Promise<{ vectors: Map<string, Float32Array>; hashes: Map<string, string> }> {
  const now = Date.now();
  if (!forceReload && ramVectors && ramHashes && now - ramLoadedAt < RAM_TTL_MS) {
    return { vectors: ramVectors, hashes: ramHashes };
  }

  const vectors = new Map<string, Float32Array>();
  const hashes = new Map<string, string>();
  if (!env.REGISTRY_DB) {
    return { vectors, hashes };
  }

  try {
    const res = await env.REGISTRY_DB.prepare(
      `SELECT slug, vector_json, text_hash, updated_at FROM game_embeddings`
    ).all<EmbeddingRow>();
    for (const row of res.results) {
      try {
        const arr = JSON.parse(row.vector_json) as number[];
        if (Array.isArray(arr) && arr.length > 0) {
          vectors.set(row.slug, normalizeVector(arr));
          hashes.set(row.slug, row.text_hash);
        }
      } catch {
        // skip malformed vector row
      }
    }
  } catch {
    // Table may not be migrated yet; gracefully degrade to lexical search
    return { vectors, hashes };
  }

  ramVectors = vectors;
  ramHashes = hashes;
  ramLoadedAt = now;
  return { vectors, hashes };
}

export async function upsertSingleGameEmbedding(env: EmbeddingsEnv, game: FeedGameItem): Promise<boolean> {
  if (!env.AI || !env.REGISTRY_DB) return false;
  const text = buildGameEmbeddingText(game);
  const textHash = hashTextFast(text);
  const embedded = await embedTexts(env.AI, [text]);
  if (!embedded || !embedded[0]) return false;
  const vec = embedded[0];
  try {
    await env.REGISTRY_DB.prepare(
      `INSERT INTO game_embeddings (slug, model, dims, vector_json, text_hash, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET
         model = excluded.model,
         dims = excluded.dims,
         vector_json = excluded.vector_json,
         text_hash = excluded.text_hash,
         updated_at = excluded.updated_at`
    )
      .bind(game.slug, EMBEDDING_MODEL, vec.length, serializeVectorCompact(vec), textHash, Date.now())
      .run();
    if (ramVectors && ramHashes) {
      ramVectors.set(game.slug, vec);
      ramHashes.set(game.slug, textHash);
    }
    return true;
  } catch {
    return false;
  }
}

export async function reindexGameEmbeddings(
  env: EmbeddingsEnv,
  games: FeedGameItem[],
  forceAll = false
): Promise<{ total: number; embedded: number; skipped: number; failed: number; elapsedMs: number }> {
  const started = Date.now();
  if (!env.AI || !env.REGISTRY_DB) {
    return { total: games.length, embedded: 0, skipped: games.length, failed: 0, elapsedMs: 0 };
  }

  const { hashes } = await loadAllGameEmbeddings(env, true);
  const todo: Array<{ game: FeedGameItem; text: string; hash: string }> = [];
  let skipped = 0;

  for (const game of games) {
    const text = buildGameEmbeddingText(game);
    const hash = hashTextFast(text);
    if (!forceAll && hashes.get(game.slug) === hash) {
      skipped++;
      continue;
    }
    todo.push({ game, text, hash });
  }

  let embeddedCount = 0;
  let failed = 0;
  const BATCH_SIZE = 32;

  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    const slice = todo.slice(i, i + BATCH_SIZE);
    const vecs = await embedTexts(
      env.AI,
      slice.map((item) => item.text)
    );
    if (!vecs) {
      failed += slice.length;
      continue;
    }
    const now = Date.now();
    for (let j = 0; j < slice.length; j++) {
      const item = slice[j];
      const vec = vecs[j];
      if (!vec) {
        failed++;
        continue;
      }
      try {
        await env.REGISTRY_DB.prepare(
          `INSERT INTO game_embeddings (slug, model, dims, vector_json, text_hash, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(slug) DO UPDATE SET
             model = excluded.model,
             dims = excluded.dims,
             vector_json = excluded.vector_json,
             text_hash = excluded.text_hash,
             updated_at = excluded.updated_at`
        )
          .bind(item.game.slug, EMBEDDING_MODEL, vec.length, serializeVectorCompact(vec), item.hash, now)
          .run();
        embeddedCount++;
      } catch {
        failed++;
      }
    }
  }

  invalidateEmbeddingRamCache();
  await loadAllGameEmbeddings(env, true);

  return {
    total: games.length,
    embedded: embeddedCount,
    skipped,
    failed,
    elapsedMs: Date.now() - started,
  };
}

function lexicalScore(game: FeedGameItem, queryLower: string, tokens: string[]): number {
  const title = game.title.toLowerCase();
  const slug = game.slug.toLowerCase();
  const hay = `${title} ${slug} ${game.tagline.toLowerCase()} ${game.authorHandle.toLowerCase()} ${game.tags.join(' ').toLowerCase()} ${game.platform.toLowerCase()}`;

  if (title === queryLower || slug === queryLower) return 1.0;
  if (title.startsWith(queryLower) || slug.startsWith(queryLower)) return 0.92;
  if (title.includes(queryLower)) return 0.8;
  if (hay.includes(queryLower)) return 0.62;

  let matched = 0;
  let titleHits = 0;
  for (const tok of tokens) {
    if (title.includes(tok)) {
      matched++;
      titleHits++;
    } else if (hay.includes(tok)) {
      matched++;
    }
  }
  if (matched === 0) return 0;
  const ratio = matched / tokens.length;
  return Math.min(0.75, ratio * 0.55 + (titleHits / tokens.length) * 0.2);
}

export interface HybridSearchHit {
  slug: string;
  score: number;
  matchPct: number;
  lexicalScore: number;
  semanticScore: number;
  matchKind: 'exact' | 'hybrid' | 'semantic';
}

export async function hybridSearchGames(
  env: EmbeddingsEnv,
  games: FeedGameItem[],
  rawQuery: string,
  limit = 40
): Promise<{
  query: string;
  mode: 'hybrid' | 'lexical';
  vectorCount: number;
  elapsedMs: number;
  hits: HybridSearchHit[];
}> {
  const started = Date.now();
  const query = rawQuery.trim();
  const queryLower = query.toLowerCase();
  const tokens = queryLower.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
  if (!query || tokens.length === 0) {
    return { query, mode: 'lexical', vectorCount: 0, elapsedMs: 0, hits: [] };
  }

  const { vectors } = await loadAllGameEmbeddings(env);
  let queryVec: Float32Array | null = null;
  if (vectors.size > 0 && env.AI) {
    const res = await embedTexts(env.AI, [query]);
    if (res && res[0]) queryVec = res[0];
  }

  const hits: HybridSearchHit[] = [];
  for (const game of games) {
    const lex = lexicalScore(game, queryLower, tokens);
    const vec = vectors.get(game.slug);
    const semRaw = queryVec && vec ? dotUnit(queryVec, vec) : 0;
    // BGE-small cosine similarities for relevant pairs typically sit in [0.45, 0.74]
    const semNorm = semRaw > 0.44 ? Math.min(1, (semRaw - 0.44) / 0.24) : 0;

    if (lex <= 0 && semNorm < 0.25) continue;

    const combined =
      queryVec && vec
        ? lex > 0
          ? 0.48 * lex + 0.52 * semNorm + 0.16
          : semNorm * 0.90
        : lex;

    const matchPct = Math.max(58, Math.min(99, Math.round(combined * 96)));
    const matchKind: HybridSearchHit['matchKind'] =
      lex >= 0.8 ? 'exact' : lex > 0 && semNorm >= 0.30 ? 'hybrid' : semNorm >= 0.25 ? 'semantic' : 'exact';

    hits.push({
      slug: game.slug,
      score: Number(combined.toFixed(4)),
      matchPct,
      lexicalScore: Number(lex.toFixed(3)),
      semanticScore: Number(semRaw.toFixed(3)),
      matchKind,
    });
  }

  hits.sort((a, b) => b.score - a.score);
  return {
    query,
    mode: queryVec ? 'hybrid' : 'lexical',
    vectorCount: vectors.size,
    elapsedMs: Math.max(1, Date.now() - started),
    hits: hits.slice(0, limit),
  };
}

export async function findRelatedGames(
  env: EmbeddingsEnv,
  target: FeedGameItem,
  allGames: FeedGameItem[],
  limit = 6
): Promise<Array<{ game: FeedGameItem; matchPct: number; reason: string }>> {
  const { vectors } = await loadAllGameEmbeddings(env);
  const targetVec = vectors.get(target.slug);
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase()));

  const scored: Array<{ game: FeedGameItem; score: number; sharedTag: string | null; viaVector: boolean }> = [];

  for (const candidate of allGames) {
    if (candidate.slug === target.slug) continue;
    let sharedTag: string | null = null;
    let tagOverlap = 0;
    for (const t of candidate.tags) {
      const low = t.toLowerCase();
      if (targetTags.has(low) && low !== 'web' && low !== 'itch' && low !== 'indie') {
        tagOverlap++;
        if (!sharedTag) sharedTag = t;
      }
    }

    const candVec = vectors.get(candidate.slug);
    let score = tagOverlap * 0.24 + (candidate.platform === target.platform ? 0.12 : 0);
    let viaVector = false;

    if (targetVec && candVec) {
      const sim = dotUnit(targetVec, candVec);
      score = sim * 0.85 + Math.min(0.25, tagOverlap * 0.08);
      viaVector = true;
    }

    if (score > 0.15) {
      scored.push({ game: candidate, score, sharedTag, viaVector });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => {
    const pct = item.viaVector
      ? Math.max(68, Math.min(98, Math.round(((item.score - 0.35) / 0.55) * 98)))
      : Math.max(65, Math.min(92, Math.round(item.score * 90 + 55)));
    const reason = item.sharedTag
      ? `Similar ${item.sharedTag} feel`
      : item.game.sourceKind === 'clay' && target.sourceKind === 'clay'
        ? 'Live WebGPU on Clay'
        : 'Similar gameplay vibe';
    return { game: item.game, matchPct: pct, reason };
  });
}
