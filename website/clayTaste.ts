import type { D1DatabaseLike, FeedGameItem } from './registry';
import {
  dotUnit,
  embedTexts,
  loadAllGameEmbeddings,
  normalizeVector,
  serializeVectorCompact,
  type EmbeddingsEnv,
} from './embeddings';

export const CLAY_API_ORIGIN = 'https://clay.now';
const TASTE_CACHE_TTL_MS = 15 * 60 * 1000;

export interface ClayUserIdentity {
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  authenticated: boolean;
  clayProfileUrl: string;
}

export interface ClayTasteRecommendation {
  slug: string;
  title: string;
  tagline: string;
  authorHandle: string;
  platform: string;
  sourceKind: FeedGameItem['sourceKind'];
  playPageUrl: string;
  playUrl: string;
  remixUrl: string;
  thumbnailUrl: string | null;
  hasLiveControls: boolean;
  matchPct: number;
  reason: string;
}

export interface ClayTasteResponse {
  ok: true;
  profile: ClayUserIdentity;
  tasteAxes: string[];
  tasteSummary: string;
  signals: {
    dropsCount: number;
    experiencesCount: number;
    charmsCount: number;
    tasteNeighborsCount: number;
    studios: string[];
  };
  cached: boolean;
  recommendations: ClayTasteRecommendation[];
}

interface CuratedClayFallback {
  handle: string;
  displayName: string;
  bio: string;
  studios: string[];
  tags: string[];
  works: string[];
}

const CURATED_CLAY_FALLBACKS: Record<string, CuratedClayFallback> = {
  neilsonks: {
    handle: 'neilsonks',
    displayName: 'Neilson',
    bio: 'WebGPU rain, procedural salmon farm, and SDF raymarching playgrounds',
    studios: ['playground', '3d'],
    tags: ['webgpu', 'raymarching', '3d', 'procedural', 'simulation', 'physics'],
    works: ['WebGPU Rain', 'Procedural Salmon Farm', 'SDF Raymarching Playground'],
  },
  spite: {
    handle: 'spite',
    displayName: 'Jaume Sanchez',
    bio: 'Organic WebGL shaders, Codevember studies, fluid Kelp & Melt worlds',
    studios: ['playground', '3d'],
    tags: ['webgl', 'shaders', 'fluid', 'organic', 'generative', '3d'],
    works: ['Kelp Shader Study', 'Melt Surface Lab', 'Codevember WebGL'],
  },
  hana: {
    handle: 'hana',
    displayName: 'Hana',
    bio: 'Risograph print palettes, cyanotype washes, tactile puzzle and cozy worlds',
    studios: ['print', 'film'],
    tags: ['cozy', 'puzzle', 'atmospheric', 'art', 'tactile', 'relaxing'],
    works: ['Risograph Palette Lab', 'Cyanotype Wash', 'Paper Grain Study'],
  },
  ren: {
    handle: 'ren',
    displayName: 'Ren',
    bio: 'Glass crystal shaders, caustic light studies, and procedural 3D scenes',
    studios: ['3d', 'nodes'],
    tags: ['3d', 'shaders', 'crystal', 'lighting', 'procedural', 'sandbox'],
    works: ['Glass Crystal Shader', 'Caustic Light Study', 'Procedural 3D Scene'],
  },
  jules: {
    handle: 'jules',
    displayName: 'Jules',
    bio: 'Node graph recipes, generative textures, and experimental audio-visual toys',
    studios: ['nodes', 'playground'],
    tags: ['generative', 'sandbox', 'audio', 'synth', 'simulation', 'experimental'],
    works: ['Node Graph Recipes', 'Generative Textures', 'Audio Visual Toy'],
  },
};

export async function exchangeClayAuthCode(
  code: string
): Promise<{ ok: true; sessionToken: string; user: ClayUserIdentity } | { ok: false; error: string }> {
  try {
    const resp = await fetch(`${CLAY_API_ORIGIN}/api/v1/auth/exchange`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'CAPSLOCK-Play/0.1 (+https://capslock.run)',
      },
      body: JSON.stringify({ code }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      error?: string;
      sessionToken?: string;
      user?: { handle?: string; displayName?: string; bio?: string; avatarUrl?: string };
    };
    if (!resp.ok || !data.ok || !data.sessionToken || !data.user?.handle) {
      return { ok: false, error: data.error || 'Clay sign-in code expired. Try signing in again.' };
    }
    return {
      ok: true,
      sessionToken: data.sessionToken,
      user: {
        handle: data.user.handle,
        displayName: data.user.displayName || data.user.handle,
        bio: data.user.bio || '',
        avatarUrl: data.user.avatarUrl || '',
        authenticated: true,
        clayProfileUrl: `https://clay.now/@${encodeURIComponent(data.user.handle)}`,
      },
    };
  } catch (err) {
    return { ok: false, error: `Could not reach Clay auth: ${String(err)}` };
  }
}

