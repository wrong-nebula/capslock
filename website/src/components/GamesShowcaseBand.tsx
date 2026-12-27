import { ArrowUpRight } from 'lucide-react';

interface FeaturedGamePreview {
  slug: string;
  title: string;
  tagline: string;
  author: string;
  image?: string;
  accent: string;
}

const FEATURED_GAMES: FeaturedGamePreview[] = [
  {
    slug: 'low-sun',
    title: 'Low Sun',
    tagline: '3D WebGPU downhill longboarding toward the sea at sunset, racing rival ghost Nico.',
    author: '@brandongalang',
    image: '/images/game-low-sun.webp',
    accent: '#c2410c',
  },
  {
    slug: 'swingverse',
    title: 'Swingverse',
    tagline: '3D physics grapple swinging over city skylines with daily seeds and ghost splits.',
    author: '@swingverse',
    image: '/images/game-swingverse.webp',
    accent: '#15803d',
  },
  {
    slug: 'earth-modded',
    title: 'earth (modded)',
    tagline: 'Wander the real planet street by street, race Earth GT circuits, or surf breaks on Spawn.',
    author: '@spawn',
    image: 'https://www.spawn.co/api/og/box?owner=spawn&game=earth-modded&pic=face&k=jm5xbu',
    accent: '#0369a1',
  },
  {
    slug: 'polytrack',
    title: 'PolyTrack',
    tagline: 'High-speed Trackmania-style time-trial racer with ghost replays and custom tracks.',
    author: '@kodub',
    image: 'https://www.kodub.com/apps/polytrack/images/social.png',
    accent: '#b45309',
  },
  {
    slug: 'slow-roads',
    title: 'Slow Roads',
    tagline: 'Endless scenic procedural driving with weather, day/night cycles, and live sliders.',
    author: '@anslo',
    image: 'https://slowroads.io/images/og.jpg',
    accent: '#0284c7',
  },
  {
    slug: 'pocket-isles',
    title: 'Pocket Isles',
    tagline: 'Miniature 3D island diorama builder on Clay with tactile physics and instant remixing.',
    author: '@clay',
    image: 'https://clay.now/isles/preview.webp',
    accent: '#0f766e',
  },
];

export function GamesShowcaseBand({ gamesCount }: { gamesCount: number }) {
  return (
    <section id="games-preview" className="games-band-section" aria-labelledby="games-band-heading">
      <div className="container">
        <div className="games-band-card">
          <div className="games-band-header">
            <h2
              id="games-band-heading"
              className="section-heading"
              style={{ fontSize: 'clamp(1.65rem, 3vw, 2.3rem)', maxWidth: '24ch' }}
            >
              Play {gamesCount.toLocaleString()} browser games right now.
            </h2>

            <a href="/games" className="btn-primary games-band-cta">
              <span>Browse all games</span>
              <ArrowUpRight size={16} strokeWidth={2.2} />
            </a>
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
        </div>
      </div>
    </section>
  );
}
