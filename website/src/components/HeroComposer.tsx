import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { STARTER_COMMANDS, type StarterCommand } from '../data/capslockData';

interface HeroComposerProps {
  onNotify: (message: string) => void;
}

function resolveFreeformCommand(raw: string): StarterCommand {
  const q = raw.trim();
  const lower = q.toLowerCase();

  const exact = STARTER_COMMANDS.find((c) => c.label.toLowerCase() === lower);
  if (exact) return exact;

  if (lower.includes('gravity') || lower.includes('speed') || lower.includes('slider') || lower.includes('set ')) {
    return {
      id: 'custom-slider',
      label: q,
      mode: 'Ship',
      tier: 'T2 LIVE SDK',
      latency: '4.6 ms',
      tokens: '0 tok',
      target: 'capslock-live.js · :1337',
      outcome: `Hot-patched "${q}" directly into the live canvas without reloading.`,
    };
  }
  if (lower.includes('@') || lower.includes('claude') || lower.includes('gemini') || lower.includes('gpt') || lower.includes('ask ')) {
    return {
      id: 'custom-mesh',
      label: q,
      mode: 'Ship',
      tier: 'T4 MESH [!]',
      latency: '135 ms',
      tokens: '~190 tok',
      target: 'Menubar [!] Approval Gate',
      outcome: `Staged "${q}" behind a 1-tap [!] approval gate.`,
    };
  }
  if (lower.includes('voice') || lower.includes('squad') || lower.includes('maya') || lower.includes('kai')) {
    return {
      id: 'custom-squad',
      label: q,
      mode: 'Squad',
      tier: 'T0 GRAMMAR',
      latency: '11 ms',
      tokens: '0 tok',
      target: 'E2EE Squad Room',
      outcome: `Executed "${q}" over AES-256-GCM Squad Voice with Neural Echo Cancellation.`,
    };
  }

  return {
    id: 'custom-run',
    label: q,
    mode: 'Play',
    tier: 'T0 BITMASK',
    latency: '0.16 ms',
    tokens: '0 tok',
    target: 'CommandSearchCoordinator · Local',
    outcome: `Matched "${q}" locally in 0.16 ms via 64-bit bitmask search (0 tokens).`,
  };
}

const OVERLAY_SPACES = [
  {
    id: 'play',
    key: '⌘1',
    label: 'Play',
    src: '/images/ui-play.webp?v=20e20ce',
    alt: 'CAPSLOCK Play space showing Swingverse hero banner and Steam, Unreal Engine 5, and browser game tiles',
  },
  {
    id: 'squad',
    key: '⌘2',
    label: 'Squad',
    src: '/images/ui-squad.webp?v=20e20ce',
    alt: 'CAPSLOCK Squad space showing friends, nested AI agents, ghost challenge banner, and encrypted squad chat',
  },
  {
    id: 'command',
    key: '⌘3',
    label: 'Command',
    src: '/images/ui-command.webp?v=20e20ce',
    alt: 'CAPSLOCK Command space showing priority commands and searchable Cmd+K action panel',
  },
  {
    id: 'studio',
    key: '⌘4',
    label: 'Studio',
    src: '/images/ui-studio.webp?v=20e20ce',
    alt: 'CAPSLOCK Studio space showing on-device voice, active free screen watcher, and 6-tier local ladder',
  },
] as const;