export async function fetchClaySessionUser(token: string): Promise<ClayUserIdentity | null> {
  try {
    const resp = await fetch(`${CLAY_API_ORIGIN}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'user-agent': 'CAPSLOCK-Play/0.1 (+https://capslock.run)',
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      authenticated?: boolean;
      user?: { handle?: string; displayName?: string; bio?: string; avatarUrl?: string };
    };
    if (!data.authenticated || !data.user?.handle) return null;
    return {
      handle: data.user.handle,
      displayName: data.user.displayName || data.user.handle,
      bio: data.user.bio || '',
      avatarUrl: data.user.avatarUrl || '',
      authenticated: true,
      clayProfileUrl: `https://clay.now/@${encodeURIComponent(data.user.handle)}`,
    };
  } catch {
    return null;
  }
}

interface RawClaySignals {
  profile: ClayUserIdentity;
  studios: string[];
  tags: string[];
  titles: string[];
  neighborBios: string[];
  dropsCount: number;
  experiencesCount: number;
  charmsCount: number;
  tasteNeighborsCount: number;
}

async function fetchClaySignals(opts: { handle?: string; token?: string }): Promise<RawClaySignals | null> {
  let authedUser: ClayUserIdentity | null = null;
  if (opts.token) {
    authedUser = await fetchClaySessionUser(opts.token);
  }

  const handle = (authedUser?.handle || opts.handle || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);

  if (!handle) return null;

  const headers: Record<string, string> = {
    'user-agent': 'CAPSLOCK-Play/0.1 (+https://capslock.run)',
  };
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;

  const [profileResp, expResp, suggestResp] = await Promise.all([
    fetch(`${CLAY_API_ORIGIN}/api/v1/u/${encodeURIComponent(handle)}`, { headers }).catch(() => null),
    fetch(`${CLAY_API_ORIGIN}/api/v1/experiences?limit=60`, { headers }).catch(() => null),
    opts.token
      ? fetch(`${CLAY_API_ORIGIN}/api/v1/discover/suggestions`, { headers }).catch(() => null)
      : Promise.resolve(null),
  ]);

  let profile: ClayUserIdentity | null = authedUser;
  const studios = new Set<string>();
  const tags = new Set<string>();
  const titles: string[] = [];
  const neighborBios: string[] = [];
  let dropsCount = 0;
  let experiencesCount = 0;
  let charmsCount = 0;
  let tasteNeighborsCount = 0;

  if (profileResp && profileResp.ok) {
    const pData = (await profileResp.json()) as {
      profile?: { handle?: string; displayName?: string; bio?: string; avatarUrl?: string };
      drops?: Array<{ title?: string; summary?: string; kind?: string; tags?: string[] }>;
      charms?: Array<{ label?: string; prompt?: string; shapeClass?: string }>;
    };
    if (pData.profile?.handle) {
      profile = {
        handle: pData.profile.handle,
        displayName: pData.profile.displayName || pData.profile.handle,
        bio: pData.profile.bio || profile?.bio || '',
        avatarUrl: pData.profile.avatarUrl || profile?.avatarUrl || '',
        authenticated: Boolean(authedUser),
        clayProfileUrl: `https://clay.now/@${encodeURIComponent(pData.profile.handle)}`,
      };
    }
    if (Array.isArray(pData.drops)) {
      dropsCount = pData.drops.length;
      for (const d of pData.drops.slice(0, 20)) {
        if (d.kind) studios.add(d.kind);
        if (d.title) titles.push(d.title);
        if (d.summary) titles.push(d.summary.slice(0, 90));
        if (Array.isArray(d.tags)) {
          for (const t of d.tags) tags.add(String(t).toLowerCase());
        }
      }
    }
    if (Array.isArray(pData.charms)) {
      charmsCount = pData.charms.length;
      for (const ch of pData.charms.slice(0, 8)) {
        if (ch.label) titles.push(ch.label);
        if (ch.prompt) titles.push(ch.prompt.slice(0, 80));
        if (ch.shapeClass) tags.add(ch.shapeClass.toLowerCase());
      }
    }
  }

  if (expResp && expResp.ok) {
    const eData = (await expResp.json()) as {
      experiences?: Array<{
        slug?: string;
        title?: string;
        tagline?: string;
        ownerHandle?: string;
        kind?: string;
      }>;
    };
    const list = Array.isArray(eData.experiences) ? eData.experiences : [];
    const owned = list.filter((e) => (e.ownerHandle || '').toLowerCase() === handle);
    experiencesCount = owned.length;
    for (const e of owned.slice(0, 15)) {
      if (e.kind) studios.add(e.kind);
      if (e.title) titles.push(e.title);
      if (e.tagline) titles.push(e.tagline.slice(0, 100));
    }
  }

  if (suggestResp && suggestResp.ok) {
    const sData = (await suggestResp.json()) as {
      suggestedUsers?: Array<{ bio?: string; reason?: string }>;
      suggestedContent?: Array<{ title?: string; kind?: string; reason?: string }>;
    };
    if (Array.isArray(sData.suggestedUsers)) {
      tasteNeighborsCount = sData.suggestedUsers.length;
      for (const u of sData.suggestedUsers.slice(0, 5)) {
        if (u.bio) neighborBios.push(u.bio);
      }
    }
    if (Array.isArray(sData.suggestedContent)) {
      for (const item of sData.suggestedContent.slice(0, 6)) {
        if (item.kind) studios.add(item.kind);
        if (item.title) titles.push(item.title);
      }
    }
  }

  const curated = CURATED_CLAY_FALLBACKS[handle];
  if (!profile && curated) {
    profile = {
      handle: curated.handle,
      displayName: curated.displayName,
      bio: curated.bio,
      avatarUrl: '',
      authenticated: false,
      clayProfileUrl: `https://clay.now/@${encodeURIComponent(curated.handle)}`,
    };
    for (const s of curated.studios) studios.add(s);
    for (const t of curated.tags) tags.add(t);
    for (const w of curated.works) titles.push(w);
    experiencesCount = Math.max(experiencesCount, curated.works.length);
  }

  // Allow any new/quiet Clay account to still get tailored creative-tech picks
  if (!profile) {
    return null;
  }

  if (studios.size === 0) {
    studios.add('playground');
    studios.add('3d');
  }

  return {
    profile,
    studios: [...studios],
    tags: [...tags].slice(0, 16),
    titles: titles.slice(0, 20),
    neighborBios: neighborBios.slice(0, 5),
    dropsCount,
    experiencesCount,
    charmsCount,
    tasteNeighborsCount,
  };
}

