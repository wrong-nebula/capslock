import { CREATORS, type Creator } from './creators';

export interface ProfileSource {
  title: string;
  url: string;
}

export interface CreatorProfile {
  /** X handle of an entry in CREATORS. */
  x: string;
  /** Set for a team, so structured data does not call it a person. */
  kind?: 'studio';
  name: string;
  /** The game people know this creator for. It goes in the page title. */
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
 * Profiles exist only for people we can say something specific and sourced about. Every other creator has a simple
 * page with their games, which stays out of search engines because it repeats what the game pages already say.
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
  {
    x: 'KodubDev',
    name: 'Kodub',
    knownFor: 'PolyTrack',
    summary:
      'Kodub is the developer of PolyTrack, a low-poly racing game with loops, jumps and a track editor, and of about ten smaller browser and VR projects.',
    site: 'https://www.kodub.com/',
    games: [
      {
        slug: 'polytrack',
        notes: [
          'PolyTrack is heavily inspired by TrackMania: you race the clock, not other cars, and try to shave milliseconds off your time. If a run goes wrong, R or Enter restarts the track at once.',
          'Kodub writes it in TypeScript and JavaScript, with Three.js for the graphics and Ammo.js for the physics. All the menus are plain HTML and CSS.',
          'The level editor lets you build a track and export it for other people to drive. Version 0.6.0, from March 10, 2026, added experimental multiplayer and more ways to customise the car. Version 0.6.3, from September 16, added a Track of the Week.',
        ],
      },
    ],
    more: [
      { title: 'DustSim', url: 'https://www.kodub.com/apps/dustsim', note: 'A physics sandbox with millions of particles.' },
      { title: 'Snakes without Brakes', url: 'https://www.kodub.com/apps/snakeswithoutbrakes', note: 'A snake puzzle game made in 16 days for a 2020 game jam.' },
      { title: 'Big Bubbles', url: 'https://www.kodub.com/apps/bigbubbles', note: 'Absorb smaller bubbles until you outgrow the observable universe.' },
    ],
    sources: [
      { title: 'PolyTrack on itch.io', url: 'https://kodub.itch.io/polytrack' },
      { title: 'How PolyTrack was made, Kodub on itch.io', url: 'https://itch.io/t/3293744/how-did-you-do-this' },
      { title: 'PolyTrack updates', url: 'https://kodub.itch.io/polytrack/devlog' },
      { title: 'kodub.com', url: 'https://www.kodub.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'mattshumer_',
    name: 'Matt Shumer',
    knownFor: 'Aftershock',
    summary:
      'Matt Shumer made Aftershock, a browser game about knocking down a city with a rocket launcher. Shumer runs the AI company OthersideAI, known for HyperWrite, and reviews new AI models.',
    site: 'https://shumer.dev/',
    games: [
      {
        slug: 'aftershock',
        notes: [
          'Shumer posted Aftershock on December 11, 2026, and says GPT-6.3 Astra built it in one go. Gizmodo points out that Shumer had been trying versions of the idea for at least a month.',
          'It kept changing after launch, with zombies, heists, rooms for up to ten players and a story of 64 missions. On December 28, 2026, Spawn, the site that hosts it, counted 1.3 million plays and 561 updates.',
          'You start in the middle of a city with the rocket launcher in hand. Hold V to grapple and hold X to rebuild. For destruction without a countdown, choose Free Time under Demolition.',
        ],
      },
    ],
    more: [
      { title: 'VICE DELTA', url: 'https://www.spawn.co/@mattshumer/vice-delta', note: 'A neon city to walk or cross by hoverbike. Spawn counts 712 prompts.' },
      { title: 'DEADFALL', url: 'https://www.spawn.co/@mattshumer/deadfall', note: 'Snowboard from a glacier to a midnight forest.' },
    ],
    sources: [
      { title: 'Launch post, Matt Shumer on X', url: 'https://x.com/mattshumer_/status/2131474253505573013' },
      {
        title: 'Aftershock, Gizmodo',
        url: 'https://gizmodo.com/is-this-the-first-ai-generated-video-game-thats-actually-fun-2000852178',
      },
      { title: 'Aftershock on Spawn', url: 'https://www.spawn.co/@mattshumer/aftershock' },
      { title: 'How Aftershock was built, BrowserGaming', url: 'https://browsergaming.com/games/aftershock/' },
      { title: 'shumer.dev', url: 'https://shumer.dev/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'ninja_muffin99',
    name: 'Cameron Taylor',
    knownFor: 'Friday Night Funkin’',
    summary:
      'Cameron Taylor, known online as ninjamuffin99, is the programmer who started Friday Night Funkin’, the rhythm game made with PhantomArcade, evilsk8r and Kawai Sprite.',
    games: [
      {
        slug: 'friday-night-funkin',
        notes: [
          'It began as a weekend project. On October 2, 2020, Taylor learned that the Ludum Dare 47 game jam was about to start, and went looking for artists and a musician. The first version was out on October 5.',
          'Taylor wanted something like the old PlayStation rhythm games PaRappa the Rapper and Gitaroo Man. You press the arrow keys as the arrows line up, and win a rap battle to keep dating your girlfriend.',
          'A bigger demo followed on Newgrounds and itch.io on November 1, 2020. In April 2021 a Kickstarter for a full version passed its $60,000 goal within hours and went on to raise more than $2 million. That full version is still being made.',
          'The code is open source, which is one reason there are so many fan-made mods. The art and music are not free to reuse.',
        ],
      },
    ],
    sources: [
      { title: 'Friday Night Funkin’, Wikipedia', url: 'https://en.wikipedia.org/wiki/Friday_Night_Funkin%27' },
      { title: 'Development, Friday Night Funkin’ Wiki', url: 'https://fridaynightfunkin.wiki.gg/wiki/Friday_Night_Funkin%27/Development' },
      {
        title: 'Interview, 100 Mile Free Press',
        url: 'https://100milefreepress.net/2020/11/21/south-cariboo-game-designer-reaps-success/',
      },
      { title: 'Friday Night Funkin’ on itch.io', url: 'https://ninja-muffin24.itch.io/funkin' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'Unept',
    name: 'Adam Corey',
    knownFor: 'Level Devil',
    summary: 'Adam Corey, known as Unept, made Level Devil, the platform game where the floor, the spikes and even the exit door play tricks on you.',
    site: 'https://www.unept.com/',
    games: [
      {
        slug: 'level-devil',
        notes: [
          'Corey first made Level Devil as a joke to troll friends. It came out on Poki on November 18, 2023, reached phones in February 2024, and has more than three million upvotes from Poki players.',
          'It was built with Stencyl, a game engine that does not require writing code.',
          'All you have to do is reach the door. Expect to die on the first try, because every level hides at least one trick. Nearly all of them can be beaten in two or three tries. There is also a two-player mode: both of you face the same traps, and the first one to the door wins.',
        ],
      },
    ],
    more: [
      { title: 'Unicycle Hero', url: 'https://poki.com/en/g/unicycle-hero', note: 'An earlier Unept game, also on Poki.' },
      { title: 'Lava Bird', url: 'https://poki.com/en/g/lava-bird', note: 'Another early one that moved to Poki.' },
    ],
    sources: [
      { title: 'Level Devil press kit', url: 'https://unept.notion.site/?pvs=74' },
      { title: 'Level Devil’s Ascent, Con Freaks & Geeks', url: 'https://www.confreaksandgeeks.com/level-devils-ascent/' },
      { title: 'Level Devil on Poki', url: 'https://poki.com/en/g/level-devil' },
      { title: 'unept.com', url: 'https://www.unept.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'ncasenmare',
    name: 'Nicky Case',
    knownFor: 'We Become What We Behold',
    summary:
      'Nicky Case makes story games and playable explanations for the browser, including We Become What We Behold, Adventures With Anxiety and The Evolution of Trust.',
    site: 'https://ncase.me/',
    games: [
      {
        slug: 'we-become-what-we-behold',
        notes: [
          'This five-minute game about news cycles came out in October 2016 after two months of work. You hold the camera, and whatever you photograph changes how the crowd behaves.',
          'Case had been working in journalism, and says a lot of the frustration from that time went into it.',
          'The code and art are in the public domain, so anyone can remix the game without asking. Players have translated it into several languages.',
        ],
      },
      {
        slug: 'adventures-with-anxiety',
        notes: [
          'In this interactive story from 2019 you do not play the human. You play their anxiety, a wolf whose job is to keep them safe.',
          'Case drew on living with an anxiety disorder. The wolf was first planned as a plain bully, until Case asked what anxiety actually wants and turned it into an overeager guard dog.',
        ],
      },
    ],
    more: [
      { title: 'The Evolution of Trust', url: 'https://ncase.me/trust/', note: 'A playable guide to why people trust each other, from 2017.' },
      { title: 'Parable of the Polygons', url: 'https://ncase.me/polygons/', note: 'A playable post on the shape of society, from 2014.' },
      { title: 'Loopy', url: 'https://ncase.me/loopy/', note: 'Draw a system and watch it run.' },
    ],
    sources: [
      { title: 'We Become What We Behold on itch.io', url: 'https://ncase.itch.io/wbwwb' },
      { title: 'Adventures With Anxiety on itch.io', url: 'https://ncase.itch.io/anxiety' },
      { title: 'What did I learn this decade?, Nicky Case', url: 'https://blog.ncase.me/2010-2019/' },
      { title: 'All projects, Nicky Case', url: 'https://ncase.me/projects/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'jamesjessian',
    name: 'James Robinson',
    knownFor: 'Waffle',
    summary:
      'James Robinson, also known as Jessian, made the daily word game Waffle and now works on it full-time at Waffle Studio.',
    site: 'https://wafflegame.net/',
    games: [
      {
        slug: 'waffle-game',
        notes: [
          'Waffle started with the washing-up. Robinson was thinking about how much of Wordle is luck, and wondered what would happen if you got all the letters from the start. The first paper version was drawn on a Thursday and had taken shape by the next Tuesday.',
          'All six words are already on the grid, but the letters are mixed up. You get 15 swaps to put them right, and the more you have left at the end, the better your score in stars. Each puzzle has one solution.',
          'About 800 people played on the first day, and articles in PC Gamer, Lifehacker and CNET brought more. Robinson wrote the program that generates the puzzles, but still checks them by playing.',
        ],
      },
    ],
    sources: [
      { title: 'How James Robinson built Waffle, hey.gg', url: 'https://www.hey.gg/blog/wafflegame' },
      { title: 'James Robinson on Hacker News', url: 'https://news.ycombinator.com/item?id=42748965' },
      { title: 'Waffle', url: 'https://wafflegame.net/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'gabrielecirulli',
    name: 'Gabriele Cirulli',
    knownFor: '2048',
    summary: 'Gabriele Cirulli is the web developer who made 2048, the sliding number puzzle that went around the world in 2014.',
    games: [
      {
        slug: '2048',
        notes: [
          'Cirulli built most of 2048 in a weekend, for fun, and put it online on March 9, 2014. Someone posted it to Hacker News, where it reached first place. By May, more than 23 million people had played.',
          'It was a new take on two games Cirulli was hooked on, 1024! and another called 2048. Both came from Threes, which Cirulli did not know at the time and has credited since as the origin of them all.',
          'The code went on GitHub under the MIT license, and that led to countless variations. At first Cirulli decided not to make a phone app or profit from it, then changed course and spent a month building one. Much later, Cirulli left a job at 1Password to work on 2048 full-time.',
          'Each move slides every tile in one direction, and two tiles with the same number merge into their sum. You can keep going after you reach 2048.',
        ],
      },
    ],
    sources: [
      {
        title: '2048, success and me, Gabriele Cirulli',
        url: 'https://web.archive.org/web/20140517152011/http:/gabrielecirulli.com/articles/2048-success-and-me',
      },
      { title: 'Interview, hey.gg', url: 'https://www.hey.gg/blog/2048' },
      { title: '2048, Wikipedia', url: 'https://en.wikipedia.org/wiki/2048_(video_game)' },
      { title: '2048 source code, GitHub', url: 'https://github.com/gabrielecirulli/2048' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'gregkarber',
    name: 'G. T. Karber',
    knownFor: 'Murdle',
    summary: 'G. T. Karber is the writer and programmer behind Murdle, the daily murder mystery puzzle that also became a bestselling series of books.',
    site: 'https://www.gregkarber.com/',
    games: [
      {
        slug: 'murdle',
        notes: [
          'Karber launched Murdle in 2022. Each day there is a new murder, and you work out who did it, how and where from a few clues and a grid, as in a classic logic puzzle. Some cases also ask why.',
          'The first two books came out in 2023, and Murdle was the bestselling book in the United Kingdom that Christmas. In May 2024 it was named overall book of the year at the British Book Awards.',
          'Karber is also general secretary of the Hollywood Mystery Society, and has made other small web games, a musical and a number of short mysteries.',
        ],
      },
    ],
    sources: [
      { title: 'G. T. Karber, Wikipedia', url: 'https://en.wikipedia.org/wiki/G._T._Karber' },
      { title: 'gregkarber.com', url: 'https://www.gregkarber.com/' },
      { title: 'Murdle', url: 'https://murdle.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'Dimillian',
    name: 'Thomas Ricouard',
    knownFor: 'Ligne Morte',
    summary:
      'Thomas Ricouard made Ligne Morte, a zombie shooter set in a ruined Paris metro station. Ricouard works on Codex at OpenAI and also wrote Ice Cubes, an open-source Mastodon app.',
    site: 'https://dimillian.app/',
    games: [
      {
        slug: 'ligne-morte',
        notes: [
          'Ricouard posted Ligne Morte on December 25, 2026. It was made with GPT-6.3 Astra, and the sound mixes effects from OpenAI’s sound tools with free recordings. The station, trains, signs and weapons were made for the game. Some textures and props come from the free library Poly Haven.',
          'Zombies arrive in waves, and every fifth wave a crowded train pulls in. A shot to the head scores 260 points and a leg only 60. Quick kills build a bonus. Press B to bank it, because you lose it if you die or slow down.',
          'It needs WebGPU, and the first load is large at about 240 MB. To learn the station without being chased, start with Explore.',
        ],
      },
    ],
    more: [
      { title: 'Dark Veil', url: 'https://playdarkveil.com/', note: 'A dark fantasy roguelite with guns, spells and a hand of cards.' },
      { title: 'Afterlight', url: 'https://afterlight-piscine-des-ormes.openai.chatgpt.site/', note: 'Walk through an abandoned swimming pool at golden hour.' },
      { title: 'Ice Cubes', url: 'https://github.com/Dimillian/IceCubesApp', note: 'A Mastodon app written in SwiftUI.' },
    ],
    sources: [
      { title: 'How Ligne Morte was built, BrowserGaming', url: 'https://browsergaming.com/games/ligne-morte/' },
      { title: 'How to play Ligne Morte, Neon Gamewall', url: 'https://neongamewall.com/game/ligne-morte' },
      { title: 'Thomas Ricouard on GitHub', url: 'https://github.com/Dimillian' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'theo',
    name: 'Theo Browne',
    knownFor: 'Slopwater',
    summary:
      'Theo Browne, known online as Theo, made the submarine game Slopwater and keeps a page of AI-made games called TSlop Games. Browne also builds T3 Chat and makes videos on YouTube.',
    site: 'https://t3.gg/',
    games: [
      {
        slug: 'slopwater',
        notes: [
          'Browne posted Slopwater on December 11, 2026, the day GPT-6.3 Astra came out, and made it with that model. The aim was something between Subnautica, Outer Wilds and Journey. OpenAI has published the prompt that started it.',
          'That prompt asked for a place to discover, with strange creatures that do you no harm and almost nothing on screen. So here are the controls: press E to send out a sonar ping, then hold E and W to follow it. Hold Tab for the map, which counts 24 wonders and 16 caves.',
          'The prompt also asked for a surprise in the sky, so go up to the surface at least once.',
        ],
      },
    ],
    more: [
      { title: 'Slopwater, Opus 5.6 Edition', url: 'https://games.tslop.org/slopwater-opus/', note: 'The same idea made again with another model.' },
      { title: 'Slopqwop', url: 'https://games.tslop.org/slopqwop/', note: 'Try to run 100 meters. Three is already hard.' },
      { title: 'Bellmore', url: 'https://games.tslop.org/bellmore/', note: 'An open world where you hunt for bells.' },
    ],
    sources: [
      { title: 'Slopwater and its prompt, OpenAI', url: 'https://developers.openai.com/showcase/slopwater' },
      { title: 'How Slopwater was built, BrowserGaming', url: 'https://browsergaming.com/games/slopwater/' },
      { title: 'Slopwater, Neon Gamewall', url: 'https://neongamewall.com/game/slopwater' },
      { title: 'TSlop Games', url: 'https://games.tslop.org/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'bruno_simon',
    name: 'Bruno Simon',
    knownFor: 'the drivable 3D portfolio',
    summary:
      'Bruno Simon is a creative developer whose portfolio is a small 3D world you explore by car. Simon also teaches Three.js Journey, a course on building 3D for the web.',
    site: 'https://bruno-simon.com/',
    games: [
      {
        slug: 'bruno-simon',
        notes: [
          'The first version came out in 2019 and went viral. Five years later Simon began a new one with the same idea and set the end of 2025 as the deadline, filming the work in a series of devlogs.',
          'The island was built in Blender and runs on Three.js. Its grass is about 78,400 single triangles that repeat, so it always fills the view. Wind, rain, snow and time of day are the same for everyone who visits at that moment.',
          'Drive with WASD or the arrow keys, boost with Shift and jump with Space. There is a racetrack with a leaderboard that resets every day, and visitors can leave short messages for each other in small flames.',
          'The code is on GitHub under the MIT license, and the Blender files are there too.',
        ],
      },
    ],
    more: [
      { title: 'The 2019 portfolio', url: 'https://2019.bruno-simon.com/', note: 'The original version, still online.' },
      { title: 'Three.js Journey', url: 'https://threejs-journey.com/', note: 'A video course that starts from zero.' },
    ],
    sources: [
      { title: 'Portfolio case study, Bruno Simon on Awwwards', url: 'https://www.awwwards.com/brunos-portfolio-case-study.html' },
      { title: 'Portfolio source code, GitHub', url: 'https://github.com/brunosimon/folio-2025' },
      { title: 'bruno-simon.com', url: 'https://bruno-simon.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'ediz_mercan',
    name: 'Ediz Ege Mercan',
    knownFor: 'MOTE',
    summary:
      'Ediz Ege Mercan makes browser experiments in which every picture and sound comes from code, including MOTE, a tiny planet you can wreck and repair.',
    site: 'https://lab.edizegemercan.com/',
    games: [
      {
        slug: 'mote',
        notes: [
          'Mercan directed MOTE and Claude Opus 5.6 wrote the code, between December 21 and 23, 2026, over many rounds of playing and correcting. It has no 3D models, image files or sound files. The whole game is one HTML file.',
          'You land on the planet as a small figure in a red coat, with ten powers on the number keys. Throw a meteor, raise a volcano or open a black hole, then use rewind to put everything back. Hold Space to fly, and scroll to go from the ground to space.',
          'It runs best on a desktop with a real graphics card, and the first load can take about 20 seconds. The code is on GitHub under the MIT license.',
        ],
      },
    ],
    more: [
      { title: 'One Touch', url: 'https://lab.edizegemercan.com/play/one-touch/', note: 'The history of the universe told in five million dominoes.' },
      { title: 'Nobody', url: 'https://lab.edizegemercan.com/play/nobody/', note: 'A face that does not exist, from age 8 to 90.' },
      { title: 'Let Me', url: 'https://lab.edizegemercan.com/play/let-me/', note: 'A short piece about the next fifty years, cut out of paper.' },
    ],
    sources: [
      { title: 'MOTE source code and controls, GitHub', url: 'https://github.com/EddizEge/mote' },
      { title: 'Ediz Ege Mercan Lab', url: 'https://lab.edizegemercan.com/' },
      { title: 'How MOTE was built, BrowserGaming', url: 'https://browsergaming.com/games/mote/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'niclasvestlund',
    name: 'Niclas Vestlund',
    knownFor: 'Lill & Bell',
    summary:
      'Niclas Vestlund made Lill & Bell, a free browser game for kids and adults to play together. Vestlund comes from software testing and builds products with AI in the evenings.',
    site: 'https://www.niclasvestlund.se/?lang=en',
    games: [
      {
        slug: 'lill-and-bell',
        notes: [
          'Vestlund posted Lill & Bell on December 25, 2026, after a few weeks of work. It was built with GPT-6.3 Astra and polished with Claude Opus 5.6. The first idea, called Genesis, was to let the people of a small world build it themselves.',
          'Up to four people can play, each on their own screen. You can take the train to another town, dive with whales, ride a dinosaur or stay home and draw.',
          'There are no accounts, no chat, no ads and nothing to buy, and it works on phones and tablets. For children who cannot read yet, there is a Picture mode. It is still an early version.',
        ],
      },
    ],
    more: [
      {
        title: 'How I built a 3D world with AI without knowing Blender',
        url: 'https://www.niclasvestlund.se/artiklar/bygga-3d-spel-med-ai-utan-blender?lang=en',
        note: 'Vestlund’s own account of the work behind the game.',
      },
    ],
    sources: [
      { title: 'Launch post, Niclas Vestlund on X', url: 'https://x.com/niclasvestlund/status/2136383808857411667' },
      { title: 'About the project, Niclas Vestlund', url: 'https://www.niclasvestlund.se/projekt/lill-and-bell?lang=en' },
      { title: 'Lill & Bell', url: 'https://lillandbell.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'yegor',
    name: 'Yegor Sak',
    knownFor: 'COO',
    summary:
      'Yegor Sak made COO, a free browser game in which you are a spy drone disguised as a pigeon over Toronto. Sak is also a co-founder and the CEO of the VPN company Windscribe.',
    games: [
      {
        slug: 'coo',
        notes: [
          'COO stands for Covert Ornithological Operations. It began as a flight simulator, because Sak is a pilot, and became a pigeon game thanks to the old conspiracy theory that all birds are government drones.',
          'The map covers about 630 square kilometres of Toronto, built from the city’s public data on buildings, roads and trees. Sak told NOW Toronto that AI wrote nearly all of it in about a month, with around 50 hours of Sak’s own time and more than 2,300 corrections.',
          'Hold Space to take off, steer with the mouse and dive with Shift. Your handler gives you missions and tells you about the neighbourhood you are in, or you can just fly around.',
          'You need a gaming computer or a strong laptop. When it launched as version 1.0 on November 30, 2026, it did not run on iPhones and iPads.',
        ],
      },
    ],
    sources: [
      {
        title: 'Interview, NOW Toronto',
        url: 'https://nowtoronto.com/news/toronto-video-game-government-spy-pigeon-coo-yegor-sak/',
      },
      {
        title: 'Interview, CTV News',
        url: 'https://www.ctvnews.ca/toronto/article/this-computer-game-was-inspired-by-grand-theft-auto-but-with-a-toronto-twist/',
      },
      { title: 'COO', url: 'https://coo.mx/' },
      { title: 'About Windscribe', url: 'https://windscribe.com/about' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'NetworkChuck',
    name: 'NetworkChuck',
    knownFor: 'Bethlehem',
    summary:
      'NetworkChuck makes YouTube videos and courses about IT, and made Bethlehem, a free game that tells the Christmas story through the eyes of a young shepherd.',
    site: 'https://networkchuck.com/',
    games: [
      {
        slug: 'bethlehem',
        notes: [
          'NetworkChuck posted Bethlehem on December 24, 2026, as something made for Christmas, and says it was all done with GPT-6.3 Astra.',
          'The story has sixteen short scenes and takes about 30 minutes. You count your grandfather’s thirty sheep, run errands in town, look for the one that strays, and follow the news to the manger. The Bible verses come from the Berean Standard Bible, and the hills around the village use real elevation data.',
          'Your place is saved at the start of every scene. C calls the flock and Q turns a stray back. It is made for a computer, not a phone.',
          'Free play on the title screen opens something quite different: The Great Wool War, a team fight with slingshots and balls of wool, for one player or two on a split screen.',
        ],
      },
    ],
    sources: [
      { title: 'Launch post, NetworkChuck on X', url: 'https://x.com/NetworkChuck/status/2136232865616515379' },
      { title: 'How Bethlehem was built, BrowserGaming', url: 'https://browsergaming.com/games/bethlehem/' },
      { title: 'Bethlehem, Neon Gamewall', url: 'https://neongamewall.com/game/bethlehem' },
      { title: 'networkchuck.com', url: 'https://networkchuck.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: '7thbeat',
    kind: 'studio',
    name: '7th Beat Games',
    knownFor: 'A Dance of Fire and Ice',
    summary:
      '7th Beat Games is the independent studio behind two one-button rhythm games, A Dance of Fire and Ice and Rhythm Doctor. Hafiz Azman, known as fizzd, co-leads it.',
    site: 'https://7thbe.at/',
    games: [
      {
        slug: 'a-dance-of-fire-and-ice',
        notes: [
          'Hafiz Azman made the first version in August 2014 for the Ludum Dare 30 game jam, whose theme was Connected Worlds. It placed sixth for audio. The full game came out on Steam in 2019.',
          'Two planets circle each other along a path, and you press any key each time one lands on the next tile. The path is the sheet music: a straight line is a steady beat, and every corner changes the rhythm.',
          'The version you play in the browser is the free demo. The paid game adds remastered art, more levels and a level editor. If your presses feel early or late, adjust the offset with the [ and ] keys.',
        ],
      },
    ],
    more: [
      { title: 'Rhythm Doctor', url: 'https://rhythmdr.com/', note: 'Heal patients by hitting the beat. It won the audio award at the 2024 Independent Games Festival.' },
      { title: 'fizzd’s blog', url: 'https://fizzd.me/', note: 'Hafiz Azman on making rhythm games.' },
    ],
    sources: [
      { title: 'fizzd.me, Hafiz Azman', url: 'https://fizzd.me/' },
      { title: 'The original jam entry, Ludum Dare', url: 'https://ludumdare.io/event/ld30/a-dance-of-fire-and-ice' },
      { title: '7 Years of ADOFAI, Discard Pile', url: 'https://discardpile.pika.page/posts/7-years-of-adofai' },
      { title: 'A Dance of Fire and Ice on itch.io', url: 'https://fizzd.itch.io/a-dance-of-fire-and-ice' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'thejaspel1',
    name: 'Jasper Cole',
    knownFor: 'Backpack Hero',
    summary: 'Jasper Cole, known as Jaspel, leads the small team behind Backpack Hero, a dungeon crawler where the way you pack your bag decides the fight.',
    site: 'https://thejaspel.itch.io/',
    games: [
      {
        slug: 'backpack-hero',
        notes: [
          'Cole began with card games in which the position of each card mattered. After many prototypes that turned into packing a bag, with the grid inventory of Deus Ex as a big inspiration.',
          'The demo went up on itch.io on January 31, 2022. A Kickstarter with a $20,000 goal raised more than $223,000, and Cole quit some other jobs to work on the game. It entered early access in August 2022, and the full version came out in November 2023.',
          'Everything you want to keep has to fit in the bag, where you put it matters in a fight, and what you leave behind is gone. Right-click or use the arrow keys to turn an item while you hold it.',
          'Cole did the design and programming. BinaryCounter wrote the music, GangsRobin drew the characters and NedoKotent the items.',
        ],
      },
    ],
    sources: [
      {
        title: 'Interview, The Escapist',
        url: 'https://www.escapistmagazine.com/backpack-hero-interview-jasper-cole-inventory-management-roguelike/',
      },
      {
        title: 'Interview, Shacknews',
        url: 'https://www.shacknews.com/article/132048/backpack-hero-lead-on-game-influences-challenges',
      },
      { title: 'Backpack Hero, Wikipedia', url: 'https://en.wikipedia.org/wiki/Backpack_Hero' },
      { title: 'Backpack Hero on itch.io', url: 'https://thejaspel.itch.io/backpack-hero' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'graebor',
    name: 'Graeme Borland',
    knownFor: 'Sort the Court!',
    summary: 'Graeme Borland made Sort the Court!, the game where you rule a kingdom with nothing but yes and no, together with Amy Gerardy and Bogdan Rybak.',
    site: 'https://www.graemeborland.com/',
    games: [
      {
        slug: 'sort-the-court',
        notes: [
          'It was made in 72 hours in December 2015 for Ludum Dare 34, which had two themes: growing, and two buttons. The team used both. Borland wrote the code and dialogue, Gerardy drew the art and Rybak composed the music.',
          'Subjects walk up to the throne one at a time and ask you something. Each yes or no has a consequence for the kingdom, and the town grows with your choices.',
          'Markiplier and Jacksepticeye both played it on YouTube, and Poki puts the total at more than 100 million views. In 2026 Borland rebuilt the game for Poki, and that is the version to play on a phone.',
        ],
      },
    ],
    more: [{ title: 'Shining Feeling', url: 'https://shiningfeeling.games/', note: 'Borland’s new studio. Its first games are not announced yet.' }],
    sources: [
      { title: 'Sort the Court!, Graeme Borland', url: 'https://www.graemeborland.com/games/sort-the-court/' },
      { title: 'Developer Spotlight, Poki', url: 'https://poki.com/blog/developer-spotlight-graeme-borland' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'maxbittker',
    name: 'Max Bittker',
    knownFor: 'Sandspiel',
    summary: 'Max Bittker made Sandspiel, a falling-sand game with a shared gallery, and builds other creative tools for the web, such as Orb.Farm and Broider.',
    site: 'https://maxbittker.com/',
    games: [
      {
        slug: 'sandspiel',
        notes: [
          'Bittker built Sandspiel in late 2018, as a tribute to earlier falling-sand games. The one Bittker loved most was Powder Game, where players uploaded what they made and voted on it.',
          'It was not the first try. There was a JavaScript version in 2015 and a Lua one in 2018. The final game runs its sand in Rust, and the wind is a fluid simulation adapted from the work of Pavel Dobryakov.',
          'There is no goal. Pick a material, paint with it and see what it does to the others: water, fire, plants, lava and more. When you like the result, you can upload it.',
        ],
      },
    ],
    more: [
      { title: 'Sandspiel Studio', url: 'https://studio.sandspiel.club/', note: 'Design your own Sandspiel elements with visual blocks.' },
      { title: 'Orb.Farm', url: 'https://orb.farm/', note: 'A small ecosystem in a glass orb.' },
      { title: 'Broider', url: 'https://maxbittker.github.io/broider/', note: 'Draw a pixel border and export it as CSS.' },
    ],
    sources: [
      { title: 'Making Sandspiel, Max Bittker', url: 'https://maxbittker.com/making-sandspiel/' },
      { title: 'Projects, Max Bittker', url: 'https://maxbittker.com/projects/' },
      { title: 'Sandspiel source code, GitHub', url: 'https://github.com/MaxBittker/sandspiel' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'marclou',
    name: 'Marc Lou',
    knownFor: 'Ants of Empire',
    summary:
      'Marc Lou builds small online products alone and lists more than 40 of them, including TrustMRR and DataFast. Ants of Empire is Lou’s strategy game about an ant colony.',
    site: 'https://marclou.com/',
    games: [
      {
        slug: 'ants-of-empire',
        notes: [
          'Lou posted Ants of Empire on December 23, 2026. The idea was Age of Empires with ants, and Lou says GPT-6.3 Astra took 31 minutes to build it.',
          'You gather food, raise soldiers and move your colony through the ages until it can destroy the red nest. There are three battlefields and four levels of difficulty.',
          'Choose New Skirmish to begin. Q builds a nursery, E a barracks, R a farm and T a tower. F selects your whole army, and A followed by a click on the minimap sends it to attack.',
        ],
      },
    ],
    more: [
      { title: 'TrustMRR', url: 'https://trustmrr.com/', note: 'A database of startup revenues that have been verified.' },
      { title: 'DataFast', url: 'https://datafa.st/', note: 'Website analytics for people running a startup.' },
    ],
    sources: [
      { title: 'Launch post, Marc Lou on X', url: 'https://x.com/marclou/status/2135749266563830231' },
      { title: 'How to play Ants of Empire, ThreeNative', url: 'https://threenative.com/games/ants-of-empire/' },
      { title: 'marclou.com', url: 'https://marclou.com/' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'danielben',
    name: 'Daniel Benmergui',
    knownFor: 'Dragonsweeper',
    summary: 'Daniel Benmergui is a game designer from Buenos Aires who made Dragonsweeper, Storyteller and I Wish I Were the Moon.',
    site: 'https://danielben.itch.io/',
    games: [
      {
        slug: 'dragonsweeper',
        notes: [
          'Dragonsweeper came out in January 2025. It looks like Minesweeper, but the squares hide monsters, and the aim is to grow strong enough to kill the dragon in the middle.',
          'A number is the combined power of the monsters around it. Killing a monster costs you as much health as its power, and gives you treasure to level up. So add up before you click.',
          'Read the Monsternomicon first. It is the game’s own guide, and Benmergui’s page for the game says to start there.',
        ],
      },
    ],
    more: [
      {
        title: 'Storyteller',
        url: 'https://annapurnainteractive.com/en/games/storyteller',
        note: 'Build stories from panels and characters. An early version won the Nuovo award at the 2012 Independent Games Festival, and the full game came out in 2023.',
      },
      { title: 'I Wish I Were the Moon', url: 'https://danielben.itch.io/i-wish-i-were-the-moon', note: 'A tiny game about a love triangle, inspired by Italo Calvino.' },
      { title: 'Fidel Dungeon Rescue', url: 'https://danielben.itch.io/fidel-dungeon-rescue', note: 'A dungeon puzzle where you are a dog and can rewind.' },
    ],
    sources: [
      { title: 'Dragonsweeper on itch.io', url: 'https://danielben.itch.io/dragonsweeper' },
      { title: 'Dragonsweeper, GameSpew', url: 'https://www.gamespew.com/2025/01/dragonsweeper-out-now/' },
      { title: 'Daniel Benmergui, Wikipedia', url: 'https://en.wikipedia.org/wiki/Daniel_Benmergui' },
      { title: 'Storyteller, Wikipedia', url: 'https://en.wikipedia.org/wiki/Storyteller_(video_game)' },
    ],
    checked: '2026-12-28',
  },
  {
    x: 'noelcody',
    name: 'Noel Cody',
    knownFor: 'Moss Moss',
    summary: 'Noel Cody makes small games that hide secrets, including the platformers Moss Moss and Prism Planet. Both are free and made with PICO-8.',
    site: 'https://noelcody.itch.io/',
    games: [
      {
        slug: 'moss-moss',
        notes: [
          'In Moss Moss you cover the world in moss and look for what is hidden in it. C jumps and X dashes. itch.io featured the game in 2026, and players rate it 4.9 out of 5.',
          'If you want to find everything, Cody has published a map and a guide to 100 percent on the game’s page. They contain spoilers. Players also race each other to finish it fastest.',
        ],
      },
      {
        slug: 'prism-planet',
        notes: [
          'Prism Planet came out at the start of December 2026, and Cody says it reached the top of the popular games on itch.io that same week.',
          'You bounce around a planet and work out its rules on your own, as in Moss Moss. It plays with a gamepad or with X, C and the arrow keys. If flashing bothers you, turn on Reduce flashing in the start menu.',
        ],
      },
    ],
    more: [{ title: 'Petal Quest', url: 'https://noelcody.itch.io/petal-quest', note: 'A game of discovery with light puzzles.' }],
    sources: [
      { title: 'Moss Moss on itch.io', url: 'https://noelcody.itch.io/moss-moss' },
      { title: 'Prism Planet on itch.io', url: 'https://noelcody.itch.io/prism-planet' },
      { title: 'Prism Planet announcement, Noel Cody', url: 'https://itch.io/t/7850377/prism-planet-pico-8' },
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

/** Every ranked creator has a page here, with or without a profile. */
export const creatorPath = (creator: Pick<Creator, 'x'>) => `/creators/${creator.x.toLowerCase()}`;

/** The real name when we have a source for it, otherwise the handle. */
export const creatorName = (creator: Pick<Creator, 'x'>) => findProfile(creator.x)?.name ?? `@${creator.x}`;

/** The schema.org type of a creator. */
export const profileType = (profile: CreatorProfile) => (profile.kind === 'studio' ? 'Organization' : 'Person');
