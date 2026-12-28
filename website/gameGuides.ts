export interface GuideSource {
  title: string;
  url: string;
}

export interface GameGuide {
  /** Slug of the game in the catalog. */
  slug: string;
  /** One or two sentences that answer "what is this game". Also the page's meta description. */
  summary: string;
  howToPlay: string[];
  /** What the player wants to do, then the keys for it. */
  controls: [action: string, keys: string][];
  /** Answers "can I play it on a phone". Starts with yes, no or partly. */
  phone: string;
  madeBy: string[];
  sources: GuideSource[];
  /** Day every fact was last checked against its sources. */
  checked: string;
}

/**
 * Guides exist only for games we can explain better than their one-line description does. Every fact comes from a listed
 * source, and claims a maker makes about their own game are attributed. Keep to what helps someone play: the maker's
 * story belongs on the creator page.
 */
export const GAME_GUIDES: GameGuide[] = [
  {
    slug: 'slow-roads',
    summary:
      'Slow Roads is a free driving game with an endless road and no goals. The landscape is generated while you drive, so you never reach the end.',
    howToPlay: [
      'There is no finish line, timer or damage. Pick a place, a season, the weather and a time of day, then drive for as long as you like.',
      'The free version has two places: Hills, based on the Peak District in England, and Off-World, which swaps the countryside for alien ground.',
      'To enjoy the view, press F and the car drives itself. If you end up off the road, R puts you back on it.',
      'For an easier drive, choose a wider road and more grip in the settings. For a hard one, try a narrow, winding road in winter.',
    ],
    controls: [
      ['Drive and steer', 'W A S D or arrow keys'],
      ['Boost', 'Left Shift'],
      ['Handbrake', 'Space'],
      ['Self-driving on or off', 'F'],
      ['Change camera', 'C'],
      ['Back on the road', 'R'],
      ['Headlights', 'H'],
    ],
    phone: 'Yes. Touch controls came with version 2.0 in January 2025. A gamepad works too.',
    madeBy: [
      'Anslo, a solo developer in the UK, started Slow Roads in July 2021 to experiment with generated landscapes and to show what a browser can do in 3D. It came out in October 2022 and, by Anslo’s count, had more than a million players in two weeks.',
      'It runs on an engine Anslo wrote in JavaScript, with Three.js for the graphics. Because you are expected to stay on the road, the game only builds fine detail in a narrow strip along it.',
      'A paid version with more places and vehicles has been on Steam since September 23, 2026. The browser version is still free and has no ads.',
    ],
    sources: [
      { title: 'About and changelog, slowroads.io', url: 'https://slowroads.io/' },
      { title: 'Press kit, Topograph Interactive', url: 'https://topograph.io/slowroads' },
      { title: 'How Slow Roads was built, web.dev', url: 'https://web.dev/case-studies/slow-roads' },
      { title: 'Controls and settings, PC Game Guides', url: 'https://pcgameguides.wiki/slow-roads/guide' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'polytrack',
    summary:
      'PolyTrack is a free low-poly racing game. You race the clock on tracks full of loops and jumps, and you can build your own.',
    howToPlay: [
      'You are trying to beat a time, so when a run goes wrong, restart it instead of finishing.',
      'To see where you lose time, open the leaderboard and pick players to race against. Their ghosts drive the track with you, up to ten at once.',
      'In the editor you place parts one by one, then export the track to share it. Players have posted thousands of messages with their own tracks on the game’s itch.io page.',
    ],
    controls: [
      ['Drive and steer', 'W A S D or arrow keys'],
      ['Restart the track', 'R or Enter'],
      ['Editor: place a part', 'Left mouse button'],
      ['Editor: turn a part', 'R'],
      ['Editor: go up or down', 'Shift + mouse wheel'],
      ['Editor: turn or move the view', 'Middle or right mouse button'],
    ],
    phone: 'Yes. Version 0.4.0 added mobile support in July 2024, and there is also an Android app.',
    madeBy: [
      'Kodub makes PolyTrack and names TrackMania as the inspiration. It has grown in steps: ghosts to race against in March 2023, checkpoints and leaderboards that October, winter and desert landscapes in April 2025, and experimental multiplayer in March 2026.',
      'It is built with Three.js, the Bullet physics engine and models from Blender.',
    ],
    sources: [
      { title: 'PolyTrack on itch.io, Kodub', url: 'https://kodub.itch.io/polytrack' },
      { title: 'PolyTrack release notes, Kodub', url: 'https://kodub.itch.io/polytrack/devlog' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'dragonsweeper',
    summary:
      'Dragonsweeper is a free puzzle game that works like Minesweeper with monsters. Get strong enough to kill the dragon in the middle of the board.',
    howToPlay: [
      'A number is the combined power of the monsters around it, not how many there are. A 14 can be two monsters of 7, or seven of 2.',
      'Killing a monster costs as many hearts as its power. Zero hearts is safe. You only die when you go below zero.',
      'Monsters and chests give you gold. When the bar is full, click your hero, Jorge, to level up and get all your hearts back. So spend the hearts you have left first.',
      'Do not only hit the monsters you can see. If the numbers show that a hidden square cannot kill you, opening it tells you more about the board.',
      'Some monsters always stand in the same kind of place. When you lose, the whole board is shown, so study it before you start again.',
    ],
    controls: [
      ['Open a square or fight', 'Left click'],
      ['Mark a square with a number', 'Right click'],
      ['Level up', 'Click Jorge when the gold bar is full'],
    ],
    phone: 'Partly. An update in February 2025 added basic mobile support, and Daniel Benmergui warns that it is not perfect.',
    madeBy: [
      'Daniel Benmergui released it on itch.io in January 2025. The update a month later added monsters, changed how some of them behave and improved the interface.',
      'Kyle Orland, who wrote a book about Minesweeper, named it as their favorite game of 2025 so far in Ars Technica that February. On itch.io it has 4.9 out of 5 from more than 2,200 ratings.',
      'The itch.io page says no generative AI was used, and offers the game’s source files as a download.',
    ],
    sources: [
      { title: 'Dragonsweeper on itch.io, Daniel Benmergui', url: 'https://danielben.itch.io/dragonsweeper' },
      {
        title: 'Dragonsweeper review, Ars Technica',
        url: 'https://arstechnica.com/gaming/2025/02/dragonsweeper-is-my-favorite-game-of-2025-so-far/',
      },
      { title: 'Dragonsweeper notes, Ean Jacob Gayban', url: 'https://ejacobg.com/notes/dragonsweeper-1.0.0/' },
      { title: 'Guide to version 1.1.18, Speedrun.com', url: 'https://www.speedrun.com/Dragonsweeper/guides/co6df' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'swingverse',
    summary:
      'Swingverse is a free game about swinging on a rope through a painted New York at dusk. Explore the city, or race the clock.',
    howToPlay: [
      'You start on the tallest tower. Hold W and E to leap and catch a line, let go of E as you swing up, then press it again to catch the next one.',
      'Let go early in the upswing to fly forward, or later to fly up. Several well-timed releases in a row build up speed.',
      'To go faster, dive with Q, then switch to E close to the rooftops.',
      'The race clock starts when you leave the first roof. F turns the view to the next checkpoint, and R takes you back to try again.',
      'There is a second city, Sunset City, and you can build your own race with up to 30 checkpoints.',
    ],
    controls: [
      ['Move', 'W A S D'],
      ['Swing', 'Hold E'],
      ['Jump', 'Space'],
      ['Pull yourself forward', 'Space in mid-air'],
      ['Dive', 'Hold Q'],
      ['Sprint', 'Hold Shift'],
      ['Find the next checkpoint', 'F'],
      ['Open the map', 'N'],
      ['Start again', 'R'],
    ],
    phone: 'Yes, with buttons for swing, jump and dive under your right thumb. A gamepad works too.',
    madeBy: [
      'Jake Fitzgerald made Swingverse with GPT-6.3 Astra and posted it in December 2026.',
      'Every building, street, bridge and train is generated when the game loads. Three.js draws them, and custom shaders add the brush marks.',
      'The music is live radio from WFUV, a public station in New York. In the UK and the European Union you hear the game’s own soundtrack instead.',
    ],
    sources: [
      { title: 'Swingverse manual and source code, GitHub', url: 'https://github.com/earthtojake/swingverse' },
      { title: 'Launch thread, Jake Fitzgerald on X', url: 'https://x.com/earthtojake/status/2131870709098107222' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'mote',
    summary:
      'MOTE is a free sandbox game set on a tiny planet. Walk around it, wreck it with meteors and volcanoes, then turn back time and repair it.',
    howToPlay: [
      'Choose one of ten powers, aim and click: meteor, volcano, twister, storm, great wave, black hole, life, rewind, festival or shape. Keep the button down for the twister, the storm, the black hole and shaping.',
      'The planet reacts to what you do. Craters fill with water, floods travel around the globe, and villagers drop what they are doing when something falls from the sky.',
      'Scroll to go from the ground up to space, and drag the sky to move the sun.',
      'When you have broken enough, rewind brings the houses back piece by piece.',
    ],
    controls: [
      ['Walk', 'W A S D or arrow keys'],
      ['Run', 'Shift'],
      ['Jump, or fly', 'Space, or hold it'],
      ['Come down', 'C'],
      ['Choose a power', '1 to 0, or Q and E'],
      ['Use it', 'Left mouse button'],
      ['Make it bigger or smaller', '[ and ]'],
      ['Look around', 'Drag with the right mouse button'],
      ['Back to the start', 'R'],
    ],
    phone: 'Yes, with simpler graphics. Your left thumb walks and your right thumb looks around. A gamepad works too.',
    madeBy: [
      'Ediz Ege Mercan directed MOTE and Claude Opus 5.6 wrote the code, from December 21 to 23, 2026.',
      'It uses no 3D models, pictures or sound files. Even the thunder and the villagers’ voices are calculated when the game starts, and the music is composed while you play.',
      'It was tested mainly in Chrome on a Windows PC with a gaming graphics card. If your laptop has two graphics cards, let the browser use the faster one.',
    ],
    sources: [{ title: 'MOTE manual and source code, GitHub', url: 'https://github.com/EddizEge/mote' }],
    checked: '2026-12-28',
  },
];

const bySlug = new Map(GAME_GUIDES.map((guide) => [guide.slug, guide]));

export function findGuide(slug: string): GameGuide | null {
  return bySlug.get(slug) ?? null;
}

export const GUIDE_CSS = `
  .guide-panel {
    margin-top: 14px; padding: 24px; border-radius: 20px;
    background: rgba(15, 18, 23, 0.88);
    backdrop-filter: blur(22px) saturate(155%);
    border: 1px solid rgba(255, 255, 255, 0.12);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
    font-size: 0.94rem; line-height: 1.6; color: var(--ink-secondary);
  }
  .guide-panel h2 { margin: 28px 0 8px; font-size: 1.06rem; line-height: 1.3; font-weight: 700; letter-spacing: -0.015em; color: var(--ink); text-wrap: balance; }
  .guide-panel p { margin: 0 0 10px; text-wrap: pretty; }
  .guide-panel p:last-child { margin-bottom: 0; }
  .guide-summary { font-size: 1.02rem; color: var(--ink); }
  .guide-controls { width: 100%; border-collapse: collapse; }
  .guide-controls th, .guide-controls td { padding: 8px 0; text-align: left; vertical-align: top; border-top: 1px solid rgba(255, 255, 255, 0.08); }
  .guide-controls tr:first-child > * { border-top: 0; }
  .guide-controls th { width: 50%; padding-right: 16px; font-weight: 500; }
  .guide-controls td { font-weight: 600; color: var(--ink); }
  .guide-panel a { color: var(--ink); text-decoration: underline; text-decoration-color: rgba(255, 255, 255, 0.3); text-underline-offset: 3px; transition: text-decoration-color 140ms ease; }
  @media (hover: hover) and (pointer: fine) { .guide-panel a:hover { text-decoration-color: currentColor; } }
  .guide-panel .guide-sources { margin-top: 24px; font-size: 0.76rem; line-height: 1.6; color: var(--ink-muted); }
  .guide-panel .guide-sources a { color: inherit; }
  @media (max-width: 560px) { .guide-panel { padding: 20px 18px; } }
  @media (prefers-reduced-transparency: reduce) { .guide-panel { background: #14171c; backdrop-filter: none; } }
`;

const readableDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

export function renderGuide(
  guide: GameGuide,
  title: string,
  maker: { name: string; path: string } | null,
  escapeHtml: (input: string) => string
): string {
  const name = escapeHtml(title);
  const paragraphs = (lines: string[]) => lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n      ');
  return `
    <section class="guide-panel" aria-label="About ${name}">
      <p class="guide-summary">${escapeHtml(guide.summary)}</p>
      <h2>How to play ${name}</h2>
      ${paragraphs(guide.howToPlay)}
      <h2>Controls</h2>
      <table class="guide-controls"><tbody>
        ${guide.controls.map(([action, keys]) => `<tr><th scope="row">${escapeHtml(action)}</th><td>${escapeHtml(keys)}</td></tr>`).join('\n        ')}
      </tbody></table>
      <h2>Can you play ${name} on a phone?</h2>
      <p>${escapeHtml(guide.phone)}</p>
      <h2>Who made ${name}?</h2>
      ${paragraphs(guide.madeBy)}
      ${maker ? `<p><a href="${escapeHtml(maker.path)}">More about ${escapeHtml(maker.name)}</a></p>` : ''}
      <p class="guide-sources">Checked ${readableDay(guide.checked)}. Sources: ${guide.sources
        .map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.title)}</a>`)
        .join('; ')}.</p>
    </section>`;
}

export function renderGuideMarkdown(guide: GameGuide, title: string): string {
  return [
    `## How to play ${title}`,
    ...guide.howToPlay,
    '## Controls',
    guide.controls.map(([action, keys]) => `- **${action}:** ${keys}`).join('\n'),
    `## Can you play ${title} on a phone?`,
    guide.phone,
    `## Who made ${title}?`,
    ...guide.madeBy,
    '## Sources',
    guide.sources.map((source) => `- [${source.title}](${source.url})`).join('\n'),
    `Checked ${readableDay(guide.checked)}.`,
  ].join('\n\n');
}