function deriveTasteAxes(signals: RawClaySignals): { axes: string[]; summary: string; embedDoc: string } {
  const blob = [
    signals.profile.bio,
    signals.studios.join(' '),
    signals.tags.join(' '),
    signals.titles.join(' '),
    signals.neighborBios.join(' '),
  ]
    .join(' ')
    .toLowerCase();

  const axes: string[] = [];
  const axisRules: Array<{ label: string; keys: string[]; boostTerms: string }> = [
    {
      label: 'WebGPU & shaders',
      keys: ['webgpu', 'webgl', 'shader', 'raymarch', 'sdf', 'fluid', 'caustic', 'particles', 'playground'],
      boostTerms: 'WebGPU shaders interactive simulation sandbox fluid physics live sliders',
    },
    {
      label: '3D spatial worlds',
      keys: ['3d', 'stage', 'island', 'isles', 'flight', 'world', 'diorama', 'scene', 'glb', 'charm'],
      boostTerms: '3D exploration spatial flight driving scenic open world',
    },
    {
      label: 'Physics & simulation',
      keys: ['physics', 'sand', 'automata', 'swarm', 'gravity', 'rain', 'simulation', 'nodes', 'procedural'],
      boostTerms: 'physics sandbox falling sand cellular automata procedural simulation',
    },
    {
      label: 'Tactile & atmospheric',
      keys: ['film', 'print', 'riso', 'analog', 'kyoto', 'cozy', 'zen', 'lantern', 'ambient', 'music', 'synth'],
      boostTerms: 'atmospheric relaxing scenic driving cozy puzzle ambient music',
    },
    {
      label: 'High-speed & competitive',
      keys: ['race', 'racing', 'speed', 'drift', 'ghost', 'arcade', 'shooter', 'fps', 'multiplayer', 'arena'],
      boostTerms: 'fast racing time trial ghost splits arcade competitive multiplayer',
    },
  ];

  const boostParts: string[] = [];
  for (const rule of axisRules) {
    if (rule.keys.some((k) => blob.includes(k))) {
      axes.push(rule.label);
      boostParts.push(rule.boostTerms);
    }
  }
  if (axes.length === 0) {
    axes.push('Interactive WebGPU', '3D sandboxes', 'Indie games');
    boostParts.push('interactive WebGPU 3D browser games physics sandbox indie arcade');
  }

  const workCount = signals.dropsCount + signals.experiencesCount + signals.charmsCount;
  const summary =
    workCount > 0
      ? `Analyzed ${workCount} Clay ${workCount === 1 ? 'creation' : 'creations'}${
          signals.tasteNeighborsCount > 0 ? ` and ${signals.tasteNeighborsCount} taste neighbors` : ''
        } for @${signals.profile.handle}. Leans toward ${axes.slice(0, 3).join(', ')}.`
      : `Connected Clay account @${signals.profile.handle}. Tuned around ${axes.slice(0, 3).join(', ')} based on your Clay profile.`;

  const embedDoc = [
    `Clay creator @${signals.profile.handle} (${signals.profile.displayName}).`,
    signals.profile.bio ? `Bio: ${signals.profile.bio}.` : '',
    `Studios: ${signals.studios.join(', ')}.`,
    signals.tags.length > 0 ? `Interests: ${signals.tags.join(', ')}.` : '',
    signals.titles.length > 0 ? `Creations and remixes: ${signals.titles.slice(0, 10).join(', ')}.` : '',
    signals.neighborBios.length > 0 ? `Taste neighbors enjoy: ${signals.neighborBios.slice(0, 3).join('; ')}.` : '',
    `Recommended game styles: ${boostParts.join(' ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 900);

  return { axes: axes.slice(0, 4), summary, embedDoc };
}

function explainRecommendation(game: FeedGameItem, axes: string[], signals: RawClaySignals): string {
  const hay = `${game.slug} ${game.title} ${game.tagline} ${game.genre} ${game.tags.join(' ')}`.toLowerCase();
  if (hay.includes('fluid') || hay.includes('navier') || hay.includes('water')) {
    return `Navier-Stokes fluid shaders tuned to your ${axes[0] || 'WebGPU'} taste`;
  }
  if (hay.includes('swarm') || hay.includes('flocking') || hay.includes('particle')) {
    return `Procedural flocking simulation aligned with your Clay physics work`;
  }
  if (hay.includes('isles') || hay.includes('island') || hay.includes('diorama')) {
    return `3D tactile diorama with instant Clay remixing`;
  }
  if (hay.includes('slipstream') || hay.includes('flight') || hay.includes('swing')) {
    return `Aerial 3D physics & daily seeds matching your spatial taste`;
  }
  if (hay.includes('sand') || hay.includes('cellular') || hay.includes('automata')) {
    return `Cellular physics sandbox close to your Clay ${signals.studios[0] || 'playground'} work`;
  }
  if (hay.includes('driving') || hay.includes('racer') || hay.includes('racing') || hay.includes('drift')) {
    return `Procedural speed & flow aligned with your ${axes[1] || axes[0] || 'Clay'} vibe`;
  }
  if (hay.includes('shader') || hay.includes('lusion') || hay.includes('webgl') || hay.includes('webgpu')) {
    return `Real-time shader & 3D playground matching @${signals.profile.handle}'s Clay profile`;
  }
  if (hay.includes('puzzle') || hay.includes('cozy') || hay.includes('ambient')) {
    return `Atmospheric short-session pick for your ${axes[0] || 'Clay'} taste`;
  }
  return `Semantic match to @${signals.profile.handle}'s Clay taste profile`;
}

