import { CREATORS, type Creator } from './creators';

export interface ProfileSource {
  title: string;
  url: string;
}

export interface CreatorProfile {
  /** X handle of an entry in CREATORS. */
  x: string;
  name: string;
  /** The game people know this person for. It goes in the page title. */
  knownFor: string;
  /** One or two sentences that answer "who is this" and "what did they make". */
  summary: string;
  site?: string;
  /** Notes on games in our library, by catalog slug. Shown in this order. */
  games: { slug: string; notes: string[] }[];
  /** Work that is not in our library. */
  more?: { title: string; url: string; note: string }[];
  sources: ProfileSource[];
  /** Day every fact on the page was last checked against its sources. */
  checked: string;
}

/**
 * Creator pages exist only for people we can say something specific and sourced about. Everyone else stays a row in
 * the ranking, because a page that only repeats that row is of no use to a reader or a search engine.
 * Write what a source says, attribute claims a creator makes about their own work, and leave private life out.
 */
export const CREATOR_PROFILES: CreatorProfile[] = [
  {
    x: 'nealagarwal',
    name: 'Neal Agarwal',
    knownFor: 'Infinite Craft',
    summary:
      'Neal Agarwal is the programmer and game designer behind neal.fun, the site that hosts Infinite Craft, The Password Game and Stimulation Clicker.',
    site: 'https://neal.fun/',
    games: [
      {
        slug: 'infinite-craft',
        notes: [
          'Infinite Craft came out on January 31, 2024. You start with water, fire, wind and earth, and combine any two things to get a third.',
          'There is no fixed recipe list. The first time anyone tries a pair, a language model invents the result, and the game saves it so every later player gets the same answer. Whoever finds a result first sees it marked as a First Discovery.',
        ],
      },
      {
        slug: 'password-game',
        notes: [
          'The Password Game took two months to make and came out on June 27, 2023. It asks you to choose a password, then adds rules one at a time until there are 35.',
          'Later rules clash with earlier ones, and some send you off to solve a chess position or a Wordle. It has been played more than ten million times.',
        ],
      },
      {
        slug: 'stimulation-clicker',
        notes: [
          'Stimulation Clicker came out on January 6, 2025. Each click earns points, and the points buy upgrades that pile more videos, sounds and alerts onto the page until it is hard to look at.',
          'It is a parody of attention-seeking websites, and a bigger production than most of neal.fun: the credits list a producer, a writer, artists and two composers.',
        ],
      },
    ],
    more: [
      { title: 'The Deep Sea', url: 'https://neal.fun/deep-sea/', note: 'Scroll down through the ocean and meet what lives at each depth.' },
      { title: 'Internet Roadtrip', url: 'https://neal.fun/internet-roadtrip/', note: 'Everyone online votes on where one shared car drives next.' },
      { title: 'Absurd Trolley Problems', url: 'https://neal.fun/absurd-trolley-problems/', note: 'The classic dilemma, made stranger with every level.' },
    ],
    sources: [
      { title: 'Infinite Craft, Wikipedia', url: 'https://en.wikipedia.org/wiki/Infinite_Craft' },
      { title: 'The Password Game, Wikipedia', url: 'https://en.wikipedia.org/wiki/The_Password_Game' },
      { title: 'Stimulation Clicker, Wikipedia', url: 'https://en.wikipedia.org/wiki/Stimulation_Clicker' },
      { title: 'neal.fun', url: 'https://neal.fun/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'BlendiByl',
    name: 'Blendi',
    knownFor: 'Small Magic',
    summary:
      'Blendi makes browser games with AI, including the wizard game Small Magic and the night-time city Nocturne, and is a co-founder of Patch, the site that hosts both.',
    site: 'https://patch.gg/@blendi',
    games: [
      {
        slug: 'small-magic',
        notes: [
          'Blendi says the first version took one day with Claude Fable 5.2. It had seven spells and about 1,800 pieces that break apart, with no 3D models or textures: the world is drawn by code.',
          'It came out on November 14, 2026 and has grown since. There is now a boss fight, a best-of-three duel against another player, and a sandbox with fifteen spells. On December 28, 2026, Patch counted 2.2 million plays and 776 remixes by other people.',
        ],
      },
      {
        slug: 'nocturne',
        notes: [
          'Nocturne is a 1930s Art Deco city at night. You can walk it, drive, ride the tram or play a piano with a saxophonist, and six souvenir stamps unlock a midnight show. Blendi says it took five days with GPT-6.3 Astra.',
          'It needs WebGL 2, and works with a keyboard, a controller or touch. On a slower computer, choose Light and a 30 fps cap in Settings. It contains gunfire and police chases.',
        ],
      },
    ],
    more: [
      { title: 'Manhattan', url: 'https://patch.gg/games/blendi/manhattan', note: 'Drive a taxi, make deliveries or just walk around New York.' },
      { title: 'Eldermere', url: 'https://patch.gg/games/blendi/eldermere', note: 'An open-world adventure that looks like a moving engraving.' },
    ],
    sources: [
      { title: 'Small Magic on Patch', url: 'https://patch.gg/games/blendi/small-magic' },
      { title: 'Nocturne on Patch', url: 'https://patch.gg/games/blendi/nocturne' },
      { title: 'How Small Magic was built, BrowserGaming', url: 'https://browsergaming.com/games/small-magic/' },
      { title: 'Nocturne, threejs.cc', url: 'https://threejs.cc/en/item/nocturne-gpt-6-3-astra/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'brandongalang',
    name: 'Brandon Galang',
    knownFor: 'Low Sun',
    summary:
      'Brandon Galang made Low Sun, a downhill longboarding game that runs in the browser, and is a member of technical staff at Anthropic.',
    site: 'https://brandongalang.com/',
    games: [
      {
        slug: 'low-sun',
        notes: [
          'Galang posted Low Sun on December 21, 2026, the day Claude Opus 5.6 and Sonnet 5.6 came out, and says it was created fully in code. BrowserGaming reports that it was made with Opus 5.6 in about 15 hours.',
          'The idea came from YouTube videos of high-speed longboarding in Europe, not from riding: Galang does not longboard. The first prompt described the game by pointing to those videos, then asked Claude to discuss the idea.',
          'Galang realised that much of the appeal comes from the driver following in the car behind. So the camera in Low Sun moves like one in that chase car, and the code even has a value for how steady the footage is.',
          'It needs a browser with WebGPU. Another developer, okooo5km, has published unofficial Mac and Windows versions.',
        ],
      },
    ],
    sources: [
      { title: 'Launch post, Brandon Galang on X', url: 'https://x.com/brandongalang/status/2135105706399613052' },
      { title: 'How the idea started, Brandon Galang on X', url: 'https://x.com/brandongalang/status/2137187497537069529' },
      { title: 'How Low Sun was built, BrowserGaming', url: 'https://browsergaming.com/games/low-sun-brandon-galang/' },
      { title: 'Low Sun for Mac and Windows, GitHub', url: 'https://github.com/okooo5km/LowSun' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'earthtojake',
    name: 'Jake Fitzgerald',
    knownFor: 'Swingverse',
    summary:
      'Jake Fitzgerald, known online as earthtojake, made Swingverse, a free and open-source game about swinging through a painted Brooklyn at dusk.',
    site: 'https://www.earthtojake.com/',
    games: [
      {
        slug: 'swingverse',
        notes: [
          'Fitzgerald posted Swingverse on December 12, 2026. It was not made in one go: by Fitzgerald’s count it took about 68 prompts over 23 hours with GPT-6.3 Astra, a lot of playtesting, and starting again from scratch twice.',
          'The look borrows from the painterly style of the animated Spider-Verse films. Much of the modelling was done in Blender. The city itself is built by code while the game loads, and custom shaders paint it in Three.js.',
          'To swing, hold W and E to leap and catch a line, then let go of E on the way up. Letting go early throws you forward, and later throws you up. It also works with touch and a controller.',
          'The code is on GitHub under the MIT license, so you can read it or build on it.',
        ],
      },
    ],
    more: [
      { title: 'text-to-cad', url: 'https://www.texttocad.dev', note: 'An open-source tool for designing physical products with AI.' },
      { title: 'step.parts', url: 'https://www.step.parts', note: 'More than 12,000 open-source parts for CAD projects.' },
    ],
    sources: [
      { title: 'Launch thread, Jake Fitzgerald on X', url: 'https://x.com/earthtojake/status/2131870709098107222' },
      { title: 'Swingverse source code and controls, GitHub', url: 'https://github.com/earthtojake/swingverse' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'kevin_t_ngo',
    name: 'Kevin Ngo',
    knownFor: 'Hollowcore',
    summary:
      'Kevin Ngo is a creative engineer at fal who publishes free browser games on GitHub, including the dungeon shooter Hollowcore and the tower defense game Cinderwatch.',
    site: 'https://www.kevintngo.com/',
    games: [
      {
        slug: 'hollowcore',
        notes: [
          'Hollowcore is a bullet-hell shooter seen from above and drawn like a 1990s anime film. You go nine floors down under a drowned city, and every floor is laid out fresh from generated rooms and about fifty handmade ones.',
          'It went public on December 6, 2026. Its nine commits that day credit Claude Opus 5.5 and Claude Fable 5.2 as co-authors. In a video about how it was made, Ngo says GPT Image 2.6 did the concept art and textures and ElevenLabs the sound and voices. Gemini 4 Neon listened to recordings and gave notes on the mix, because Claude cannot hear.',
          'Move with WASD, aim with the mouse and roll with Shift or Space. You cannot be hit for a moment while rolling, so roll through bullets you cannot avoid. On a phone, hold it sideways.',
        ],
      },
    ],
    more: [
      { title: 'Cinderwatch', url: 'https://kevintngo.github.io/cinderwatch/', note: 'Tower defense that plays itself until you take over.' },
      { title: 'The Last Lantern', url: 'https://kevintngo.github.io/last-lantern/', note: 'Hand-drawn tower defense across eight lands.' },
      { title: 'Starglade', url: 'https://kevintngo.github.io/starglade-astra/', note: 'Five-a-side arena battles with bots.' },
      { title: 'Brushwild', url: 'https://kevintngo.github.io/procedural-rpg/', note: 'An action RPG that looks drawn in ballpoint and coloured pencil.' },
      { title: 'Potato Bowling', url: 'https://kevintngo.github.io/potato-bowling/', note: 'Pick a potato and bowl five or ten frames.' },
    ],
    sources: [
      { title: 'Hollowcore source code and controls, GitHub', url: 'https://github.com/kevintngo/hollowcore' },
      {
        title: 'How Hollowcore was made, Karasukami',
        url: 'https://karasukami.com/en/news/kevin-ngo-hollowcore-anime-shooter-fal-claude-gemini-4-neon-breakdown/',
      },
      { title: 'Kevin Ngo on GitHub', url: 'https://github.com/kevintngo' },
    ],
    checked: '2026-12-28',
  },
];

const byHandle = new Map(CREATOR_PROFILES.map((profile) => [profile.x.toLowerCase(), profile]));

/** Finds a profile by X handle, in any case. */
export function findProfile(handle: string): CreatorProfile | null {
  return byHandle.get(handle.toLowerCase()) ?? null;
}

const byAuthor = new Map(
  CREATORS.flatMap((creator: Creator) => {
    const profile = findProfile(creator.x);
    return profile ? (creator.authors ?? [creator.x]).map((author) => [author, profile] as const) : [];
  })
);

/** Finds a profile by the author handle a game has in the catalog. */
export function findProfileByAuthor(authorHandle: string): CreatorProfile | null {
  return byAuthor.get(authorHandle) ?? null;
}

export const profilePath = (profile: CreatorProfile) => `/creators/${profile.x.toLowerCase()}`;
