import { useEffect, useState } from 'react';
import { ArrowUp, Check, Copy, Download, KeyRound, Share2, ShieldAlert } from 'lucide-react';
import { INSTALL_TARGETS } from '../data/capslockData';
import { LAUNCH_LOCK, SHARE_INTENT_URL } from '../data/launch';
import { detectInstallTarget } from '../utils/installTarget';
import type { EarlyAccessPass } from './EarlyAccessModal';

interface DownloadSectionProps {
  onNotify: (msg: string) => void;
  earlyAccessPass: EarlyAccessPass | null;
  onOpenEarlyAccess: (mode?: 'share' | 'invite') => void;
  gamesCount: number;
}

export function DownloadSection({ onNotify, earlyAccessPass, onOpenEarlyAccess, gamesCount }: DownloadSectionProps) {
  const [selectedId, setSelectedId] = useState(INSTALL_TARGETS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadStarted, setDownloadStarted] = useState(false);

  useEffect(() => setSelectedId(detectInstallTarget()), []);

  const locked = LAUNCH_LOCK && !earlyAccessPass;
  const askForPost = downloadStarted && earlyAccessPass?.method !== 'x-post';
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
            {locked ? 'Unlock CAPSLOCK early access.' : LAUNCH_LOCK ? 'Your download is unlocked.' : 'Download CAPSLOCK free.'}
          </h2>

          {locked ? (
            <div className="ea-gate-card">
              <p>
                Post about CAPSLOCK on X to unlock the free macOS, Windows, and Linux downloads right away, plus 3 invite
                links for your squad.
              </p>
              <div className="ea-gate-actions">
                <button type="button" className="btn-dark" onClick={() => onOpenEarlyAccess('share')}>
                  <Share2 size={15} />
                  <span>Post on X to unlock</span>
                </button>
                <button type="button" className="btn-surface" onClick={() => onOpenEarlyAccess('invite')}>
                  <KeyRound size={15} />
                  <span>Use a friend&apos;s invite</span>
                </button>
              </div>
            </div>
          ) : (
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
                    onClick={() => {
                      setDownloadStarted(true);
                      onNotify(`Downloading ${current.downloadFilename ?? current.label}`);
                    }}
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

              <div className="install-bonus">
                <p>
                  {askForPost ? (
                    <>
                      <strong>Your download has started.</strong> While you wait, tell people on X about CAPSLOCK.
                    </>
                  ) : earlyAccessPass ? (
                    <>
                      <strong>Pass {earlyAccessPass.passNumber} is yours.</strong> Your squad invite links are ready to send.
                    </>
                  ) : (
                    <>
                      <strong>Bringing your squad?</strong> Share CAPSLOCK on X or use a friend&apos;s invite to get a
                      numbered pass and 3 invite links.
                    </>
                  )}
                </p>
                {askForPost ? (
                  <a className="btn-surface" href={SHARE_INTENT_URL} target="_blank" rel="noopener noreferrer">
                    Post on X
                  </a>
                ) : (
                  <button type="button" className="btn-surface" onClick={() => onOpenEarlyAccess()}>
                    {earlyAccessPass ? 'View invite links' : 'Get squad invites'}
                  </button>
                )}
              </div>
            </>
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
                <li><a href="/games">All {gamesCount.toLocaleString('en-US')} Browser Games</a></li>
                <li><a href="/games/multiplayer">Multiplayer With Friends</a></li>
                <li><a href="/games/3d">3D &amp; WebGPU Games</a></li>
                <li><a href="/games/racing">Racing &amp; Ghost Splits</a></li>
                <li><a href="/games/clay">Clay Live-Slider Worlds</a></li>
                <li><a href="/games/ai-made">AI-Made Games</a></li>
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
