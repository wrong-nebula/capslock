import { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  AUDIENCE_LENSES,
  BUILDER_CAROUSEL,
  LOBBY_CAROUSEL,
} from './data/capslockData';
import { Navbar } from './components/Navbar';
import { HeroComposer } from './components/HeroComposer';
import { EcosystemStrip } from './components/EcosystemStrip';
import { GamesShowcaseBand } from './components/GamesShowcaseBand';
import { ScrollRevealManifesto, ScrollRevealQuote } from './components/ScrollRevealText';
import { RulerCarousel } from './components/RulerCarousel';
import { ThemeHUDConfigurator } from './components/ThemeHUDConfigurator';
import { TechnicalBento } from './components/TechnicalBento';
import { DownloadSection } from './components/DownloadSection';
import { EarlyAccessModal, type EarlyAccessPass } from './components/EarlyAccessModal';
import { DownloadButton } from './components/DownloadButton';
import { LAUNCH_LOCK, PASS_STORAGE_KEY } from './data/launch';
import type { ShowcaseGame } from './data/homeShowcase';

const FALLBACK_GAMES_COUNT = 209;

export interface AppProps {
  /** Live catalog size from the worker. Null when the page was served without it. */
  initialGamesCount: number | null;
  showcase: ShowcaseGame[];
}

