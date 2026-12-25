import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onSelectAudience: (id: 'gamers' | 'vibecoders' | 'gamedevs') => void;
}

export function Navbar({ onSelectAudience }: NavbarProps) {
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

  const jumpAudience = (id: 'gamers' | 'vibecoders' | 'gamedevs') => {
    onSelectAudience(id);
    setDrawerOpen(false);
    const target = document.getElementById('audiences');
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
              onClick={() => jumpAudience('gamers')}
            >
              Gamers
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => jumpAudience('vibecoders')}
            >
              Vibecoders
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => jumpAudience('gamedevs')}
            >
              Game Devs
            </button>
            <a
              href="#protocol"
              className="btn-ghost"
              style={{ height: 34, padding: '0 10px' }}
            >
              Protocol
            </a>
          </nav>

          <div className="nav-actions">
            <a href="#engine" className="btn-ghost">
              HUD Studio
            </a>
            <a href="#download" className="btn-dark">
              Download CAPSLOCK
            </a>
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
              className="mobile-menu-btn"
              style={{ display: 'inline-flex' }}
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>

          <button type="button" className="btn-surface" style={{ justifyContent: 'flex-start' }} onClick={() => jumpAudience('gamers')}>
            For Gamers
          </button>
          <button type="button" className="btn-surface" style={{ justifyContent: 'flex-start' }} onClick={() => jumpAudience('vibecoders')}>
            For Vibecoders
          </button>
          <button type="button" className="btn-surface" style={{ justifyContent: 'flex-start' }} onClick={() => jumpAudience('gamedevs')}>
            For Game Devs
          </button>
          <a href="#engine" className="btn-surface" style={{ justifyContent: 'flex-start' }} onClick={() => setDrawerOpen(false)}>
            Interactive HUD Studio
          </a>
          <a href="#protocol" className="btn-surface" style={{ justifyContent: 'flex-start' }} onClick={() => setDrawerOpen(false)}>
            capslock/0.1 Protocol
          </a>
          <a href="#download" className="btn-dark" style={{ marginTop: 'auto', height: 44 }} onClick={() => setDrawerOpen(false)}>
            Download CAPSLOCK
          </a>
        </div>
      </div>
    </>
  );
}
