import { AI_MADE_SLUGS } from './aiMade';
import type { FeedGameItem } from './registry';

export interface CategoryHub {
  slug: string;
  label: string;
  shortLabel: string;
  h1: string;
  /** In the title and description, {count} becomes the number of games on the page. */
  title: string;
  description: string;
  answerSummary: string;
  keywords: string[];
  match: (game: FeedGameItem) => boolean;
  /** True when the hub says how a game was made and not what kind of game it is. */
  notAGenre?: boolean;
}

const wordPatterns = new Map<string, RegExp>();

/** Whole words only (a plural s is fine), so "io" does not match "action" and "car" does not match "card". */
export function hasWord(text: string, word: string): boolean {
  let pattern = wordPatterns.get(word);
  if (!pattern) {
    pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?(?![\\p{L}\\p{N}])`, 'iu');
    wordPatterns.set(word, pattern);
  }
  return pattern.test(text);
}

function hasAny(game: FeedGameItem, needles: string[]): boolean {
  const hay = `${game.slug} ${game.title} ${game.tagline} ${game.genre} ${game.platform} ${game.tags.join(' ')}`;
  return needles.some((n) => hasWord(hay, n));
}

/** Tags only. The genre text says "itch.io", which must not count as an io game. */
export function hasTag(game: FeedGameItem, words: string[]): boolean {
  return game.tags.some((tag) => words.some((w) => hasWord(tag, w)));
}

export const CATEGORY_HUBS: CategoryHub[] = [
  {
    slug: 'multiplayer',
    label: 'Multiplayer',
    shortLabel: 'Multiplayer',
    h1: 'Free multiplayer browser games to play with friends.',
    title: 'Free Multiplayer Browser Games (No Download) | CAPSLOCK',
    description:
      'Play free multiplayer browser games with friends right now. No download, no install, instant party rooms, and encrypted squad voice in CAPSLOCK.',
    answerSummary:
      'CAPSLOCK lists free multiplayer browser games you can launch instantly with zero download, including competitive arenas, co-op shooters, and drawing parties.',
    keywords: ['multiplayer browser games', 'browser games with friends', 'no download multiplayer', 'io games'],
    match: (g) =>
      hasTag(g, ['io']) ||
      hasAny(g, ['multiplayer', 'party', 'squad', 'co-op', 'coop', 'arena', 'mmo', 'mmorpg', 'pvp', 'friends']),
  },
  {
    slug: '3d',
    label: '3D & WebGPU',
    shortLabel: '3D',
    h1: 'Free 3D & WebGPU browser games, no download.',
    title: 'Free 3D & WebGPU Browser Games (No Install) | CAPSLOCK',
    description:
      'Launch high-framerate 3D, WebGL, and WebGPU browser games with zero download. Includes Swingverse, Slow Roads, PolyTrack, and Clay 3D stages.',
    answerSummary:
      'Play 3D WebGL and WebGPU games directly in your browser or native CAPSLOCK window with full-screen performance, live physics sliders, and instant loading.',
    keywords: ['3d browser games', 'webgpu games', 'webgl games no download', 'browser 3d games'],
    match: (g) => hasAny(g, ['3d', 'webgpu', 'webgl', 'three.js', 'fps', 'flight', 'driving', 'racer', 'swing', 'island', 'stage']),
  },
  {
    slug: 'racing',
    label: 'Racing & Driving',
    shortLabel: 'Racing',
    h1: 'Free browser racing and driving games, no install.',
    title: 'Free Browser Racing & Driving Games (No Download) | CAPSLOCK',
    description:
      'Play free browser racing, drifting, and scenic driving games. Slow Roads, PolyTrack, HexGL, Drift Hunters, and more.',
    answerSummary:
      'Race time-trial tracks, drift circuits, and procedural highways straight in your browser with zero install.',
    keywords: ['browser racing games', 'free driving games no download', 'trackmania browser', 'ghost race games'],
    match: (g) => hasAny(g, ['racing', 'racer', 'driving', 'drift', 'car', 'track', 'slipstream', 'speed', 'flight', 'rally', 'hexgl', 'polytrack']),
  },
  {
    slug: 'puzzle',
    label: 'Puzzle & Strategy',
    shortLabel: 'Puzzle',
    h1: 'Free browser puzzle and strategy games, no ads.',
    title: 'Free Browser Puzzle & Strategy Games (No Download) | CAPSLOCK',
    description:
      'Sharp browser puzzle, stacker, strategy, and word games you can play in 5-minute sessions with no download and no clutter.',
    answerSummary:
      'Play fast browser puzzle, strategy, chess, stacker, and sandbox logic games with instant startup.',
    keywords: ['browser puzzle games', 'short browser games', 'free strategy games no download', 'daily puzzle games'],
    match: (g) => hasAny(g, ['puzzle', 'strategy', 'chess', 'word', 'stack', 'tetris', 'tetr', 'logic', 'card', 'roguelike', 'tower', 'minesweeper', '2048', 'maze']),
  },
  {
    slug: 'party',
    label: 'Party & Social',
    shortLabel: 'Party',
    h1: 'Free browser party games to play with friends.',
    title: 'Free Browser Party Games With Friends (No Login) | CAPSLOCK',
    description:
      'Jump into free browser party, drawing, trivia, and social deduction games with friends in seconds. No download or account required.',
    answerSummary:
      'Host browser party games for friends in one click with shareable room links, zero install, and optional squad voice overlay in CAPSLOCK.',
    keywords: ['party games browser', 'drawing games with friends', 'browser games no login', 'social browser games'],
    match: (g) => hasAny(g, ['party', 'draw', 'skribbl', 'gartic', 'codenames', 'trivia', 'guess', 'friends', 'social', 'quiz', 'impostor']),
  },
  {
    slug: 'arcade',
    label: 'Arcade & Action',
    shortLabel: 'Arcade',
    h1: 'Free arcade and action browser games.',
    title: 'Free Arcade & Action Browser Games (No Download) | CAPSLOCK',
    description:
      'Fast-paced browser arcade, platformer, shooter, and runner games built for instant replay.',
    answerSummary:
      'Launch arcade runners, retro shooters, platformers, and physics action games right in your browser with instant restart.',
    keywords: ['arcade browser games', 'action web games', 'free platformer browser games', 'browser runner games'],
    match: (g) => hasAny(g, ['arcade', 'action', 'runner', 'platform', 'platformer', 'shoot', 'shooter', 'retro', 'dash', 'dodge', 'roguelike', 'survival', 'bullet']),
  },
  {
    slug: 'clay',
    label: 'Clay & Live Sliders',
    shortLabel: 'Clay',
    h1: 'WebGPU & Clay games with live physics sliders.',
    title: 'Clay WebGPU Games & Live-Slider Sandboxes | CAPSLOCK',
    description:
      'Explore live WebGPU games, shaders, and interactive sandboxes built on Clay. Tweak physics sliders live and remix any world in one click.',
    answerSummary:
      'Every Clay experience on CAPSLOCK runs live in the browser with real-time parameter sliders and one-click remixing on clay.now.',
    keywords: ['clay.now games', 'webgpu sandbox', 'live shader games', 'remixable web games'],
    match: (g) => g.sourceKind === 'clay' || g.hasLiveControls,
  },
  {
    slug: 'indie',
    label: 'Indie & itch.io',
    shortLabel: 'Indie',
    h1: 'Free indie HTML5 games from itch.io and solo devs.',
    title: 'Free Indie HTML5 Browser Games from itch.io | CAPSLOCK',
    description:
      'Curated indie HTML5, Pico-8, and game jam gems from itch.io and solo creators, playable straight in your browser with zero download.',
    answerSummary:
      'Discover curated indie HTML5 and game jam titles from itch.io and independent developers, ready to launch in your browser or native CAPSLOCK overlay.',
    keywords: ['indie browser games', 'itch.io html5 games', 'free indie web games', 'game jam browser games'],
    match: (g) => g.platform === 'itch' || hasAny(g, ['indie', 'itch', 'jam', 'pico', 'pixel', 'retro']),
  },
  {
    slug: 'ai-made',
    label: 'AI-Made Games',
    shortLabel: 'AI-made',
    h1: 'AI-made browser games you can play free.',
    title: '{count} AI-Made Browser Games You Can Play Free | CAPSLOCK',
    description:
      'Play {count} browser games made with AI, free and with no download. See which used Claude Opus 5.6, GPT-6.3 Astra or another AI, and how long some took.',
    answerSummary:
      'Every game here was made with AI and runs in your browser, free and with nothing to download. The list only has games with a source that says so, and names the AI when the source does.',
    keywords: ['ai-made games', 'games made with ai', 'ai browser games', 'games made with claude', 'games made with gpt'],
    match: (g) => AI_MADE_SLUGS.includes(g.slug),
    notAGenre: true,
  },
];

export function findCategoryHub(slug: string): CategoryHub | null {
  const clean = slug.trim().toLowerCase();
  return CATEGORY_HUBS.find((c) => c.slug === clean) ?? null;
}

export function inferGameCategories(game: FeedGameItem): CategoryHub[] {
  const matched = CATEGORY_HUBS.filter((hub) => !hub.notAGenre && hub.match(game));
  if (matched.length > 0) return matched.slice(0, 3);
  return [CATEGORY_HUBS[5]]; // Arcade fallback
}
