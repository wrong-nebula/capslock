import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { CarouselCardItem } from '../data/capslockData';

interface RulerCarouselProps {
  id?: string;
  heading: string;
  lead: string;
  ctaLabel?: string;
  ctaHref?: string;
  items: CarouselCardItem[];
}

export function RulerCarousel({ id, heading, lead, ctaLabel, ctaHref, items }: RulerCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const updateScrollButtons = () => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons, { passive: true });
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, []);

  const scrollByCard = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.min(460, el.clientWidth * 0.85);
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <section id={id} className="editorial-section">
      <div className="container">
        <div className="section-split-header">
          <h2 className="section-heading">{heading}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
            <p className="section-lead">{lead}</p>
            {ctaLabel && ctaHref && (
              <a href={ctaHref} className="btn-dark">
                {ctaLabel}
              </a>
            )}
          </div>
        </div>

        {/* Womp-style millimeter / frame tick ruler */}
        <div className="tick-ruler" aria-hidden="true">
          {Array.from({ length: 73 }).map((_, idx) => (
            <span key={idx} className="tick-mark" data-major={idx % 6 === 0} />
          ))}
        </div>
      </div>

      <div
        ref={trackRef}
        className="carousel-track"
        onScroll={updateScrollButtons}
        role="region"
        aria-label={heading}
      >
        {items.map((item) => (
          <article key={item.id} className="carousel-card">
            <div className="carousel-visual" data-dark={Boolean(item.codeBlock || item.metricsVisual)}>
              {item.image && (
                <div
                  className="macos-window-shell carousel-window-shell"
                  data-portrait={item.id === 'menubar-gate'}
                >
                  <img
                    src={item.image}
                    alt={item.imageAlt ?? item.lead}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              )}

              {item.codeBlock && (
                <div className="code-card-inner">
                  <div className="code-card-top">
                    <span>{item.codeBlock.filename}</span>
                    <span>{item.codeBlock.lang}</span>
                  </div>
                  <pre className="code-card-pre">
                    <code>{item.codeBlock.lines.join('\n')}</code>
                  </pre>
                  <div className="code-card-foot">{item.codeBlock.footerNote}</div>
                </div>
              )}

              {item.metricsVisual && (
                <div className="code-card-inner">
                  <div className="code-card-top">
                    <span>{item.metricsVisual.title}</span>
                    <span style={{ color: '#4ade80' }}>LIVE</span>
                  </div>
                  <div className="metrics-list">
                    {item.metricsVisual.rows.map((row) => (
                      <div key={row.key} className="metrics-row">
                        <span className="metrics-row-key">{row.key}</span>
                        <span className="metrics-row-val" data-accent={Boolean(row.accent)}>
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <p className="carousel-caption">
              <strong>{item.lead}</strong> {item.body}
            </p>
          </article>
        ))}
      </div>

      <div className="container">
        <div className="carousel-controls">
          <button
            type="button"
            className="round-nav-btn"
            aria-label={`Previous ${heading} slide`}
            disabled={!canPrev}
            onClick={() => scrollByCard(-1)}
          >
            <ArrowLeft size={17} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="round-nav-btn"
            aria-label={`Next ${heading} slide`}
            disabled={!canNext}
            onClick={() => scrollByCard(1)}
          >
            <ArrowRight size={17} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </section>
  );
}
