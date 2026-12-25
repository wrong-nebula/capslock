import { useState } from 'react';
import { ArrowUp, Check, Copy } from 'lucide-react';
import { INSTALL_TARGETS } from '../data/capslockData';

interface DownloadSectionProps {
  onNotify: (msg: string) => void;
}

export function DownloadSection({ onNotify }: DownloadSectionProps) {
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

          <h2 className="bottom-cta-title">What will you run first?</h2>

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
                Local-first command overlay for gamers, vibecoders, and game devs. Everything stays on your machine on <span className="mono">127.0.0.1:1337</span>.
              </p>
            </div>

            <div>
              <h3 className="footer-col-title">Spaces</h3>
              <ul className="footer-links">
                <li><a href="#audiences">Play &amp; Recommendations</a></li>
                <li><a href="#lobby">Squad E2EE Voice</a></li>
                <li><a href="#builders">Command &amp; ⌘K</a></li>
                <li><a href="#engine">Floating HUD Studio</a></li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Builders</h3>
              <ul className="footer-links">
                <li><a href="#builders">capslock-live.js SDK</a></li>
                <li><a href="#protocol">capslock/0.1 Manifest</a></li>
                <li><a href="#protocol">6-Tier Execution Ladder</a></li>
                <li><a href="#builders">GlideCore ANE Voice</a></li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Platforms</h3>
              <ul className="footer-links">
                <li><a href="#download">macOS Apple Silicon</a></li>
                <li><a href="#download">Windows (Rust Core)</a></li>
                <li><a href="#download">Linux &amp; Omarchy</a></li>
                <li><a href="#download">Chrome Extension</a></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© 2026 CAPSLOCK · capslock.run</span>
            <span className="mono">Local-first · AES-256-GCM E2EE · capslock/0.1 Open Protocol</span>
          </div>
        </div>
      </footer>
    </>
  );
}
