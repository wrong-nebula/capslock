import { ArrowUpRight } from 'lucide-react';
import { showcaseCoverPath, type ShowcaseGame } from '../data/homeShowcase';

export function GamesShowcaseBand({ gamesCount, games }: { gamesCount: number; games: ShowcaseGame[] }) {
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
              Play {gamesCount.toLocaleString('en-US')} browser games right now.
            </h2>

            <a href="/games" className="btn-surface games-band-cta">
              <span>Browse all games</span>
              <ArrowUpRight size={16} strokeWidth={2.2} />
            </a>
          </div>

          <div className="games-band-grid">
            {games.map((game) => (
              <a key={game.slug} href={`/play/${game.slug}`} className="games-band-tile">
                <div
                  className="games-band-thumb"
                  style={{
                    background: `radial-gradient(circle at 28% 24%, ${game.accent}44, #0f1318 76%)`,
                  }}
                >
                  <img
                    src={showcaseCoverPath(game.slug)}
                    alt={game.title}
                    width={800}
                    height={500}
                    loading="lazy"
                    decoding="async"
                  />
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