export async function analyzeClayTasteAndRecommend(
  env: EmbeddingsEnv & { REGISTRY_DB?: D1DatabaseLike },
  games: FeedGameItem[],
  opts: {
    handle?: string;
    token?: string;
    refresh?: boolean;
    limit?: number;
    excludeSlugs?: string[];
    likedSlugs?: string[];
  }
): Promise<ClayTasteResponse | { ok: false; error: string }> {
  const signals = await fetchClaySignals({ handle: opts.handle, token: opts.token });
  if (!signals) {
    return {
      ok: false,
      error: opts.token
        ? 'Your Clay session expired. Sign in with Clay again.'
        : 'Could not find that Clay handle. Try @neilsonks, @spite, @hana, @ren, or sign in with Clay.',
    };
  }

  const { axes, summary, embedDoc } = deriveTasteAxes(signals);
  const cacheKey = signals.profile.handle.toLowerCase();
  let tasteVec: Float32Array | null = null;
  let cached = false;

  if (!opts.refresh && env.REGISTRY_DB) {
    try {
      const row = await env.REGISTRY_DB.prepare(
        `SELECT vector_json, updated_at FROM clay_taste_cache WHERE handle = ?`
      )
        .bind(cacheKey)
        .first<{ vector_json: string; updated_at: number }>();
      if (row && Date.now() - row.updated_at < TASTE_CACHE_TTL_MS) {
        const parsed = JSON.parse(row.vector_json) as number[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          tasteVec = normalizeVector(parsed);
          cached = true;
        }
      }
    } catch {
      // ignore cache table miss
    }
  }

  if (!tasteVec && env.AI) {
    const res = await embedTexts(env.AI, [embedDoc]);
    if (res && res[0]) {
      tasteVec = res[0];
      if (env.REGISTRY_DB) {
        await env.REGISTRY_DB.prepare(
          `INSERT INTO clay_taste_cache (handle, profile_json, signals_json, vector_json, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(handle) DO UPDATE SET
             profile_json = excluded.profile_json,
             signals_json = excluded.signals_json,
             vector_json = excluded.vector_json,
             updated_at = excluded.updated_at`
        )
          .bind(
            cacheKey,
            JSON.stringify(signals.profile),
            JSON.stringify({ axes, studios: signals.studios }),
            serializeVectorCompact(tasteVec),
            Date.now()
          )
          .run()
          .catch(() => undefined);
      }
    }
  }

  const { vectors } = await loadAllGameEmbeddings(env);
  const tasteWords = new Set(
    `${signals.profile.bio} ${signals.studios.join(' ')} ${signals.tags.join(' ')} ${axes.join(' ')}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
  );

  const excludeSet = new Set((opts.excludeSlugs || []).map((s) => s.toLowerCase()));
  const likedVecs: Float32Array[] = [];
  for (const s of opts.likedSlugs || []) {
    const v = vectors.get(s.toLowerCase());
    if (v) likedVecs.push(v);
  }

  const ranked: Array<{ game: FeedGameItem; score: number }> = [];
  for (const game of games) {
    // Prefer discovering new games rather than recommending their own authored or dismissed items
    if (game.authorHandle.toLowerCase() === cacheKey) continue;
    if (excludeSet.has(game.slug.toLowerCase())) continue;

    let score = 0;
    const gameVec = vectors.get(game.slug);
    if (tasteVec && gameVec) {
      const sim = dotUnit(tasteVec, gameVec);
      score = sim * 0.88;
    }

    // Feedback-driven boost from games saved/played on /games
    if (gameVec && likedVecs.length > 0 && !opts.likedSlugs?.includes(game.slug)) {
      let likeSum = 0;
      for (const lv of likedVecs) likeSum += dotUnit(lv, gameVec);
      score += Math.max(0, (likeSum / likedVecs.length) * 0.14);
    }

    // Light lexical & studio affinity tie-breaker
    const hay = `${game.title} ${game.tagline} ${game.genre} ${game.tags.join(' ')}`.toLowerCase();
    let hits = 0;
    for (const w of tasteWords) {
      if (hay.includes(w)) hits++;
    }
    score += Math.min(0.18, hits * 0.03);
    if (game.hasLiveControls && signals.studios.includes('playground')) score += 0.05;
    if (game.thumbnailUrl) score += 0.02; // slight tie-breaker for rich art

    ranked.push({ game, score });
  }

  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, opts.limit ?? 6);
  const maxScore = top[0]?.score || 1;

  const recommendations: ClayTasteRecommendation[] = top.map((item, idx) => {
    const rel = tasteVec && vectors.size > 0
      ? Math.round(74 + Math.min(23, Math.max(0, (item.score / Math.max(0.55, maxScore)) * 23 - idx * 1.4)))
      : Math.round(78 + Math.max(0, 16 - idx * 2.5));
    return {
      slug: item.game.slug,
      title: item.game.title,
      tagline: item.game.tagline,
      authorHandle: item.game.authorHandle,
      platform: item.game.platform,
      sourceKind: item.game.sourceKind,
      playPageUrl: item.game.playPageUrl,
      playUrl: item.game.playUrl,
      remixUrl: item.game.remixUrl,
      thumbnailUrl: item.game.thumbnailUrl,
      hasLiveControls: item.game.hasLiveControls,
      matchPct: Math.min(98, Math.max(70, rel)),
      reason: explainRecommendation(item.game, axes, signals),
    };
  });

  return {
    ok: true,
    profile: signals.profile,
    tasteAxes: axes,
    tasteSummary: summary,
    signals: {
      dropsCount: signals.dropsCount,
      experiencesCount: signals.experiencesCount,
      charmsCount: signals.charmsCount,
      tasteNeighborsCount: signals.tasteNeighborsCount,
      studios: signals.studios,
    },
    cached,
    recommendations,
  };
}