function readStoredPass(): EarlyAccessPass | null {
  try {
    const raw = window.localStorage.getItem(PASS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EarlyAccessPass;
    if (parsed && typeof parsed.passNumber === 'string' && Array.isArray(parsed.invites)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/** The worker renders this too, so the first render must not read `window`, `navigator` or storage. */
export function App({ initialGamesCount, showcase }: AppProps) {
  const [modeId, setModeId] = useState<'play' | 'squad' | 'ship'>('play');
  const [toast, setToast] = useState<{ message: string; open: boolean }>({ message: '', open: false });
  const [earlyAccessOpen, setEarlyAccessOpen] = useState(false);
  const [earlyAccessMode, setEarlyAccessMode] = useState<'share' | 'invite'>('share');
  const [earlyAccessPass, setEarlyAccessPass] = useState<EarlyAccessPass | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<string | undefined>(undefined);
  const [gamesCount, setGamesCount] = useState<number>(initialGamesCount ?? FALLBACK_GAMES_COUNT);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const stored = readStoredPass();
    if (stored) setEarlyAccessPass(stored);
    // The play page drawer sends people here to unlock.
    else if (LAUNCH_LOCK && new URLSearchParams(window.location.search).has('unlock')) setEarlyAccessOpen(true);
  }, []);

  useEffect(() => {
    if (initialGamesCount !== null) return;
    fetch('/api/v1/games/count')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; count?: number } | null) => {
        if (data?.ok && typeof data.count === 'number' && data.count > 0) {
          setGamesCount(data.count);
        }
      })
      .catch(() => undefined);
  }, [initialGamesCount]);

  const notify = useCallback((message: string) => {
    setToast({ message, open: true });
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 2600);
  }, []);

  const handleUnlocked = useCallback((pass: EarlyAccessPass) => {
    setEarlyAccessPass(pass);
    try {
      window.localStorage.setItem(PASS_STORAGE_KEY, JSON.stringify(pass));
    } catch {
      // storage optional
    }
  }, []);

  // Automatically honor friend invite links (`https://capslock.run/i/<code>` -> `/?invite=<code>`)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('invite');
    if (!code) return;
    setIncomingInvite(code);
    setEarlyAccessOpen(true);

    fetch('/api/unlock/verify-invite', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    })
      .then((r) => r.json())
      .then((data: { ok?: boolean; handle?: string; passNumber?: string; invites?: string[] }) => {
        if (data.ok && data.passNumber) {
          const next: EarlyAccessPass = {
            method: 'invite',
            handle: data.handle ?? 'Squad Invite',
            passNumber: data.passNumber,
            invites: data.invites ?? [],
          };
          handleUnlocked(next);
          notify(`Squad invite verified · Pass ${next.passNumber} unlocked`);
        }
      })
      .catch(() => undefined);
  }, [handleUnlocked, notify]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const downloadLabel = LAUNCH_LOCK && !earlyAccessPass ? 'Get access' : 'Download';
  const activeMode = AUDIENCE_LENSES.find((a) => a.id === modeId) ?? AUDIENCE_LENSES[0];

  return (
    <>
      <Navbar
        onSelectMode={setModeId}
        gamesCount={gamesCount}
        downloadLabel={downloadLabel}
      />

      <main>
        {/* 1. Hero Prompt Composer + Physical Keycap / Real UI Stage */}
        <HeroComposer onNotify={notify} />

        {/* 2. Ecosystem Strip */}
        <EcosystemStrip />

        {/* 3. Scroll-Highlighted Editorial Manifesto */}
        <ScrollRevealManifesto />

        {/* 4. Wide Hardware Lineup Card */}
        <section className="lineup-section">
          <div className="container">
            <div className="lineup-card">
              <img
                src="/images/hardware-lineup.webp"
                alt="Studio overhead lineup of a compact mechanical keyboard with glowing green Caps Lock LED, wireless gamepad, anodized DAC dial, and laptop edge"
                width={1600}
                height={900}
                loading="lazy"
                decoding="async"
              />
            </div>
            <p className="stage-caption">
              Works with your keyboard, gamepad, and audio setup, right over fullscreen games.
            </p>
          </div>
        </section>

        {/* 5. Three Core Modes (Play · Squad · Ship) */}
        <section id="modes" className="audience-section">
          <div className="container">
            <div className="audience-card">
              <div className="audience-header">
                <h2 className="section-heading" style={{ fontSize: 'clamp(1.65rem, 3vw, 2.3rem)', maxWidth: '24ch' }}>
                  One overlay. Three core moves.
                </h2>

                <div className="audience-tabs" role="tablist" aria-label="Choose a CAPSLOCK mode">
                  {AUDIENCE_LENSES.map((lens) => (
                    <button
                      key={lens.id}
                      type="button"
                      role="tab"
                      aria-selected={lens.id === modeId}
                      className="audience-tab"
                      data-active={lens.id === modeId}
                      onClick={() => setModeId(lens.id)}
                    >
                      {lens.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="audience-grid">
                <div>
                  <div className="audience-media">
                    <img
                      src="/images/macos-desktop.webp"
                      alt=""
                      className="macos-desktop-bg"
                      width={1600}
                      height={900}
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="macos-window-shell audience-window-shell">
                      <img
                        src={activeMode.image}
                        alt={activeMode.imageAlt}
                        width={1600}
                        height={1018}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </div>
                  <p className="stage-caption" style={{ textAlign: 'left', marginTop: 10 }}>
                    {activeMode.caption}
                  </p>
                </div>

                <div className="audience-copy">
                  <h3>{activeMode.headline}</h3>
                  <p>{activeMode.description}</p>

                  <ul className="audience-points">
                    {activeMode.highlights.map((item) => (
                      <li key={item.label} className="audience-point">
                        <strong>{item.label}.</strong>
                        {item.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5b. Live Playable Games Directory Preview (links capslock.run <-> /games + category hubs) */}
        <GamesShowcaseBand gamesCount={gamesCount} games={showcase} />

        {/* 6. Carousel #1: Play & Squad */}
        <RulerCarousel
          id="lobby"
          heading="From browser tab to full-screen lobby."
          lead="Wrap web worlds in native app windows, hop into encrypted squad voice, and race verified ghosts without leaving your game."
          items={LOBBY_CAROUSEL}
        />

        {/* 7. Carousel #2: Optional Builder & Modding Tools */}
        <RulerCarousel
          id="builders"
          heading="Ship & mod games live with your squad."
          lead="Drop one script tag for live physics sliders, fast on-device voice, and gated AI helpers whenever you are building."
          ctaLabel="Read capslock/0.1"
          ctaHref="#protocol"
          items={BUILDER_CAROUSEL}
        />

        {/* 8. Interactive HUD Configurator + 2x2 Technical Bento */}
        <section id="engine" className="editorial-section">
          <div className="container">
            <div className="section-split-header">
              <h2 className="section-heading">Built for 120fps games.</h2>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
                <p className="section-lead">
                  0.16 ms p50 bitmask search, pre-mapped native Swift panel, six HUD themes, and 65% ghost opacity that stays out of your way.
                </p>
                <DownloadButton label={downloadLabel} />
              </div>
            </div>

            <ThemeHUDConfigurator />
            <TechnicalBento onNotify={notify} />
          </div>
        </section>

        {/* 9. Scroll-Highlighted Editorial Statement */}
        <ScrollRevealQuote
          text="Stop hunting for browser tabs, Discord servers, and game links. One tap on Caps Lock puts every web game, Steam title, and your squad in one place."
          attribution="CAPSLOCK · Native Swift & Rust · 0.16 ms p50 search."
        />

        {/* 10. Downloads (locked during launch), squad pass + Footer */}
        <DownloadSection
          onNotify={notify}
          earlyAccessPass={earlyAccessPass}
          gamesCount={gamesCount}
          onOpenEarlyAccess={(mode = 'share') => {
            setEarlyAccessMode(mode);
            setEarlyAccessOpen(true);
          }}
        />
      </main>

      <EarlyAccessModal
        open={earlyAccessOpen}
        pass={earlyAccessPass}
        initialMode={earlyAccessMode}
        initialInviteCode={incomingInvite}
        onClose={() => setEarlyAccessOpen(false)}
        onUnlocked={handleUnlocked}
        onNotify={notify}
      />

      {/* Sonner-inspired status toast */}
      <div className="toast-container" aria-live="polite" aria-atomic="true">
        <div className="toast-pill" data-open={toast.open}>
          <Check size={15} color="#4ade80" strokeWidth={2.5} />
          <span>{toast.message}</span>
        </div>
      </div>
    </>
  );
}
