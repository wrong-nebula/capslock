import { useEffect, useRef, useState } from 'react';

interface ScrollRevealQuoteProps {
  text: string;
  attribution: string;
}

export function ScrollRevealQuote({ text, attribution }: ScrollRevealQuoteProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const words = text.split(' ');

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setProgress(1);
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.26;
      const raw = (start - rect.top) / Math.max(1, start - end);
      setProgress(Math.min(1, Math.max(0, raw)));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const litCount = Math.round(progress * words.length);

  return (
    <section className="quote-section">
      <div className="container">
        <div className="quote-block" ref={containerRef}>
          <blockquote className="quote-text">
            {words.map((word, idx) => (
              <span key={`${word}-${idx}`} className="reveal-word" data-lit={idx < litCount}>
                {word}
              </span>
            ))}
          </blockquote>
          <p className="quote-attribution">{attribution}</p>
        </div>
      </div>
    </section>
  );
}

export function ScrollRevealManifesto() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setProgress(1);
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.88;
      const end = vh * 0.30;
      const raw = (start - rect.top) / Math.max(1, start - end);
      setProgress(Math.min(1, Math.max(0, raw)));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const tokens: ({ type: 'word'; value: string } | { type: 'pill'; value: string })[] = [
    { type: 'word', value: 'Web' },
    { type: 'word', value: 'and' },
    { type: 'word', value: 'AI-built' },
    { type: 'word', value: 'games' },
    { type: 'word', value: 'deserve' },
    { type: 'word', value: 'a' },
    { type: 'word', value: 'real' },
    { type: 'word', value: 'launcher.' },
    { type: 'word', value: 'Press' },
    { type: 'pill', value: '⇪ Caps' },
    { type: 'word', value: 'to' },
    { type: 'pill', value: 'Play' },
    { type: 'word', value: 'any' },
    { type: 'word', value: 'browser' },
    { type: 'word', value: 'or' },
    { type: 'word', value: 'Steam' },
    { type: 'word', value: 'game,' },
    { type: 'word', value: 'join' },
    { type: 'pill', value: 'Squad' },
    { type: 'word', value: 'voice,' },
    { type: 'word', value: 'and' },
    { type: 'pill', value: 'Ship' },
    { type: 'word', value: 'your' },
    { type: 'word', value: 'own' },
    { type: 'word', value: 'builds' },
    { type: 'word', value: 'live.' },
  ];

  const litCount = Math.round(progress * tokens.length);

  return (
    <section className="manifesto-section">
      <div className="container" ref={containerRef}>
        <p className="manifesto-text">
          {tokens.map((tok, i) =>
            tok.type === 'pill' ? (
              <span key={i} className="inline-badge-pill">
                <span className="inline-badge-dot" aria-hidden="true" />
                {tok.value}
              </span>
            ) : (
              <span key={i} className="reveal-word" data-lit={i < litCount}>
                {tok.value}
              </span>
            )
          )}
        </p>
      </div>
    </section>
  );
}
