export interface ShowcaseGame {
  slug: string;
  title: string;
  tagline: string;
  author: string;
  accent: string;
}

export const SHOWCASE_SIZE = 6;

/**
 * Games eligible for the homepage showcase. Every entry must ship a self-hosted
 * 800x500 WebP at public/images/covers/<slug>.webp, so a tile never depends on a
 * third-party host. The worker picks the top live games from this pool; the first
 * SHOWCASE_SIZE entries double as the fallback when no live pick is injected.
 *
 * /images/* is cached as immutable, so give a replacement cover a new filename.
 */
export const SHOWCASE_POOL: ShowcaseGame[] = [
  {
    slug: 'low-sun',
    title: 'Low Sun',
    tagline: '3D WebGPU downhill longboarding toward the sea at sunset, racing rival ghost Nico.',
    author: '@brandongalang',
    accent: '#c2410c',
  },
  {
    slug: 'swingverse',
    title: 'Swingverse',
    tagline: 'Swing between towers through a painted city at sunset. Explore, or race the clock.',
    author: '@swingverse',
    accent: '#be185d',
  },
  {
    slug: 'earth-modded',
    title: 'earth (modded)',
    tagline: 'Wander the real planet street by street, race Earth GT circuits, or surf breaks on Spawn.',
    author: '@spawn',
    accent: '#0369a1',
  },
  {
    slug: 'polytrack',
    title: 'PolyTrack',
    tagline: 'High-speed Trackmania-style time-trial racer with ghost replays and custom tracks.',
    author: '@kodub',
    accent: '#b45309',
  },
  {
    slug: 'slow-roads',
    title: 'Slow Roads',
    tagline: 'Endless scenic procedural driving with weather, day/night cycles, and zen physics.',
    author: '@anslo',
    accent: '#0f766e',
  },
  {
    slug: 'pocket-isles',
    title: 'Pocket Isles',
    tagline: 'Miniature 3D island diorama builder on Clay with tactile physics and instant remixing.',
    author: '@clay',
    accent: '#0f766e',
  },
  {
    slug: 'wordle',
    title: 'Wordle',
    tagline: 'Guess the hidden five-letter word in six tries with a shared global daily seed.',
    author: '@nytimes',
    accent: '#15803d',
  },
  {
    slug: 'subway-surfers-web',
    title: 'Subway Surfers',
    tagline: 'Endless high-speed rail runner with hoverboards, coin lines, and instant restarts.',
    author: '@sybo',
    accent: '#0284c7',
  },
  {
    slug: 'geoguessr',
    title: 'GeoGuessr',
    tagline: 'Drop onto a street anywhere on Earth and pinpoint your location, solo or in squad duels.',
    author: '@geoguessr',
    accent: '#b91c1c',
  },
  {
    slug: 'minefun-io',
    title: 'MineFun.io',
    tagline: 'Fast multiplayer block sandbox with parkour obbies, BedWars arenas, and hide-and-seek.',
    author: '@vectaria',
    accent: '#0f766e',
  },
  {
    slug: 'aftershock',
    title: 'Aftershock',
    tagline: 'High-intensity 3D browser action survival built on Spawn with instant squad drop-in.',
    author: '@mattshumer',
    accent: '#0369a1',
  },
  {
    slug: 'gartic-phone',
    title: 'Gartic Phone',
    tagline: 'The telephone drawing party game built for instant browser squad nights.',
    author: '@onrizon',
    accent: '#7e22ce',
  },
  {
    slug: 'skribbl',
    title: 'skribbl.io',
    tagline: 'Fast-paced multiplayer drawing and guessing party game with custom word lists.',
    author: '@ticedev',
    accent: '#1d4ed8',
  },
  {
    slug: 'streamer-brawl',
    title: 'Streamer Brawl',
    tagline: 'Chaotic multiplayer arena brawler on Spawn built for quick squad rounds.',
    author: '@hitbox',
    accent: '#0284c7',
  },
];

const POOL_BY_SLUG = new Map(SHOWCASE_POOL.map((g) => [g.slug, g]));

export function showcaseCoverPath(slug: string): string {
  return `/images/covers/${slug}.webp`;
}

/**
 * Resolves an ordered slug list to showcase games, dropping unknown slugs and
 * duplicates, then topping up from the pool so the grid is always full.
 */
export function resolveShowcase(slugs: readonly unknown[]): ShowcaseGame[] {
  const picked = new Set<ShowcaseGame>();
  for (const slug of slugs) {
    const game = typeof slug === 'string' ? POOL_BY_SLUG.get(slug) : undefined;
    if (game) picked.add(game);
    if (picked.size === SHOWCASE_SIZE) break;
  }
  for (const game of SHOWCASE_POOL) {
    if (picked.size === SHOWCASE_SIZE) break;
    picked.add(game);
  }
  return [...picked];
}
