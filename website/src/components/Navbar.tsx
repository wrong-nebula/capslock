import { useEffect, useState } from 'react';
import { LockOpen, Menu, X } from 'lucide-react';
import type { EarlyAccessPass } from './EarlyAccessModal';

interface NavbarProps {
  onSelectMode: (id: 'play' | 'squad' | 'ship') => void;
  onOpenEarlyAccess: () => void;
  earlyAccessPass: EarlyAccessPass | null;
}

export function Navbar({ onSelectMode, onOpenEarlyAccess, earlyAccessPass }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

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
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const jumpMode = (id: 'play' | 'squad' | 'ship') => {
    onSelectMode(id);
    setDrawerOpen(false);
    const target = document.getElementById('modes');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
            <button type="button" className="btn-dark" onClick={onOpenEarlyAccess}>
              {earlyAccessPass ? (
                <>
                  <LockOpen size={14} />
                  <span>Unlocked {earlyAccessPass.passNumber}</span>
                </>
              ) : (
                'Get Early Access'
              )}
            </button>
            <button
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
        aria-hidden={!drawerOpen}
      >
        <div className="mobile-drawer-panel" role="dialog" aria-label="Navigation menu">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span className="nav-brand">
              <img src="/images/capslock-icon.webp" alt="" width={26} height={26} decoding="async" className="nav-brand-icon" />
              CAPSLOCK
            </span>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: 6 }}
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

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
          <button
            type="button"
            className="btn-dark"
            style={{ marginTop: 12, width: '100%' }}
            onClick={() => {
              setDrawerOpen(false);
              onOpenEarlyAccess();
            }}
          >
            {earlyAccessPass ? `Download (${earlyAccessPass.passNumber})` : 'Get Early Access'}
          </button>
        </div>
      </div>
    </>
  );
}
