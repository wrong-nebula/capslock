import { ArrowUpRight, Search, Sparkles } from 'lucide-react';

interface FeaturedGamePreview {
  slug: string;
  title: string;
  tagline: string;
  badge: string;
  author: string;
  image?: string;
  accent: string;
}

const FEATURED_GAMES: FeaturedGamePreview[] = [
  {
    slug: 'swingverse',
    title: 'Swingverse',
    tagline: '3D physics grapple swinging over city skylines with daily seeds and ghost splits.',
    badge: '3D · Daily Seed',
    author: '@swingverse',
    image: '/images/game-swingverse.webp',
    accent: '#15803d',
  },
  {
    slug: 'slow-roads',
    title: 'Slow Roads',
    tagline: 'Endless scenic procedural driving with weather, day/night cycles, and live sliders.',
    badge: '3D · Live sliders',
    author: '@anslo',
    image: 'https://slowroads.io/images/og.jpg',
    accent: '#0369a1',
  },
  {
    slug: 'polytrack',
    title: 'PolyTrack',
    tagline: 'High-speed Trackmania-style time-trial racer with ghost replays and custom tracks.',
    badge: 'Racing · Ghosts',
    author: '@kodub',
    image: 'https://www.kodub.com/apps/polytrack/images/social.png',
    accent: '#b45309',
  },
  {
    slug: 'tetr-io',
    title: 'TETR.IO',
    tagline: 'Competitive browser stacker with instant matchmaking, sprint ghosts, and custom rooms.',
    badge: 'Multiplayer',
    author: '@osk',
    image: 'https://tetr.io/res/banner.png',
    accent: '#6d28d9',
  },
  {
    slug: 'pocket-isles',
    title: 'Pocket Isles',
    tagline: 'Miniature 3D island diorama builder on Clay with tactile physics and instant remixing.',
    badge: 'Clay · WebGPU',
    author: '@clay',
    image: 'https://clay.now/isles/preview.webp',
    accent: '#0f766e',
  },
  {
    slug: 'sandspiel',
    title: 'Sandspiel',
    tagline: 'Classic falling-sand cellular automata physics sandbox with water, fire, plants, and acid.',
    badge: 'Sandbox · Sliders',
    author: '@maxbittker',
    accent: '#4338ca',
  },
];

const HUB_LINKS = [
  { slug: 'multiplayer', label: 'Multiplayer' },
  { slug: '3d', label: '3D & WebGPU' },
  { slug: 'racing', label: 'Racing' },
  { slug: 'puzzle', label: 'Puzzle' },
  { slug: 'party', label: 'Party' },
  { slug: 'arcade', label: 'Arcade' },
  { slug: 'clay', label: 'Clay Live Sliders' },
  { slug: 'indie', label: 'Indie & itch.io' },
];

export function GamesShowcaseBand() {
  return (
    <section id="games-preview" className="games-band-section" aria-labelledby="games-band-heading">
      <div className="container">
        <div className="games-band-card">
          <div className="games-band-header">
            <div>
              <span className="games-band-eyebrow mono">
                <Sparkles size={13} strokeWidth={2.2} />
                <span>Playable right now · No download · Clay taste picks</span>
              </span>
              <h2 id="games-band-heading" className="section-heading" style={{ fontSize: 'clamp(1.65rem, 3vw, 2.3rem)', maxWidth: '24ch' }}>
                Play 118+ browser &amp; Clay games in one click.
              </h2>
            </div>

            <a href="/games" className="btn-primary games-band-cta">
              <span>Browse all 118 games</span>
              <ArrowUpRight size={16} strokeWidth={2.2} />
            </a>
          </div>

          <div className="games-band-controls">
            <form action="/games" method="get" className="games-band-search" role="search">
              <Search size={15} className="games-band-search-icon" aria-hidden="true" />
              <input
                type="search"
                name="q"
                className="games-band-search-input"
                placeholder='Search semantically: "relaxing driving", "draw with friends", "falling sand"...'
                aria-label="Search 118+ free browser games"
              />
              <button type="submit" className="games-band-search-btn">
                Search
              </button>
            </form>

            <nav className="games-band-hubs" aria-label="Browse games by category">
              {HUB_LINKS.map((hub) => (
                <a key={hub.slug} href={`/games/${hub.slug}`} className="games-band-hub-pill">
                  {hub.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="games-band-grid">
            {FEATURED_GAMES.map((game) => (
              <a key={game.slug} href={`/play/${game.slug}`} className="games-band-tile">
                <div
                  className="games-band-thumb"
                  style={{
                    background: `radial-gradient(circle at 28% 24%, ${game.accent}44, #0f1318 76%)`,
                  }}
                >
                  {game.image ? (
                    <img
                      src={game.image}
                      alt={game.title}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                  <span className="games-band-badge mono">{game.badge}</span>
                </div>
                <div className="games-band-tile-body">
                  <div className="games-band-tile-top">
                    <h3>{game.title}</h3>
                    <span className="mono">{game.author}</span>
                  </div>
                  <p>{game.tagline}</p>
                </div>
              </a>
            ))}
          </div>

          <div className="games-band-foot">
            <span>Sign in with your Clay.now account on /games to rank next-game picks from your Clay taste profile.</span>
            <a href="/games">Open semantic directory &amp; Clay taste picks →</a>
          </div>
        </div>
      </div>
    </section>
  );
}
