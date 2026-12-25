import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { EXECUTION_TIERS } from '../data/capslockData';
import { HudComparisonSlider } from './HudComparisonSlider';

interface TechnicalBentoProps {
  onNotify: (msg: string) => void;
}

const MANIFEST_SNIPPET = `{
  "protocol": "capslock/0.1",
  "gameId": "neon-dash",
  "capabilities": [
    "live-params",
    "ghost-hud",
    "squad-e2ee"
  ],
  "loopback": "http://127.0.0.1:4820"
}`;

const BARCODE_WIDTHS = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2];

export function TechnicalBento({ onNotify }: TechnicalBentoProps) {
  const [activeTierIdx, setActiveTierIdx] = useState(0);
  const [copiedManifest, setCopiedManifest] = useState(false);

  const copyManifest = async () => {
    try {
      await navigator.clipboard.writeText(MANIFEST_SNIPPET);
      setCopiedManifest(true);
      onNotify('Copied capslock.json manifest');
      window.setTimeout(() => setCopiedManifest(false), 1800);
    } catch {
      onNotify('Manifest ready to copy from the card.');
    }
  };

  return (
    <div id="protocol" className="bento-grid">
      {/* 1. Interactive Drag Comparison Slider */}
      <article className="bento-item">
        <div className="bento-visual">
          <HudComparisonSlider />
        </div>
        <p className="carousel-caption">
          <strong>Ghost HUD, zero clutter.</strong> Drag across to compare 100% Full against 65% Vibrant Ghost opacity — card backdrops fade cleanly over dark viewports while scores and progress bars stay sharp.
        </p>
      </article>

      {/* 2. Dark 6-Tier Telemetry Matrix (Womp glowing SDF field card) */}
      <article className="bento-item">
        <div className="bento-visual">
          <div className="matrix-card">
            <div className="matrix-list" role="tablist" aria-label="CAPSLOCK 6-tier execution ladder">
              {EXECUTION_TIERS.map((tier, idx) => (
                <button
                  key={tier.tier}
                  type="button"
                  role="tab"
                  aria-selected={activeTierIdx === idx}
                  className="matrix-row tabular"
                  data-active={activeTierIdx === idx}
                  onClick={() => setActiveTierIdx(idx)}
                >
                  <span className="matrix-tier-pill">{tier.tier}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tier.name}</span>
                  <span style={{ color: '#9aa4b2' }}>{tier.tokens}</span>
                  <span style={{ color: '#4ade80' }}>{tier.latency}</span>
                </button>
              ))}
            </div>
            <div className="matrix-detail" aria-live="polite">
              <strong style={{ color: '#f4f6f8' }}>{EXECUTION_TIERS[activeTierIdx].tier}:</strong>{' '}
              {EXECUTION_TIERS[activeTierIdx].detail}
            </div>
          </div>
        </div>
        <p className="carousel-caption">
          <strong>Local-first 6-tier ladder.</strong> Commands resolve at T0–T3 on-device for 0 tokens before ever escalating a compact delta to your AI mesh.
        </p>
      </article>

      {/* 3. Tactile Thermal Manifest Card (Womp shipping label) */}
      <article className="bento-item">
        <div className="bento-visual">
          <div className="manifest-label-wrap">
            <div className="manifest-ticket">
              <div className="ticket-top">
                <span>CAPSLOCK/0.1 · MANIFEST</span>
                <button
                  type="button"
                  onClick={copyManifest}
                  style={{
                    border: '1px solid rgba(22,22,22,0.18)',
                    background: '#ffffff',
                    color: '#161616',
                    borderRadius: 6,
                    padding: '3px 8px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  {copiedManifest ? <Check size={11} /> : <Copy size={11} />}
                  {copiedManifest ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="ticket-pre">
                <code>{MANIFEST_SNIPPET}</code>
              </pre>
              <div className="ticket-barcode" aria-hidden="true">
                {BARCODE_WIDTHS.map((w, idx) => (
                  <span key={idx} className="ticket-bar" style={{ flexGrow: w }} />
                ))}
              </div>
            </div>
          </div>
        </div>
        <p className="carousel-caption">
          <strong>Open protocol, one manifest.</strong> Any engine or web game speaks <span className="mono">capslock/0.1</span> over loopback <span className="mono">127.0.0.1:4820</span> with zero cloud lock-in.
        </p>
      </article>

      {/* 4. Native Everywhere Schematic Card */}
      <article className="bento-item">
        <div className="bento-visual">
          <div className="native-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#161616' }}>
                NATIVE TARGETS
              </span>
              <span className="mono" style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>
                0% IDLE GPU
              </span>
            </div>

            <div className="native-grid">
              <div className="native-pill">
                <div className="native-pill-title">macOS</div>
                <div className="native-pill-sub">Swift 6 · Metal · ANE</div>
              </div>
              <div className="native-pill">
                <div className="native-pill-title">Windows</div>
                <div className="native-pill-sub">Rust core · Win32</div>
              </div>
              <div className="native-pill">
                <div className="native-pill-title">Linux / Omarchy</div>
                <div className="native-pill-sub">Wayland · Hyprland</div>
              </div>
              <div className="native-pill">
                <div className="native-pill-title">Browser &amp; WebGPU</div>
                <div className="native-pill-sub">capslock-live.js · Ext</div>
              </div>
            </div>

            <div className="native-footer tabular">
              <span>RAM &lt; 40 MB</span>
              <span>E2EE AES-256-GCM</span>
              <span>120 fps safe</span>
            </div>
          </div>
        </div>
        <p className="carousel-caption">
          <strong>Native everywhere.</strong> Built with Swift 6 on macOS and a shared Rust <span className="mono">capslock-core</span> daemon for Windows, Linux, and Omarchy — no Electron tax.
        </p>
      </article>
    </div>
  );
}
