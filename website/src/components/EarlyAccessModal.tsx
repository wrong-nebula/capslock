import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  KeyRound,
  LockOpen,
  Mail,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CAPSLOCK_THEMES, INSTALL_TARGETS } from '../data/capslockData';
import { isSfxEnabled, playClayUi, setSfxEnabled } from '../utils/clayUiSound';

export interface EarlyAccessPass {
  method: 'x-post' | 'invite';
  handle: string;
  passNumber: string;
  invites: string[];
}

interface EarlyAccessModalProps {
  open: boolean;
  pass: EarlyAccessPass | null;
  initialInviteCode?: string;
  onClose: () => void;
  onUnlocked: (pass: EarlyAccessPass) => void;
  onNotify: (message: string) => void;
}

const POST_VIBES = [
  {
    id: 'punchy',
    label: 'Punchy',
    text: 'Unlocking CAPSLOCK early access: one key to launch web & Steam games, hop into private squad voice, and race friends ghosts without alt-tabbing. https://capslock.run',
  },
  {
    id: 'squad',
    label: 'Squad callout',
    text: 'Moving our Swingverse & Steam nights onto CAPSLOCK. One tap on Caps Lock for frameless web games, encrypted squad voice, and live ghost splits. https://capslock.run',
  },
  {
    id: 'builder',
    label: 'Builder flex',
    text: 'Trying CAPSLOCK (0.16ms native Swift overlay + 1-line live sliders for web games + squad playtests). Grab early access at https://capslock.run',
  },
] as const;

