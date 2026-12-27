import { useState } from 'react';
import { ArrowUp, Check, Copy, Download, KeyRound, LockOpen, ShieldAlert } from 'lucide-react';
import { INSTALL_TARGETS } from '../data/capslockData';
import type { EarlyAccessPass } from './EarlyAccessModal';
import { EarlyAccessButton } from './EarlyAccessButton';

interface DownloadSectionProps {
  onNotify: (msg: string) => void;
  earlyAccessPass: EarlyAccessPass | null;
  onOpenEarlyAccess: () => void;
  gamesCount: number;
}

export function DownloadSection({ onNotify, earlyAccessPass, onOpenEarlyAccess, gamesCount }: DownloadSectionProps) {
  const [selectedId, setSelectedId] = useState(INSTALL_TARGETS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const current = INSTALL_TARGETS.find((t) => t.id === selectedId) ?? INSTALL_TARGETS[0];

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify(`Copied ${label}`);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify(`Copy: ${value}`);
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
                      setCopiedKey(null);
                    }}
                  >
                    {target.label}
                  </button>
                ))}
              </div>

              {current.downloadUrl && (
                <div className="install-download-wrap">
                  <a
                    href={current.downloadUrl}
                    download={current.downloadFilename}
                    className="btn-dark install-download-btn"
                    onClick={() => onNotify(`Downloading ${current.downloadFilename ?? current.label}`)}
                  >
                    <Download size={16} strokeWidth={2.3} />
                    <span>{current.downloadLabel}</span>
                  </a>
                </div>
              )}

              {current.gatekeeperNote && (
                <div className="ea-gatekeeper-note install-gatekeeper-note">
                  <div className="ea-gatekeeper-head">
                    <ShieldAlert size={14} strokeWidth={2.2} />
                    <strong>{current.gatekeeperNote.title}</strong>
                  </div>
                  <p>{current.gatekeeperNote.steps}</p>
                  <div className="ea-gatekeeper-fix">
                    <code className="mono">{current.gatekeeperNote.fixCommand}</code>
                    <button
                      type="button"
                      className="btn-ghost ea-copy-small"
                      onClick={() =>
                        handleCopy('gatekeeper', current.gatekeeperNote!.fixCommand, 'xattr command')
                      }
                    >
                      {copiedKey === 'gatekeeper' ? <Check size={12} /> : <Copy size={12} />}
                      {copiedKey === 'gatekeeper' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {current.commandLabel && <p className="install-cmd-label">{current.commandLabel}</p>}
              <div className="install-box">
                <code className="install-code">{current.command}</code>
                <button
                  type="button"
                  className="btn-dark"
                  onClick={() => handleCopy('cmd', current.command, `${current.label} command`)}
                >
                  {copiedKey === 'cmd' ? <Check size={15} /> : <Copy size={15} />}
                  {copiedKey === 'cmd' ? 'Copied' : current.cta}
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
                <EarlyAccessButton onClick={onOpenEarlyAccess} label="Share on X to unlock" />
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
              <h3 className="footer-col-title">Play Now (No Download)</h3>
              <ul className="footer-links">
                <li><a href="/games">All {gamesCount.toLocaleString()} Browser Games</a></li>
                <li><a href="/games/multiplayer">Multiplayer With Friends</a></li>
                <li><a href="/games/3d">3D &amp; WebGPU Games</a></li>
                <li><a href="/games/racing">Racing &amp; Ghost Splits</a></li>
                <li><a href="/games/clay">Clay Live-Slider Worlds</a></li>
                <li><a href="/llms.txt">Catalog for AI (/llms.txt)</a></li>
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
