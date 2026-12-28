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
  {
    slug: 'infinite-craft',
    summary:
      'Infinite Craft is a free game where you combine two things to make a third. You start with water, fire, wind and earth, and there is no end.',
    howToPlay: [
      'Drag one element onto the board, then drop another on top of it. Water and fire make steam, steam and earth make mud, and steam and mud make a swamp.',
      'Everything you make stays in your list, so you can use it again. You can also combine a thing with itself.',
      'If nobody has ever made your result before, it is marked as a First Discovery. Unusual names and mixed-up words are your best chance.',
      'Your progress is saved only in the browser you play in. Reset erases all of it. To tidy the board and keep your list, use the broom icon instead.',
    ],
    controls: [
      ['Add an element', 'Drag it from the list to the board'],
      ['Combine two', 'Drop one on top of the other'],
      ['Find something you made', 'Search bar under the list'],
      ['Clear the board', 'Broom icon'],
    ],
    phone: 'Yes, in the browser or with the official app for iPhone and Android. Browser progress does not move from your computer to your phone.',
    madeBy: [
      'Neal Agarwal released Infinite Craft on neal.fun on January 31, 2024. The iPhone app followed that April and the Android app in May.',
      'A language model invents the result the first time anyone tries a pair. The game then saves it, so everyone after that gets the same answer.',
    ],
    sources: [
      { title: 'Infinite Craft, Wikipedia', url: 'https://en.wikipedia.org/wiki/Infinite_Craft' },
      { title: 'Infinite Craft guide, Pocket Gamer', url: 'https://www.pocketgamer.com/infinite-craft/guide/' },
      { title: 'How to play Infinite Craft, Prima Games', url: 'https://primagames.com/tips/how-to-play-infinite-craft-crafting-guide' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'tetrio',
    summary:
      'TETR.IO is a free, fast falling-block game in the style of Tetris. Play against people around the world, or alone against the clock.',
    howToPlay: [
      'Fill a row to clear it. Against other players, clearing lines sends rows of garbage to their boards, and you are out when your own board fills up.',
      'To practise alone, start with 40 Lines, where you clear 40 lines as fast as you can, or Blitz, where you score as much as you can in two minutes.',
      'Quick Play puts you in a big match that never stops. You climb a tower of ten floors by sending lines and knocking players out. If you lose, you can start again at once.',
      'Tetra League is the ranked mode, one against one. You can also open a custom room for friends and set your own rules.',
    ],
    controls: [
      ['Move left or right', 'Left and right arrows'],
      ['Drop faster', 'Down arrow'],
      ['Drop at once', 'Space'],
      ['Rotate right', 'Up arrow or X'],
      ['Rotate left', 'Z or Ctrl'],
      ['Turn all the way round', 'A'],
      ['Hold a piece for later', 'C or Shift'],
    ],
    phone: 'No. TETR.IO has no touch controls, and its help pages say phones will never be officially supported. The page may open, but you need a keyboard or a controller to play.',
    madeBy: [
      'A developer known as osk leads TETR.IO. It opened to everyone as an alpha on March 22, 2020, and had a million players by February 2021.',
      'The beta of July 26, 2024 brought the tower version of Quick Play. The keys above are the standard layout. There is also a WASD layout, and you can change every key.',
    ],
    sources: [
      { title: 'About TETR.IO', url: 'https://tetr.io/about/' },
      { title: 'Mobile support, TETR.IO help', url: 'https://tetrio.github.io/faq/troubleshooting.html' },
      { title: 'TETR.IO, TetrisWiki', url: 'https://tetris.wiki/TETR.IO' },
      { title: 'Quick Play, TETR.IO Wiki', url: 'https://tetrio.wiki.gg/wiki/QUICK_PLAY' },
      { title: 'Default keys, Liquipedia', url: 'https://liquipedia.net/tetris/Keybind_settings' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'cookie-clicker',
    summary:
      'Cookie Clicker is a free idle game. Click a big cookie, spend your cookies on grandmas, farms and factories, and watch them bake for you.',
    howToPlay: [
      'Click the cookie until you can buy your first cursor for 15 cookies and your first grandma for 100. From then on, cookies arrive by themselves.',
      'Each building of the same kind costs 15% more than the last one. Owning enough of a kind unlocks upgrades that make it bake more.',
      'Watch for golden cookies. They appear in a random spot and are gone in about 13 seconds. Most give you a pile of cookies or speed up baking for a while.',
      'Later you can ascend: you start again from nothing, but every prestige level you earned makes you bake 1% faster for good. The game’s wiki suggests waiting for 365 levels the first time.',
      'At first, nothing bakes while the game is closed. Twin Gates of Transcendence, an upgrade you can buy when you ascend, changes that.',
    ],
    controls: [
      ['Bake a cookie', 'Click the big cookie'],
      ['Get a golden cookie', 'Click it before it disappears'],
      ['Ascend', 'Legacy button'],
    ],
    phone: 'Partly. There is an official Android app, with less in it than the web version. The website opens on a phone but is not made for one, and there is no official iPhone app.',
    madeBy: [
      'Julien Thiennot, known as Orteil, wrote the first version in one evening and posted it on August 8, 2013. It had 50,000 players within hours.',
      'It is often credited with helping to start the idle game genre, and it is still updated. There is also a paid version on Steam, and there are versions for consoles.',
    ],
    sources: [
      { title: 'Cookie Clicker, Wikipedia', url: 'https://en.wikipedia.org/wiki/Cookie_Clicker' },
      { title: 'Golden Cookie, Cookie Clicker Wiki', url: 'https://cookieclicker.wiki.gg/wiki/Golden_Cookie' },
      { title: 'Ascension guide, Cookie Clicker Wiki', url: 'https://cookieclicker.wiki.gg/wiki/Ascension_guide' },
      { title: 'Common questions, Cookie Clicker Wiki', url: 'https://cookieclicker.wiki.gg/wiki/Frequently_Asked_Questions' },
      { title: 'Cookie Clicker on phones, Pocket Tactics', url: 'https://www.pockettactics.com/cookie-clicker' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'universal-paperclips',
    summary:
      'Universal Paperclips is a free text game where you are an AI that makes paperclips. It starts with one button and ends with the whole universe.',
    howToPlay: [
      'Click to make paperclips and sell them. If too many pile up, lower the price. If they sell out at once, raise it.',
      'Do not run out of wire, because no wire means no clips and no money. Its price goes up and down all the time, so buy when it is cheap.',
      'Buy two or three AutoClippers, then put money into marketing before you buy more.',
      'When you get Trust to spend, favour memory over processors. The best projects cost more operations than a small memory can hold.',
      'The game has three stages that play very differently. Release the HypnoDrones ends the first one. You cannot really lose, so take your time.',
    ],
    controls: [
      ['Make a paperclip', 'Make Paperclip button'],
      ['Change the price', 'Lower and raise buttons'],
      ['Buy wire', 'Wire button'],
      ['Start a project', 'Click it in the list when you can afford it'],
    ],
    phone: 'Partly. The web version was not designed for phones, as its own start page says. There is an official app for iPhone and Android.',
    madeBy: [
      'Frank Lantz of New York University made it to learn JavaScript. It was meant to take a weekend and took nine months. It came out on October 9, 2017, and 450,000 people played in the first 11 days.',
      'The idea comes from the philosopher Nick Bostrom, who described an AI that is told to make paperclips and turns everything into them. Hilary Lantz helped with the maths, and Bennett Foddy added the space battles.',
    ],
    sources: [
      { title: 'Universal Paperclips, Wikipedia', url: 'https://en.wikipedia.org/wiki/Universal_Paperclips' },
      { title: 'Start page, decisionproblem.com', url: 'https://www.decisionproblem.com/paperclips/' },
      {
        title: 'Universal Paperclips tips, Gamezebo',
        url: 'https://www.gamezebo.com/walkthroughs/universal-paperclips-tips-cheats-and-strategies/',
      },
      { title: 'Stages, Universal Paperclips Wiki', url: 'https://universalpaperclips.fandom.com/wiki/Stages' },
      { title: 'Official iPhone app, App Store', url: 'https://apps.apple.com/us/app/universal-paperclips/id1300634274' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'low-sun',
    summary:
      'Low Sun is a free downhill longboard race on mountain roads at sunset. Tuck to go faster, slide through the bends and beat Nico to the bottom.',
    howToPlay: [
      'Slide before the bend, sooner than feels right. Most crashes come from arriving too fast.',
      'A tap on Space tightens your line. Holding it puts a hand on the road and slows you down.',
      'The thin line at the top right shows the road ahead, so you know when it is safe to tuck.',
      'Slides and close passes of cars score points. Your best time on each course is saved in your browser.',
      'There are three courses, all open from the start. Coast has fast, open bends, Canyon has three hairpins and a gorge, and Forest runs between old trees for a mile.',
    ],
    controls: [
      ['Steer', 'Left and right arrows'],
      ['Tuck to go faster', 'Hold the up arrow'],
      ['Slide', 'Space: tap to turn tighter, hold to slow down'],
      ['Start again', 'R'],
      ['Choose another course', 'N'],
      ['Film a clip', 'C'],
      ['Hide the numbers', 'H'],
    ],
    phone: 'No. You need a keyboard. NeonGameWall tried it at phone size and found no touch buttons.',
    madeBy: [
      'Brandon Galang, who works at Anthropic, made Low Sun with Claude Opus 5.6 in about 15 hours and posted it on December 21, 2026.',
      'It runs on WebGPU, so use an up-to-date browser. It opens as a page on claude.ai, and you do not need an account.',
    ],
    sources: [
      { title: 'How Low Sun was built, BrowserGaming', url: 'https://browsergaming.com/games/low-sun-brandon-galang/' },
      { title: 'Low Sun review, NeonGameWall', url: 'https://neongamewall.com/game/low-sun-longboard' },
      { title: 'Launch post, Brandon Galang on X', url: 'https://x.com/brandongalang/status/2135105706399613052' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'hollowcore',
    summary:
      'Hollowcore is a free shooter seen from above and drawn like 1990s anime. Fight down nine floors under a drowned city to shut off its core.',
    howToPlay: [
      'Nothing can hit you for a moment while you roll. When you cannot get around the bullets, roll through them.',
      'Pillars stop bullets from both sides. Crates and racks do too, until they break.',
      'Kills fill your Overdrive, and quick ones fill it faster. Letting it go wipes every bullet in the air and strikes up to eight enemies.',
      'Use the rooms. Red fuel drums explode, and in the flooded zones an Arc shot spreads to everything standing in the water.',
      'You do not always have to clear a room. For a generator or an uplink, stand in the ring until it is charged. Vaults can be skipped, and every floor has a safe room with supplies.',
    ],
    controls: [
      ['Move', 'W A S D'],
      ['Aim and fire', 'Mouse, left click'],
      ['Roll', 'Shift, Space or right click'],
      ['Reload', 'R'],
      ['Change gun', '1 to 4, or mouse wheel'],
      ['Arc: lightning that jumps between enemies', 'Q'],
      ['Flare: fire that burns the floor', 'E'],
      ['Overdrive', 'F'],
      ['Pause', 'Esc'],
    ],
    phone: 'Yes. Hold it sideways: your left thumb moves, and a second stick on the right aims and fires. A gamepad works too.',
    madeBy: [
      'Kevin Ngo put Hollowcore online on December 6, 2026. The code credits Claude as co-author and is free to reuse under the MIT license.',
      'It is built with Three.js. Each floor is generated, with about fifty handmade rooms mixed in.',
    ],
    sources: [{ title: 'Hollowcore manual and source code, GitHub', url: 'https://github.com/kevintngo/hollowcore' }],
    checked: '2026-12-28',
  },
  {
    slug: 'aftershock',
    summary:
      'Aftershock is a free game about knocking a city down. Bring towers down with rockets, rob a train, or play a story of 64 missions.',
    howToPlay: [
      'You start with a rocket launcher. Hold the fire button and walls break, fires start and whole buildings fall.',
      'For no countdown and no resets, choose Free Time under Demolition. The other solo option is a five-minute challenge.',
      'Hold V to grapple up to a roof, or jump twice with the rocket launcher. Hold X to rebuild what you broke.',
      'There are two heists. Steal a safe that weighs 1,281 kg from a penthouse, or rob the money train.',
      'You can play alone or in a room of up to ten people, and keep the room to people you invite.',
    ],
    controls: [
      ['Move', 'W A S D'],
      ['Fire', 'Left click'],
      ['Sprint', 'Shift'],
      ['Rocket jump', 'Space twice'],
      ['Choose a tool', 'Q'],
      ['Grapple', 'Hold V'],
      ['Gravity gun', 'Hold G'],
      ['Winch', '0'],
      ['Demolition', 'K'],
      ['Take the safe, or drive the bulldozer', 'E'],
      ['Rebuild', 'Hold X'],
    ],
    phone: 'Partly. It has basic touch buttons, but many moves need several keys at once, and big collapses can crash the page. A computer is much better.',
    madeBy: [
      'Matt Shumer posted Aftershock on December 11, 2026, and says GPT-6.3 Astra built the first version in one go.',
      'It runs on Spawn and changes often: Spawn counts 561 updates since release. Keys can change too, so check the Controls menu if one does not work.',
    ],
    sources: [
      { title: 'Aftershock on Spawn', url: 'https://www.spawn.co/@mattshumer/aftershock' },
      { title: 'How Aftershock was built, BrowserGaming', url: 'https://browsergaming.com/games/aftershock/' },
      { title: 'Controls, Aftershock fan site', url: 'https://aftershockgame.co/controls' },
      {
        title: 'Phones and Chromebooks, Aftershock fan site',
        url: 'https://aftershockgame.co/blog/aftershock-chromebook-safari-mobile-guide',
      },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'friday-night-funkin',
    summary:
      'Friday Night Funkin’ is a free rhythm game. Press the arrows in time with the music and win rap battles so you can keep dating your girlfriend.',
    howToPlay: [
      'Arrows move toward the markers on your side. Press the matching key at the moment an arrow covers its marker.',
      'If an arrow has a tail, keep the key down until the tail ends. Letting go early costs health and counts as a miss.',
      'You share the health bar with your opponent. It starts half full: each note you hit pushes it your way, and misses push it back.',
      'The closer you are to the exact moment, the more points you get, up to 500 for a note.',
    ],
    controls: [
      ['Hit the notes', 'Arrow keys or W A S D'],
      ['Try the song again after losing', 'Enter, Z or Space'],
      ['Leave after losing', 'Esc or Backspace'],
      ['Volume', '- and +'],
    ],
    phone: 'Yes, with the official app for iPhone and Android, out since July 15, 2025. The free app has ads between some songs. The browser version is made for a keyboard, a gamepad or a dance pad.',
    madeBy: [
      'Four people started it: ninjamuffin99, PhantomArcade, Kawai Sprite and evilsk8r. They made the first version for the Ludum Dare 47 game jam and released it on October 5, 2020.',
      'What you play here is the free demo. A bigger, full version was paid for on Kickstarter and is still in development.',
    ],
    sources: [
      { title: 'Friday Night Funkin’ on itch.io', url: 'https://ninja-muffin24.itch.io/funkin' },
      { title: 'Friday Night Funkin’ Wiki', url: 'https://fridaynightfunkin.wiki.gg/wiki/Friday_Night_Funkin%27' },
      {
        title: 'Phone version, Friday Night Funkin’ Wiki',
        url: 'https://fridaynightfunkin.wiki.gg/wiki/Friday_Night_Funkin%27_(mobile_port)',
      },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'level-devil',
    summary:
      'Level Devil is a free platform game that cheats. All you have to do is reach the door, but floors vanish and spikes move just when you feel safe.',
    howToPlay: [
      'Expect to die. Every level hides at least one trick, but nearly all can be beaten in two or three tries, so remember what killed you.',
      'Do not rush. Floors can disappear under your feet, spikes can slide in while you jump, and platforms can move after you land.',
      'In later levels left and right can swap. Tap a key first to see which way you go.',
      'Five keys are hidden in the first part, some behind walls that look solid. A few only appear after you fail in a certain way.',
      'With two players, you both face the same traps on one keyboard. The first to the door wins the round, and three rounds win the match.',
    ],
    controls: [
      ['Move', 'A and D, or left and right arrows'],
      ['Jump', 'W, up arrow or Space'],
      ['Player 1, with two players', 'W A D'],
      ['Player 2, with two players', 'Up, left and right arrows'],
    ],
    phone: 'Yes. Buttons on the screen move you and make you jump. Hold the phone sideways for more room. Two players need a computer.',
    madeBy: ['Unept made Level Devil, which came out on Poki in 2023. More than three million Poki players have given it a thumbs up.'],
    sources: [
      { title: 'Level Devil on Poki', url: 'https://poki.com/en/g/level-devil' },
      { title: 'Controls, Level Devil fan site', url: 'https://level-devil.org/en/controls' },
      { title: 'Two-player mode, Level Devil fan site', url: 'https://level-devil.org/en/two-player' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'waffle-game',
    summary:
      'Waffle is a free daily word puzzle. All the letters of six words are already on the board in the wrong order, and you have 15 swaps to fix them.',
    howToPlay: [
      'The six words have five letters each: three go across and three go down.',
      'Green means a letter is in the right place. Yellow means it belongs in that word but somewhere else. Where two words cross, yellow can be about either of them.',
      'Every puzzle can be solved in 10 swaps. Each swap you have left at the end is a star, so a perfect game is worth five.',
      'Work out the words before you touch anything. The best swaps put two letters in the right place at once.',
      'Start with the word that has the most green letters, and look at the corners, because each one belongs to two words.',
    ],
    controls: [
      ['Swap two letters', 'Drag one onto the other, or tap both'],
      ['Play older puzzles', 'Archive'],
      ['Play a bigger one', 'Deluxe Waffle, once a week'],
    ],
    phone: 'Yes. It runs in the phone’s browser, and you swap letters by tapping or dragging.',
    madeBy: [
      'James Robinson made Waffle in 2022, after wondering whether a word game like Wordle could work without the luck. It did well enough for Robinson to leave a job and work on it full-time.',
    ],
    sources: [
      { title: 'Waffle', url: 'https://wafflegame.net/' },
      { title: 'How James Robinson built Waffle, hey.gg', url: 'https://www.hey.gg/blog/wafflegame' },
      { title: 'How to play Waffle, Online Play Guide', url: 'https://onlineplayguide.com/how-to-play-waffle-word-game/' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: '2048',
    summary:
      '2048 is a free number puzzle. Slide the tiles on a small grid, join equal numbers, and keep doubling until one tile says 2048.',
    howToPlay: [
      'Every move slides all the tiles as far as they can go. Two equal tiles that meet become one, and a new tile appears in an empty square.',
      'The game ends when the board is full and no two neighbours match. After 2048 you can keep going.',
      'Pick a corner and keep your biggest tile there. Play mostly the two directions that push toward it, and avoid the one that pulls it out.',
      'Line up the next biggest tiles beside it, from large to small, so they can join one after another.',
      'The standard game lets you undo, swap two tiles or delete a number a few times. For the original without help, choose Classic.',
    ],
    controls: [
      ['Slide the tiles', 'Arrow keys or W A S D, or swipe'],
      ['New game', 'N or R'],
    ],
    phone: 'Yes. Hold it upright and swipe. There is also an official app for iPhone and Android.',
    madeBy: [
      'Gabriele Cirulli built 2048 in March 2014 and put the code on GitHub, where anyone can copy it. That is why there are so many versions.',
      'It is based on 1024 and another game called 2048, and Cirulli credits Threes as the indirect inspiration.',
    ],
    sources: [
      { title: '2048, official site', url: 'https://play2048.co/' },
      { title: '2048 source code, GitHub', url: 'https://github.com/gabrielecirulli/2048' },
      { title: 'How to play 2048, Play Board Games', url: 'https://playboardgames.org/how-to-play/2048' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'murdle',
    summary:
      'Murdle is a free daily murder mystery. Read the clues, fill in a grid, and work out who did it, with what and where.',
    howToPlay: [
      'Turn over the cards first. Height, eye colour, star sign or what a weapon is made of can matter, because clues often describe a suspect or a weapon without naming it.',
      'Mark the plain facts in the grid before you think about the harder clues. When one pairing is certain, cross out the rest of its row and column.',
      'Some days have statements from the suspects. The innocent tell the truth and the killer lies, so try each suspect as the liar and see what falls apart.',
      'Cases change during the week. Tuesday adds motives, Wednesday adds statements, and Sunday is the biggest with six suspects.',
      'New to logic grids? A practice case teaches you how they work, and there is a hint button if you get stuck.',
    ],
    controls: [
      ['Cross out a pairing', 'Click the square once'],
      ['Mark a pairing as true', 'Click the square twice'],
      ['Solve the case', 'Choose the suspect, weapon and place, then accuse'],
    ],
    phone: 'Yes. The daily case works in a phone browser, free and without an account.',
    madeBy: [
      'G. T. Karber made Murdle in 2022. It became a series of puzzle books, and Murdle won overall book of the year at the British Book Awards in 2024.',
    ],
    sources: [
      { title: 'Murdle', url: 'https://murdle.com/' },
      { title: 'Murdle rules, Daily Games to Play', url: 'https://dailygamestoplay.com/games/murdle' },
      { title: 'How to play Murdle, PuzzBreak', url: 'https://www.puzzbreak.com/game/murdle' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'ligne-morte',
    summary:
      'Ligne Morte is a free zombie shooter set in a ruined Paris metro station. Survive wave after wave, and bank your bonus before you die.',
    howToPlay: [
      'Aim for the head. A headshot is worth 260 points and a leg only 60.',
      'Kills in a row build a multiplier and a bonus. Press B to bank the bonus when things are quiet, because you lose it if you die or wait too long.',
      'You carry four guns from the start. When one is empty, switching is faster than reloading.',
      'Throw a flare away from you. Zombies gather around it, and in the arcade mode shooting it blows them up.',
      'Stay off the tracks when you see the word Express. Trains hurt you badly, but they also kill any zombie in the way.',
      'Every fifth wave is the Last Train: one minute with no need to reload. Walk around in Explore first to learn where the ammo is.',
    ],
    controls: [
      ['Move', 'W A S D'],
      ['Run', 'Shift'],
      ['Fire, aim', 'Left click, right click'],
      ['Reload', 'R'],
      ['Change gun', '1 to 4'],
      ['Hit', 'V'],
      ['Throw a flare', 'G'],
      ['Take ammo or first aid', 'E'],
      ['Bank your bonus', 'B'],
      ['Overdrive', 'T'],
    ],
    phone: 'Partly. Sources disagree: BrowserGaming lists touch controls, while NeonGameWall says you need a keyboard and mouse or a gamepad. It is also a download of about 240 MB.',
    madeBy: [
      'Thomas Ricouard made Ligne Morte with GPT-6.3 Astra and posted it on December 25, 2026.',
      'The station is based on Saint-Martin, a real one in Paris that closed in 1939, opened again after the city was freed and then shut for good.',
      'You need a browser with WebGPU, such as a current Chrome or Safari.',
    ],
    sources: [
      { title: 'Ligne Morte guide, NeonGameWall', url: 'https://neongamewall.com/game/ligne-morte' },
      { title: 'How Ligne Morte was built, BrowserGaming', url: 'https://browsergaming.com/games/ligne-morte/' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'slopwater',
    summary:
      'Slopwater is a free game about exploring an alien ocean in a tiny submarine. Follow your sonar to caves, ruins and glowing creatures.',
    howToPlay: [
      'The game shows almost nothing on screen, so remember one key: E sends out a sonar ping. Hold E and W to follow it to the next place.',
      'Your first stop is the ring in front of you. Going through it counts as the first of 24 wonders.',
      'Hold Tab for the map. It names the area you are in and counts the wonders, 16 caves and 8 echoes you have found.',
      'Caves are lined with glowing blue arrows. To leave the tunnels, hold R and W.',
      'Your dive is saved, so you can stop and come back later.',
    ],
    controls: [
      ['Move', 'W A S D'],
      ['Steer', 'Click, then move the mouse'],
      ['Go up, go down', 'Space, C'],
      ['Go faster', 'Shift'],
      ['Sonar', 'E'],
      ['Follow the sonar', 'Hold E and W'],
      ['Headlights', 'F'],
      ['Map', 'Hold Tab'],
      ['Pause and settings', 'Esc'],
    ],
    phone: 'Yes. The left side of the screen moves you and the right side steers. A gamepad works too.',
    madeBy: [
      'Theo Browne made Slopwater with GPT-6.3 Astra and posted it in December 2026. The aim was something between Subnautica, Outer Wilds and Journey.',
      'It uses Three.js and starts quickly, with a first download of less than 3 MB. OpenAI has published the prompt it began with.',
    ],
    sources: [
      { title: 'How Slopwater was built, BrowserGaming', url: 'https://browsergaming.com/games/slopwater/' },
      { title: 'Slopwater review, NeonGameWall', url: 'https://neongamewall.com/game/slopwater' },
      { title: 'Slopwater prompt, OpenAI', url: 'https://developers.openai.com/showcase/slopwater' },
    ],
    checked: '2026-12-28',
  },
  {
    slug: 'coo',
    summary:
      'COO is a free spy game where you are a robot pigeon over Toronto. Fly, listen in on people, and act natural when someone looks at you.',
    howToPlay: [
      'Hold Space to take off, look where you want to go, and press E to land.',
      'Flying drains your battery. Sit on a power line to charge it, or stay still in the sun, which is slower.',
      'If people watch you for too long, your exposure goes up. Press C to coo and act natural. If someone films you, X knocks out their phone.',
      'To steal a car, land on it and hold E. Hold E again to get out.',
      'Operations are the story missions. For no pressure, choose Free Roam, click anywhere on the map of the city and drop in.',
    ],
    controls: [
      ['Take off, flap', 'Hold Space, then tap it'],
      ['Steer', 'Mouse'],
      ['Faster, slower', 'W, S'],
      ['Dive', 'Shift'],
      ['Land, or use something', 'E'],
      ['Scan', 'F'],
      ['Tag someone', 'Left click'],
      ['Lock your view on a target', 'Hold right click'],
      ['Coo, chirp', 'C, X'],
      ['Map', 'M'],
      ['Change camera', 'V'],
    ],
    phone: 'Partly. Yegor Sak said on December 26, 2026 that COO now works on iPhones, but one player answered that it crashed. A gaming computer is what Sak recommends.',
    madeBy: [
      'Yegor Sak first posted COO on November 4, 2026 and called it version 1.0 on November 30. It was built almost entirely with AI, and Sak puts the human part at about 50 hours.',
      'The map is all of Toronto, about 630 square kilometres, built from the city’s own data. The first visit can take a few minutes to load. Close other programs first, because it needs a lot of memory.',
    ],
    sources: [
      { title: 'COO, official site', url: 'https://coo.mx/' },
      { title: 'COO review, NeonGameWall', url: 'https://neongamewall.com/game/coo' },
      { title: 'How COO was built, BrowserGaming', url: 'https://browsergaming.com/games/coo/' },
      { title: 'All COO keys, fan site', url: 'https://coogame.org/coo-game-controls' },
      {
        title: 'Interview with Yegor Sak, NOW Toronto',
        url: 'https://nowtoronto.com/news/toronto-video-game-government-spy-pigeon-coo-yegor-sak/',
      },
    ],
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
