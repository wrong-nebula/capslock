import { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  AUDIENCE_LENSES,
  BUILDER_CAROUSEL,
  ECOSYSTEM_PARTNERS,
  LOBBY_CAROUSEL,
} from './data/capslockData';
import { Navbar } from './components/Navbar';
import { HeroComposer } from './components/HeroComposer';
import { ScrollRevealManifesto, ScrollRevealQuote } from './components/ScrollRevealText';
import { RulerCarousel } from './components/RulerCarousel';
import { ThemeHUDConfigurator } from './components/ThemeHUDConfigurator';
import { TechnicalBento } from './components/TechnicalBento';
import { DownloadSection } from './components/DownloadSection';

export function App() {
  const [audienceId, setAudienceId] = useState<'gamers' | 'vibecoders' | 'gamedevs'>('gamers');
  const [toast, setToast] = useState<{ message: string; open: boolean }>({ message: '', open: false });
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast({ message, open: true });
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const activeAudience = AUDIENCE_LENSES.find((a) => a.id === audienceId) ?? AUDIENCE_LENSES[0];

  return (
    <>
      <Navbar onSelectAudience={setAudienceId} />

      <main>
        {/* 1. Hero Prompt Composer + Physical Keycap / Real UI Stage */}
        <HeroComposer onNotify={notify} />

        {/* 2. Ecosystem Strip */}
        <section className="ecosystem-strip" aria-label="Works alongside your games, engines, and AI agents">
          <div className="container">
            <div className="ecosystem-row">
              {ECOSYSTEM_PARTNERS.map((name) => (
                <span key={name} className="ecosystem-word">
                  {name}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Scroll-Highlighted Editorial Manifesto */}
        <ScrollRevealManifesto />

        {/* 4. Wide Hardware Lineup Card (Womp physical desk lineup) */}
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
              Keyboard, gamepad, studio DAC, and fullscreen viewport. One consistent command surface across all of them.
            </p>
          </div>
        </section>

        {/* 5. Interactive 3-Audience Lens (Gamers · Vibecoders · Game Devs) */}
        <section id="audiences" className="audience-section">
          <div className="container">
            <div className="audience-card">
              <div className="audience-header">
                <h2 className="section-heading" style={{ fontSize: 'clamp(1.65rem, 3vw, 2.3rem)', maxWidth: '22ch' }}>
                  Built for how you play and ship.
                </h2>

                <div className="audience-tabs" role="tablist" aria-label="Choose your workflow">
                  {AUDIENCE_LENSES.map((lens) => (
                    <button
                      key={lens.id}
                      type="button"
                      role="tab"
                      aria-selected={lens.id === audienceId}
                      className="audience-tab"
                      data-active={lens.id === audienceId}
                      onClick={() => setAudienceId(lens.id)}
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
                        src={activeAudience.image}
                        alt={activeAudience.imageAlt}
                        width={1600}
                        height={1018}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </div>
                  <p className="stage-caption" style={{ textAlign: 'left', marginTop: 10 }}>
                    {activeAudience.caption}
                  </p>
                </div>

                <div className="audience-copy">
                  <h3>{activeAudience.headline}</h3>
                  <p>{activeAudience.description}</p>

                  <ul className="audience-points">
                    {activeAudience.highlights.map((item) => (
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

        {/* 6. Carousel #1: From lobby to live build. */}
        <RulerCarousel
          id="lobby"
          heading="From lobby to live build."
          lead="Real native screens. Launch games, talk in encrypted squad rooms, and approve AI proposals without breaking flow."
          items={LOBBY_CAROUSEL}
        />

        {/* 7. Carousel #2: Built for vibecoders & game devs. */}
        <RulerCarousel
          id="builders"
          heading="Built for vibecoders & game devs."
          lead="Live physics sliders, federated multi-vendor agents, 120ms local Neural Engine voice, and multi-step undo."
          ctaLabel="Read capslock/0.1"
          ctaHref="#protocol"
          items={BUILDER_CAROUSEL}
        />

        {/* 8. Interactive HUD Configurator + 2x2 Technical Bento */}
        <section id="engine" className="editorial-section">
          <div className="container">
            <div className="section-split-header">
              <h2 className="section-heading">Engineered for 120fps viewports.</h2>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
                <p className="section-lead">
                  Try all six CAPSLOCK themes, test Apple-style 65% ghost vibrancy over Unreal Engine 5, and inspect the 6-tier local execution ladder.
                </p>
                <a href="#download" className="btn-dark">
                  Install local daemon
                </a>
              </div>
            </div>

            <ThemeHUDConfigurator />
            <TechnicalBento onNotify={notify} />
          </div>
        </section>

        {/* 9. Scroll-Highlighted Monospace Pull Quote */}
        <ScrollRevealQuote
          text="“We stopped alt-tabbing between Unreal Engine, Steam, Discord, and four AI terminals. One tap on Caps Lock puts the whole squad and studio in one place.”"
          attribution="CAPSLOCK · Built for players who mod, and builders who play."
        />

        {/* 10. Bottom Conversion CTA + Footer */}
        <DownloadSection onNotify={notify} />
      </main>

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
