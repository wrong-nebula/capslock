import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { DownloadButton } from './DownloadButton';

interface NavbarProps {
  onSelectMode: (id: 'play' | 'squad' | 'ship') => void;
  gamesCount: number;
  downloadLabel: string;
}

export function Navbar({ onSelectMode, gamesCount, downloadLabel }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const menuButton = menuButtonRef.current;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = previousOverflow;
      menuButton?.focus({ preventScroll: true });
    };
  }, [drawerOpen]);

  const jumpMode = (id: 'play' | 'squad' | 'ship') => {
    onSelectMode(id);
    setDrawerOpen(false);
    // Wait for the menu to close, since the page can't scroll while it is open.
    requestAnimationFrame(() => {
      document.getElementById('modes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <>
      <header className="nav-wrap" data-scrolled={scrolled}>
        <div className="container nav-inner">
          <a href="#top" className="nav-brand" aria-label="CAPSLOCK home">
            <img
              src="/images/capslock-icon.webp"
              alt=""
              width={30}
              height={30}
              decoding="async"
              className="nav-brand-icon"
            />
            <span>CAPSLOCK</span>
          </a>

          <nav className="nav-links" aria-label="Primary navigation">
            <a
              href="/games"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <span>Games</span>
              <span
                className="mono"
                style={{
                  fontSize: '0.68rem',
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'rgba(22, 163, 74, 0.14)',
                  color: '#15803d',
                  fontWeight: 700,
                }}
              >
                {gamesCount.toLocaleString('en-US')}
              </span>
            </a>
            <button
              type="button"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => jumpMode('play')}
            >
              Play
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => jumpMode('squad')}
            >
              Squad
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => jumpMode('ship')}
            >
              Ship
            </button>
            <a href="#engine" className="btn-ghost" style={{ height: 34, padding: '0 10px' }}>
              HUD
            </a>
            <a href="#protocol" className="btn-ghost" style={{ height: 34, padding: '0 10px' }}>
              Protocol
            </a>
          </nav>

          <div className="nav-actions">
            <DownloadButton label={downloadLabel} />
            <button
              ref={menuButtonRef}
              type="button"
              className="mobile-menu-btn"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} strokeWidth={2} />
            </button>
          </div>
        </div>
      </header>

      <div
        className="mobile-drawer"
        data-open={drawerOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDrawerOpen(false);
        }}
        inert={!drawerOpen}
      >
        <div className="mobile-drawer-panel" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span className="nav-brand">
              <img src="/images/capslock-icon.webp" alt="" width={26} height={26} decoding="async" className="nav-brand-icon" />
              CAPSLOCK
            </span>
            <button
              ref={closeButtonRef}
              type="button"
              className="btn-ghost"
              style={{ width: 44, padding: 0, marginRight: -10 }}
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          <a href="/games" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setDrawerOpen(false)}>
            Games Directory ({gamesCount.toLocaleString('en-US')})
          </a>
          <button type="button" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => jumpMode('play')}>
            Play
          </button>
          <button type="button" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => jumpMode('squad')}>
            Squad
          </button>
          <button type="button" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => jumpMode('ship')}>
            Ship &amp; Mod
          </button>
          <a href="#engine" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setDrawerOpen(false)}>
            HUD Studio
          </a>
          <a href="#protocol" className="btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setDrawerOpen(false)}>
            capslock/0.1 Protocol
          </a>
          <div style={{ marginTop: 12 }}>
            <DownloadButton label={downloadLabel} onClick={() => setDrawerOpen(false)} fullWidth />
          </div>
        </div>
      </div>
    </>
  );
}