export function EarlyAccessModal({
  open,
  pass,
  initialInviteCode,
  onClose,
  onUnlocked,
  onNotify,
}: EarlyAccessModalProps) {
  const [mode, setMode] = useState<'share' | 'invite' | 'waitlist'>(initialInviteCode ? 'invite' : 'share');
  const [vibeId, setVibeId] = useState<(typeof POST_VIBES)[number]['id']>('punchy');
  const [tweetText, setTweetText] = useState<string>(POST_VIBES[0].text);
  const [postUrl, setPostUrl] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode ?? '');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [waitlistDone, setWaitlistDone] = useState(false);
  const [step1Opened, setStep1Opened] = useState(false);
  const [selectedInstall, setSelectedInstall] = useState(INSTALL_TARGETS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [themeIdx, setThemeIdx] = useState(0);
  const [soundOn, setSoundOn] = useState(() => isSfxEnabled());
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const postInputRef = useRef<HTMLInputElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const theme = CAPSLOCK_THEMES[themeIdx] ?? CAPSLOCK_THEMES[0];

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setMode('invite');
    }
  }, [initialInviteCode]);

  // Play Clay open cue & close on Escape
  useEffect(() => {
    if (!open) return;
    playClayUi('open');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const fireConfetti = (accentColor: string) => {
    const canvas = confettiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const colors = [accentColor, '#4ade80', '#fbbf24', '#38bdf8', '#f4f6f8'];
    const particles = Array.from({ length: 42 }, (_, i) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 3.2 + Math.random() * 5.2;
      return {
        x: rect.width / 2 + (Math.random() - 0.5) * 60,
        y: rect.height * 0.34,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        w: 6 + (i % 4) * 2,
        h: 4 + (i % 3) * 2,
        color: colors[i % colors.length],
        alpha: 1,
      };
    });

    let frame = 0;
    const tick = () => {
      frame += 1;
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.vx *= 0.985;
        p.rot += p.vrot;
        p.alpha = Math.max(0, 1 - frame / 68);
        if (p.alpha > 0.02) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }
      if (alive && frame < 72) {
        window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, rect.width, rect.height);
      }
    };
    window.requestAnimationFrame(tick);
  };

  if (!open) return null;

  const currentInstall = INSTALL_TARGETS.find((t) => t.id === selectedInstall) ?? INSTALL_TARGETS[0];

  const handleCardMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setTilt({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 11,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const handleCardLeave = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const handleDownloadPassCard = () => {
    playClayUi('select');
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 675;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    // Studio background
    ctx.fillStyle = theme.isLight ? '#f4f2ea' : '#0b0d10';
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle accent radial glow
    const grad = ctx.createRadialGradient(900, 180, 20, 900, 180, 520);
    grad.addColorStop(0, `${theme.accent}38`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    // Outer card frame
    ctx.strokeStyle = theme.accentBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(48, 48, 1104, 579, 32);
    ctx.stroke();

    // Accent dot + kicker
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(108, 128, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillStyle = theme.accent;
    ctx.fillText(
      pass ? `CAPSLOCK EARLY ACCESS · ${pass.passNumber}` : 'CAPSLOCK EARLY ACCESS PASS',
      132,
      136
    );

    // Main title
    ctx.font = '700 66px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillStyle = theme.primaryText;
    ctx.fillText('CAPSLOCK', 98, 252);

    // Tagline
    ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillStyle = theme.secondaryText;
    ctx.fillText('One key for web games, desktop games, and your squad.', 98, 314);

    // Theme + specs strip
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillStyle = theme.primaryText;
    ctx.fillText(`THEME: ${theme.name.toUpperCase()}`, 98, 458);
    ctx.fillStyle = theme.secondaryText;
    ctx.fillText('0.16 ms p50 search · Encrypted squad voice · capslock.run', 98, 504);

    // Bottom pill
    ctx.fillStyle = theme.accentFill;
    ctx.beginPath();
    ctx.roundRect(98, 536, 260, 48, 24);
    ctx.fill();
    ctx.strokeStyle = theme.accentBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillStyle = theme.accent;
    ctx.fillText('capslock.run', 142, 568);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `capslock-pass-${theme.id}.png`;
    a.click();
    onNotify(`Saved ${theme.name} pass card PNG for X`);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSfxEnabled(next);
    if (next) playClayUi('on');
  };

  const handleOpenXIntent = () => {
    playClayUi('press');
    window.setTimeout(() => playClayUi('release'), 100);
    const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
    setStep1Opened(true);
    setError('');
    window.setTimeout(() => postInputRef.current?.focus(), 220);
  };

  const handleVerifyX = async (e: FormEvent) => {
    e.preventDefault();
    playClayUi('press');
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/unlock/verify-x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ postUrl }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        handle?: string;
        passNumber?: string;
        invites?: string[];
      };
      if (!res.ok || !data.ok || !data.passNumber) {
        setError(data.error ?? 'Could not verify post URL.');
        return;
      }
      const nextPass: EarlyAccessPass = {
        method: 'x-post',
        handle: data.handle ?? '@player',
        passNumber: data.passNumber,
        invites: data.invites ?? [],
      };
      playClayUi('crystal');
      fireConfetti(theme.accent);
      onUnlocked(nextPass);
      onNotify(`CAPSLOCK Early Access ${nextPass.passNumber} unlocked`);
    } catch {
      setError('Network error while checking X post. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInvite = async (e: FormEvent) => {
    e.preventDefault();
    playClayUi('press');
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/unlock/verify-invite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: inviteCode }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        handle?: string;
        passNumber?: string;
        invites?: string[];
      };
      if (!res.ok || !data.ok || !data.passNumber) {
        setError(data.error ?? 'Invalid invite link.');
        return;
      }
      const nextPass: EarlyAccessPass = {
        method: 'invite',
        handle: data.handle ?? 'Squad Invite',
        passNumber: data.passNumber,
        invites: data.invites ?? [],
      };
      playClayUi('crystal');
      fireConfetti(theme.accent);
      onUnlocked(nextPass);
      onNotify(`Squad invite accepted · Pass ${nextPass.passNumber}`);
    } catch {
      setError('Could not verify invite code.');
    } finally {
      setLoading(false);
    }
  };

  const handleWaitlist = async (e: FormEvent) => {
    e.preventDefault();
    playClayUi('press');
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Enter a valid email.');
        return;
      }
      playClayUi('crystal');
      setWaitlistDone(true);
      onNotify('Added to CAPSLOCK waitlist');
    } catch {
      setError('Could not join waitlist right now.');
    } finally {
      setLoading(false);
    }
  };

  const copyValue = async (key: string, value: string, label: string) => {
    playClayUi('select');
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
    <div
      className="ea-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ea-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ea-modal">
        <canvas ref={confettiRef} className="ea-confetti" aria-hidden="true" />

        <div className="ea-modal-top">
          <div className="ea-badge">
            <span className="inline-badge-dot" style={{ background: theme.accent }} aria-hidden="true" />
            <span>{pass ? `PASS ${pass.passNumber} · UNLOCKED` : 'EARLY ACCESS PASS'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="ea-sfx-btn"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute UI sounds' : 'Unmute UI sounds'}
              title={soundOn ? 'Clay tactile SFX on' : 'SFX muted'}
            >
              {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>{soundOn ? 'SFX' : 'Muted'}</span>
            </button>
            <button
              type="button"
              className="ea-close-btn"
              aria-label="Close modal"
              onClick={() => {
                playClayUi('release');
                onClose();
              }}
            >
              <X size={15} strokeWidth={2.3} />
            </button>
          </div>
        </div>

        {/* Clean Holographic Early Access Pass Preview */}
        <div
          className="ea-toy-card"
          onPointerMove={handleCardMove}
          onPointerLeave={handleCardLeave}
          style={{
            background: theme.panelBg,
            borderColor: theme.accentBorder,
            color: theme.primaryText,
            transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
          <div
            className="ea-toy-sheen"
            style={{
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, ${theme.accent}2e 0%, transparent 62%)`,
            }}
            aria-hidden="true"
          />

          <div className="ea-toy-row">
            <img
              src="/images/capslock-icon.webp"
              alt=""
              width={48}
              height={48}
              decoding="async"
              className="ea-pass-icon"
            />

            <div className="ea-toy-copy">
              <div className="ea-toy-kicker" style={{ color: theme.accent }}>
                {pass ? `MEMBER ${pass.passNumber} · ACTIVE` : 'CAPSLOCK EARLY ACCESS'}
              </div>
              <div className="ea-toy-name">
                {pass ? pass.handle : theme.name}
              </div>
              <div className="ea-toy-meta" style={{ color: theme.secondaryText }}>
                macOS · Windows · Linux · +3 squad invites included
              </div>
            </div>
          </div>

          <div className="ea-toy-swatches" role="group" aria-label="Choose your pass and HUD theme">
            {CAPSLOCK_THEMES.map((t, i) => (
              <button
                key={t.id}
                type="button"
                className="ea-swatch-dot"
                data-active={i === themeIdx}
                onMouseEnter={() => playClayUi('hover')}
                onClick={() => {
                  setThemeIdx(i);
                  playClayUi('select');
                }}
                aria-label={`Select ${t.name} pass theme`}
                style={{
                  background: t.swatch,
                  boxShadow: i === themeIdx ? `0 0 0 2px #fff, 0 0 0 4px ${t.accent}` : undefined,
                }}
              >
                <span style={{ background: t.accent }} />
              </button>
            ))}

            <button
              type="button"
              className="ea-save-card-btn"
              onMouseEnter={() => playClayUi('hover')}
              onClick={handleDownloadPassCard}
              style={{
                color: theme.primaryText,
                borderColor: theme.border,
              }}
            >
              <Download size={12} />
              <span>Save card PNG</span>
            </button>
          </div>
        </div>

        {pass ? (
          <div className="ea-unlocked">
            <div className="ea-unlocked-head">
              <LockOpen size={19} color="#16a34a" strokeWidth={2.3} />
              <div>
                <h2 id="ea-modal-title">You are in ({pass.passNumber})</h2>
                <p>Download ready below, plus 3 invite links so your squad skips straight in.</p>
              </div>
            </div>

            <div className="ea-install-tabs" role="tablist" aria-label="Platform">
              {INSTALL_TARGETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedInstall === t.id}
                  className="segmented-btn"
                  data-active={selectedInstall === t.id}
                  onMouseEnter={() => playClayUi('hover')}
                  onClick={() => {
                    setSelectedInstall(t.id);
                    playClayUi('select');
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="ea-cmd-box">
              <code className="mono">{currentInstall.command}</code>
              <button
                type="button"
                className="btn-dark ea-tactile-btn"
                onClick={() => copyValue('install', currentInstall.command, currentInstall.label)}
              >
                {copiedKey === 'install' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'install' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="ea-meta">{currentInstall.meta}</p>

            {pass.invites.length > 0 && (
              <div className="ea-invites">
                <div className="ea-invites-title">
                  <Sparkles size={14} color="#16a34a" />
                  <span>Your 3 squad invite links</span>
                </div>
                <div className="ea-invite-list">
                  {pass.invites.map((link, i) => (
                    <div key={link} className="ea-invite-row">
                      <span className="mono">{link.replace('https://', '')}</span>
                      <button
                        type="button"
                        className="btn-ghost ea-copy-small"
                        onClick={() => copyValue(`inv-${i}`, link, `invite #${i + 1}`)}
                      >
                        {copiedKey === `inv-${i}` ? <Check size={13} /> : <Copy size={13} />}
                        {copiedKey === `inv-${i}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <h2 id="ea-modal-title" className="ea-title">
              Share on X to unlock your pass.
            </h2>

            <div className="ea-mode-tabs" role="tablist" aria-label="Unlock method">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'share'}
                className="segmented-btn"
                data-active={mode === 'share'}
                onMouseEnter={() => playClayUi('hover')}
                onClick={() => {
                  setMode('share');
                  setError('');
                  playClayUi('select');
                }}
              >
                <Share2 size={13} />
                Post on X
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'invite'}
                className="segmented-btn"
                data-active={mode === 'invite'}
                onMouseEnter={() => playClayUi('hover')}
                onClick={() => {
                  setMode('invite');
                  setError('');
                  playClayUi('select');
                }}
              >
                <KeyRound size={13} />
                Squad Invite
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'waitlist'}
                className="segmented-btn"
                data-active={mode === 'waitlist'}
                onMouseEnter={() => playClayUi('hover')}
                onClick={() => {
                  setMode('waitlist');
                  setError('');
                  playClayUi('select');
                }}
              >
                <Mail size={13} />
                Waitlist
              </button>
            </div>

            {mode === 'share' && (
              <form className="ea-form" onSubmit={handleVerifyX}>
                <div className="ea-step-row">
                  <span className="ea-step-pill" data-done={step1Opened}>
                    {step1Opened ? <Check size={12} strokeWidth={2.8} /> : '1'}
                  </span>
                  <span className="ea-label">Pick a vibe &amp; post on X</span>
                  <div className="ea-vibe-chips" role="group" aria-label="Post presets">
                    {POST_VIBES.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="ea-vibe-chip"
                        data-active={vibeId === v.id}
                        onMouseEnter={() => playClayUi('hover')}
                        onClick={() => {
                          setVibeId(v.id);
                          setTweetText(v.text);
                          playClayUi('select');
                        }}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  id="ea-tweet"
                  className="ea-textarea"
                  rows={3}
                  value={tweetText}
                  onChange={(e) => setTweetText(e.target.value)}
                  maxLength={280}
                />

                <button type="button" className="btn-dark ea-full-btn ea-tactile-btn" onClick={handleOpenXIntent}>
                  <span>{step1Opened ? 'Post opened on X (re-open)' : 'Post on X'}</span>
                  <ArrowUpRight size={15} />
                </button>

                <div className="ea-step-row" style={{ marginTop: 10 }}>
                  <span className="ea-step-pill" data-active={step1Opened}>
                    2
                  </span>
                  <label className="ea-label" htmlFor="ea-post-url">
                    Paste your X post link to unlock instantly
                  </label>
                </div>

                <div className="ea-input-row">
                  <input
                    ref={postInputRef}
                    id="ea-post-url"
                    type="url"
                    className="ea-input"
                    data-highlight={step1Opened}
                    placeholder="https://x.com/yourhandle/status/..."
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-dark ea-tactile-btn" disabled={loading}>
                    {loading ? 'Checking...' : 'Unlock'}
                  </button>
                </div>
              </form>
            )}

            {mode === 'invite' && (
              <form className="ea-form" onSubmit={handleVerifyInvite}>
                <label className="ea-label" htmlFor="ea-invite-input">
                  Paste a friend&apos;s invite link or code to skip the X post
                </label>
                <div className="ea-input-row">
                  <input
                    id="ea-invite-input"
                    type="text"
                    className="ea-input"
                    placeholder="https://capslock.run/i/maya-1-a1b2c3d4"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-dark ea-tactile-btn" disabled={loading}>
                    {loading ? 'Checking...' : 'Unlock'}
                  </button>
                </div>
              </form>
            )}

            {mode === 'waitlist' && (
              <form className="ea-form" onSubmit={handleWaitlist}>
                {waitlistDone ? (
                  <div className="ea-waitlist-ok">
                    <Check size={16} color="#16a34a" />
                    <span>You are on the list. We will email your invite pass in the next wave.</span>
                  </div>
                ) : (
                  <>
                    <label className="ea-label" htmlFor="ea-email">
                      No X account? Drop your email for the next wave.
                    </label>
                    <div className="ea-input-row">
                      <input
                        id="ea-email"
                        type="email"
                        className="ea-input"
                        placeholder="you@studio.gg"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                      <button type="submit" className="btn-dark ea-tactile-btn" disabled={loading}>
                        {loading ? 'Saving...' : 'Join'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {error && (
              <p className="ea-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
