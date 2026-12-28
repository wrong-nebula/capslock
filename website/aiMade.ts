/** The day the list below was last checked against its sources. */
export const AI_MADE_CHECKED = '2026-12-28';

/**
 * Games in the creator ranking that were made with AI, and the AI that was used. An empty string means the source
 * says AI built the game but does not say which one. A game is listed only when a source says so about that game:
 * looking AI-made, or being on a site for AI games, is not enough.
 */
const AI_MADE: Record<string, string> = {
  // From the sources of the creator's profile or the game's guide.
  'low-sun': 'Claude Opus 5.6',
  aftershock: 'GPT-6.3 Astra',
  hollowcore: 'Claude Opus 5.5 and Claude Fable 5.2',
  nocturne: 'GPT-6.3 Astra',
  'lill-and-bell': 'GPT-6.3 Astra and Claude Opus 5.6',
  swingverse: 'GPT-6.3 Astra',
  coo: '',
  // From "Built with" on the game's own gamehunt.lol page.
  'downhill-world': 'GPT-6.3 Astra',
  'sakura-pass': 'Claude Opus 5.6',
  'ligne-morte': 'GPT-6.3 Astra',
  deadstock: 'GPT-6.3 Astra',
  helike: 'Claude Opus 5.6 and GPT-6.3 Astra',
  'small-magic': 'Claude Fable 5.2',
  'freefall-nyc': 'GPT-6.3 Astra',
  'grand-prix-del-sole': 'Claude Opus 5.6',
  'drone-brawl': 'Claude Opus 5.6',
  'sammy-cycles': 'Claude Opus 5.6',
  'bike-game': 'Claude Opus 5.6',
  'recreio-games': 'Claude Opus 5.6',
  wickhollow: 'Claude Opus 5.6 and GPT-6.3 Astra',
  'first-tap': 'Claude Opus 5.5',
  slopwater: 'GPT-6.3 Astra',
  'three-twelve': 'Claude Opus 5.6',
  mote: 'Claude Opus 5.6',
  'abyss-space-combat': 'Claude Opus 5.6',
  'thin-air': 'Claude Opus 5.6 and GPT-6.3 Astra',
  'eo-ir': 'Claude Opus 5.6',
  keyaki: 'Claude Opus 5.6',
  bethlehem: 'GPT-6.3 Astra',
  'khaali-taxi': 'Claude Opus 5.6',
  'kereta-malam': 'GPT-6.3 Astra and Claude Opus 5.6',
  'tokyo-night-racer': 'Claude Opus 5.6',
  'falling-cats': 'Claude Opus 5.6',
  'mud-wheels': 'Claude Opus 5.6',
  hyperabad: 'Claude Opus 5.6',
  dunerace: 'Claude Opus 5.6',
  'santa-sleighs': 'Claude Opus 5.6',
  'initial-midnight': 'Claude Opus 5.6 and GPT-6.3 Astra',
  'next-stop-lah': 'Claude Opus 5.6',
  'arctic-drive': 'Claude Opus 5.6',
  mordisko: 'GPT-6.3 Astra',
  'black-ice': 'Claude Opus 5.6',
  'lof-last-on-the-floor': 'Claude Opus 5.6, GPT-6.3 Astra and Gemini 4 Neon',
  nava: 'Claude Fable, Claude Opus and GPT Astra',
  slingshot: 'Claude Opus 5.6',
  'baby-tower-defense': 'Claude Opus 5.6, GPT-6.3 Astra and others',
  machicolation: 'GPT-6.3 Astra',
  qwerties: 'Claude Opus 5.6',
  'fryslan-fun': 'Claude Opus 5.6',
  'turbo-coast': 'GPT-6.3 Astra',
  saltlight: 'Claude Opus 5.6',
  'ants-of-empire': 'GPT-6.3 Astra',
  'ten-fingers': 'Claude Opus 5.6',
  'browser-sport': 'Claude Opus 5.6',
  'zombeez-an-stuff': 'Grok',
  'euro-truck-empire': 'Claude Opus 5.6',
  highacre: 'GPT-6.3 Astra',
  'redshift-survivor': 'Claude Opus 5.5',
  'steel-crawlers': 'GPT-6.3 Astra',
  sindi: 'GPT-6.3 Astra',
  'formula-tirri': 'Claude',
  dorikart: 'Claude Opus 5.6',
  kaido9: 'Claude Opus 5.6',
  'roofline-mx': 'Claude Opus 5.6',
  'kitchen-kings': 'Claude Opus 5.6',
  'fall-line': 'Claude Opus and GPT Astra',
};

/** For example "AI-made with Claude Opus 5.6", or null when no source says the game was made with AI. */
export function aiMadeLabel(slug: string): string | null {
  if (!Object.hasOwn(AI_MADE, slug)) return null;
  return AI_MADE[slug] ? `AI-made with ${AI_MADE[slug]}` : 'AI-made';
}

/** Each AI on its own, so "A and B" gives two. Leaves out "others", which names nothing. */
export function aiUsed(slug: string): string[] {
  if (!Object.hasOwn(AI_MADE, slug)) return [];
  return AI_MADE[slug].split(/, | and /).filter((ai) => ai && ai !== 'others');
}

export const AI_MADE_SLUGS = Object.keys(AI_MADE);