export function HeroComposer({ onNotify }: HeroComposerProps) {
  const [query, setQuery] = useState(STARTER_COMMANDS[0].label);
  const [activeCommand, setActiveCommand] = useState<StarterCommand>(STARTER_COMMANDS[0]);
  const [stageMode, setStageMode] = useState<'hardware' | 'ui'>('hardware');
  const [spaceIdx, setSpaceIdx] = useState(0);
  const [cycleReady, setCycleReady] = useState(false);
  const [stageInView, setStageInView] = useState(true);
  const [stageHovered, setStageHovered] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastZone = useRef<'top' | 'scrolled'>('top');
  const preloadedSpaces = useRef(false);

  // Track hero stage visibility & tab visibility so cycling uses 0 CPU off-screen
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        setStageInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Load static ui-play.webp FIRST; lazily preload & decode Spaces 2-4 only after Overlay becomes active
  useEffect(() => {
    if (stageMode !== 'ui' || preloadedSpaces.current) return;
    preloadedSpaces.current = true;
    let cancelled = false;

    const rest = OVERLAY_SPACES.slice(1);
    Promise.all(
      rest.map(
        (space) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.src = space.src;
            if (typeof img.decode === 'function') {
              img.decode().then(() => resolve()).catch(() => resolve());
            } else {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }
          })
      )
    ).then(() => {
      if (!cancelled) setCycleReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [stageMode]);

  // Smoothly cycle 1 -> 2 -> 3 -> 4 when Overlay is visible, decoded, not hovered, and motion allowed
  useEffect(() => {
    if (stageMode !== 'ui' || !cycleReady || !stageInView || stageHovered || !tabVisible) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const id = window.setInterval(() => {
      setSpaceIdx((prev) => (prev + 1) % OVERLAY_SPACES.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [stageMode, cycleReady, stageInView, stageHovered, tabVisible]);

  // Auto-switch from Physical Key to full Real macOS UI as the user scrolls down,
  // and back to Physical Key when scrolling back to the top.
  useEffect(() => {
    let rafId = 0;

    const evaluate = () => {
      rafId = 0;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const enterUIThreshold = vh * 0.34;
      const returnKeyThreshold = vh * 0.48;

      let nextZone = lastZone.current;
      if (rect.top <= enterUIThreshold) {
        nextZone = 'scrolled';
      } else if (rect.top >= returnKeyThreshold) {
        nextZone = 'top';
      }

      if (nextZone !== lastZone.current) {
        lastZone.current = nextZone;
        setStageMode(nextZone === 'scrolled' ? 'ui' : 'hardware');
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(evaluate);
    };

    evaluate();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      onNotify('Type a command or tap any starter chip below.');
      return;
    }
    const resolved = resolveFreeformCommand(cleaned);
    setActiveCommand(resolved);
    onNotify(`${resolved.tier} · ${resolved.latency} (${resolved.tokens})`);
  };

  const handleChipClick = (cmd: StarterCommand) => {
    setQuery(cmd.label);
    setActiveCommand(cmd);
  };

  return (
    <section id="top" className="hero">
      <div className="container">
        <h1 className="hero-title">One key for web games, desktop games, and your squad.</h1>
        <p className="hero-subtitle">
          Browser and AI-built games have no launcher, no voice party, no ghost races, and no HUD. Press Caps Lock to wrap Swingverse, Spawn, Clay, itch.io, and your Steam library in one ultra-light native overlay.
        </p>

        <form className="composer-shell" onSubmit={handleSubmit} role="search" aria-label="Try a CAPSLOCK command">
          <button
            type="button"
            className="composer-keycap-btn"
            aria-label="Simulate Caps Lock key press"
            title="Press Caps Lock"
            onClick={() => {
              const nextIdx = (STARTER_COMMANDS.findIndex((c) => c.id === activeCommand.id) + 1) % STARTER_COMMANDS.length;
              handleChipClick(STARTER_COMMANDS[nextIdx]);
            }}
          >
            <span className="composer-keycap-dot" aria-hidden="true" />
            <ArrowUp size={16} strokeWidth={2.4} />
          </button>

          <input
            type="text"
            className="composer-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Try "Play Swingverse", "Join Squad voice", or "Set gravity to 0.72g"...'
            aria-label="CAPSLOCK command input"
            maxLength={140}
          />

          <button type="submit" className="composer-run-btn">
            Run
          </button>
        </form>

        <div className="chip-cloud" role="group" aria-label="Example CAPSLOCK commands">
          {STARTER_COMMANDS.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              className="starter-chip"
              data-active={activeCommand.id === cmd.id}
              onClick={() => handleChipClick(cmd)}
            >
              {cmd.label}
            </button>
          ))}
        </div>

        <div className="command-trace-slot" aria-live="polite">
          <div className="command-trace-pill">
            <div className="command-trace-left">
              <span className="tier-badge">{activeCommand.tier}</span>
              <span className="command-trace-outcome">{activeCommand.outcome}</span>
            </div>
            <span className="command-trace-meta tabular">
              {activeCommand.latency} · {activeCommand.tokens}
            </span>
          </div>
        </div>

        <div className="hero-stage-wrap">
          <div ref={stageRef} className="hero-stage-card">
            <div className="hero-stage-media" data-visible={stageMode === 'hardware'}>
              <img
                src="/images/hero-keycap.webp"
                alt="Studio macro photograph of a fingertip poised above a matte-anthracite machined aluminum Caps Lock keycap with a glowing phosphor-green LED"
                width={1600}
                height={900}
                fetchPriority="high"
                decoding="sync"
              />
            </div>

            <div
              className="hero-stage-media"
              data-visible={stageMode === 'ui'}
              onMouseEnter={() => setStageHovered(true)}
              onMouseLeave={() => setStageHovered(false)}
            >
              <div className="hero-stage-ui-frame">
                <img
                  src="/images/macos-desktop.webp"
                  alt=""
                  className="macos-desktop-bg"
                  width={1600}
                  height={900}
                  decoding="async"
                />
                <div className="macos-window-stage">
                  <div className="macos-window-shell hero-window-shell">
                    {/* Static Space 1 (Play) renders immediately; Spaces 2-4 mount only after lazy decode */}
                    <img
                      src={OVERLAY_SPACES[0].src}
                      alt={OVERLAY_SPACES[0].alt}
                      width={1600}
                      height={1018}
                      decoding="async"
                      className="hero-space-frame"
                      data-active={spaceIdx === 0}
                    />
                    {cycleReady &&
                      OVERLAY_SPACES.slice(1).map((space, offset) => {
                        const idx = offset + 1;
                        return (
                          <img
                            key={space.id}
                            src={space.src}
                            alt={space.alt}
                            width={1600}
                            height={1018}
                            decoding="async"
                            className="hero-space-frame"
                            data-active={spaceIdx === idx}
                          />
                        );
                      })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="stage-caption">
            Native on macOS, Windows, and Linux. Runs locally on <span className="mono">127.0.0.1:1337</span>.
          </p>
        </div>
      </div>
    </section>
  );
}
