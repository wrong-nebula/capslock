import { useState } from 'react';
import { ArrowUp, Check, Copy, KeyRound, LockOpen, Share2 } from 'lucide-react';
import { INSTALL_TARGETS } from '../data/capslockData';
import type { EarlyAccessPass } from './EarlyAccessModal';

interface DownloadSectionProps {
  onNotify: (msg: string) => void;
  earlyAccessPass: EarlyAccessPass | null;
  onOpenEarlyAccess: () => void;
}

export function DownloadSection({ onNotify, earlyAccessPass, onOpenEarlyAccess }: DownloadSectionProps) {
  const [selectedId, setSelectedId] = useState(INSTALL_TARGETS[0].id);
  const [copied, setCopied] = useState(false);

  const current = INSTALL_TARGETS.find((t) => t.id === selectedId) ?? INSTALL_TARGETS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.command);
      setCopied(true);
      onNotify(`Copied ${current.label} command`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify(`Copy: ${current.command}`);
    }
  };

  return (
    <>
      <section id="download" className="bottom-cta">
        <div className="container">
          <div className="pixel-key-mark" aria-hidden="true">
            <span className="pixel-key-led" />
            <ArrowUp size={20} strokeWidth={2.5} />
          </div>

          <h2 className="bottom-cta-title">
            {earlyAccessPass ? `Early Access unlocked (${earlyAccessPass.passNumber})` : 'Unlock CAPSLOCK Early Access.'}
          </h2>

          {earlyAccessPass ? (
            <>
              <div className="install-tabs" role="tablist" aria-label="Choose platform">
                {INSTALL_TARGETS.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    role="tab"
                    aria-selected={target.id === selectedId}
                    className="segmented-btn"
                    data-active={target.id === selectedId}
                    onClick={() => {
                      setSelectedId(target.id);
                      setCopied(false);
                    }}
                  >
                    {target.label}
                  </button>
                ))}
              </div>

              <div className="install-box">
                <code className="install-code">{current.command}</code>
                <button type="button" className="btn-dark" onClick={handleCopy}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied' : current.cta}
                </button>
              </div>

              <p className="install-meta">{current.meta}</p>
              <div style={{ marginTop: 14 }}>
                <button type="button" className="btn-ghost" onClick={onOpenEarlyAccess}>
                  <LockOpen size={14} />
                  <span>View your 3 squad invite links</span>
                </button>
              </div>
            </>
          ) : (
            <div className="ea-gate-card">
              <p className="ea-gate-lead">
                Share a quick post on X to unlock the native macOS, Windows, and Linux downloads right now, plus 3 invite links for your squad.
              </p>
              <div className="ea-gate-actions">
                <button type="button" className="btn-dark" onClick={onOpenEarlyAccess}>
                  <Share2 size={15} />
                  <span>Share on X to unlock</span>
                </button>
                <button type="button" className="btn-ghost" onClick={onOpenEarlyAccess}>
                  <KeyRound size={15} />
                  <span>Use a friend&apos;s invite</span>
                </button>
              </div>
              <p className="install-meta" style={{ marginTop: 12 }}>
                Native Swift 6 (0.16 ms p50 search) · Rust daemon for Windows &amp; Linux · Runs locally on 127.0.0.1:1337
              </p>
            </div>
          )}
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <div className="nav-brand" style={{ marginBottom: 10 }}>
                <img src="/images/capslock-icon.webp" alt="" width={26} height={26} decoding="async" className="nav-brand-icon" />
                <span>CAPSLOCK</span>
              </div>
              <p style={{ margin: 0, maxWidth: '34ch', lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                The instant overlay for web games, Steam games, and your squad. Everything runs locally on <span className="mono">127.0.0.1:1337</span>.
              </p>
            </div>

            <div>
              <h3 className="footer-col-title">Core</h3>
              <ul className="footer-links">
                <li><a href="#modes">Play Web &amp; Steam</a></li>
                <li><a href="#lobby">Encrypted Squad Voice</a></li>
                <li><a href="#engine">65% Ghost HUD Studio</a></li>
                <li><a href="#builders">Ship Live Playtests</a></li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Builders</h3>
              <ul className="footer-links">
                <li><a href="#builders">capslock-live.js SDK</a></li>
                <li><a href="#protocol">capslock/0.1 Manifest</a></li>
                <li><a href="#protocol">6-Tier Execution Ladder</a></li>
                <li><a href="#builders">On-Device Voice</a></li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Platforms</h3>
              <ul className="footer-links">
                <li><a href="#download">macOS Apple Silicon</a></li>
                <li><a href="#download">Windows (Rust Core)</a></li>
                <li><a href="#download">Linux &amp; Omarchy</a></li>
                <li><a href="#download">Chrome App Mode</a></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© 2026 CAPSLOCK · capslock.run</span>
            <span className="mono">Local-first · 0.16 ms p50 search · AES-256-GCM E2EE · capslock/0.1</span>
          </div>
        </div>
      </footer>
    </>
  );
}
