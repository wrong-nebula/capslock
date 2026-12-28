import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  KeyRound,
  LockOpen,
  Share2,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CAPSLOCK_THEMES, INSTALL_TARGETS } from '../data/capslockData';
import {
  LAUNCH_LOCK,
  MAX_ANSWER_LENGTH,
  SHARE_QUESTIONS,
  buildSharePost,
  shareIntentUrl,
  type ShareQuestion,
} from '../data/launch';
import { detectInstallTarget } from '../utils/installTarget';
import { PostPreview } from './PostPreview';
import { ShareAfterDownload } from './ShareAfterDownload';
import { trackXShare, visitorId } from '../utils/analytics';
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
  initialMode?: 'share' | 'invite';
  initialInviteCode?: string;
  onClose: () => void;
  onUnlocked: (pass: EarlyAccessPass) => void;
  onNotify: (message: string) => void;
}

export function EarlyAccessModal({
  open,
  pass,
  initialMode = 'share',
  initialInviteCode,
  onClose,
  onUnlocked,
  onNotify,
}: EarlyAccessModalProps) {
  const [mode, setMode] = useState<'share' | 'invite'>(initialInviteCode ? 'invite' : 'share');
  const [question, setQuestion] = useState<ShareQuestion>(SHARE_QUESTIONS[0]);
  const [answers, setAnswers] = useState<Partial<Record<ShareQuestion['id'], string>>>({});
  const [postUrl, setPostUrl] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step1Opened, setStep1Opened] = useState(false);
  const [selectedInstall, setSelectedInstall] = useState(INSTALL_TARGETS[0].id);
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [themeIdx, setThemeIdx] = useState(0);
  const [soundOn, setSoundOn] = useState(() => isSfxEnabled());
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const postInputRef = useRef<HTMLInputElement>(null);
  const answerInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const answer = answers[question.id] ?? '';
  const post = buildSharePost(question, answer);
  const theme = CAPSLOCK_THEMES[themeIdx] ?? CAPSLOCK_THEMES[0];

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setMode('invite');
    }
  }, [initialInviteCode]);

  useEffect(() => setSelectedInstall(detectInstallTarget()), []);

  useEffect(() => {
    if (open && !initialInviteCode) setMode(initialMode);
  }, [open, initialMode, initialInviteCode]);

  useEffect(() => {
    if (!open) return;
    playClayUi('open');

    // Keep the page behind still, without a jump where its scrollbar was.
    const root = document.documentElement;
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;

    const opener = document.activeElement;
    // Focusing the input on a phone would open the keyboard over the window.
    const canType = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    ((canType && answerInputRef.current) || titleRef.current)?.focus({ preventScroll: true });

    return () => {
      root.style.overflow = '';
      root.style.paddingRight = '';
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  // Unlocking replaces the form that had focus, so move to the new heading.
  const hasPass = Boolean(pass);
  useEffect(() => {
    if (!open || !hasPass) return;
    titleRef.current?.focus({ preventScroll: true });
    backdropRef.current?.scrollTo({ top: 0 });
  }, [open, hasPass]);

  // The message sits under the button just pressed, which can be the bottom of the screen on a phone.
  useEffect(() => {
    if (error) document.getElementById('ea-error')?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const stops = [
        ...(backdropRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)') ?? []),
      ];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const outside = !backdropRef.current?.contains(active);
      if (e.shiftKey && (outside || active === first || active === titleRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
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

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSfxEnabled(next);
    if (next) playClayUi('on');
  };

  const handleOpenXIntent = () => {
    playClayUi('press');
    window.setTimeout(() => playClayUi('release'), 100);
    window.open(shareIntentUrl(post), '_blank', 'noopener,noreferrer');
    trackXShare('unlock');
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
        body: JSON.stringify({ postUrl, visitor: visitorId() }),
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
        body: JSON.stringify({ code: inviteCode, visitor: visitorId() }),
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
      ref={backdropRef}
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
          data-member={hasPass}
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
          </div>
        </div>

        {pass ? (
          <div className="ea-unlocked">
            <div className="ea-unlocked-head">
              <LockOpen size={19} color="#16a34a" strokeWidth={2.3} />
              <div>
                <h2 id="ea-modal-title" ref={titleRef} tabIndex={-1}>You are in ({pass.passNumber})</h2>
                <p>Your download and 3 squad invite links are ready.</p>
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

            {currentInstall.downloadUrl && (
              <div className="ea-download-primary">
                <a
                  href={currentInstall.downloadUrl}
                  download={currentInstall.downloadFilename}
                  className="btn-dark ea-download-btn ea-tactile-btn"
                  onClick={() => {
                    playClayUi('press');
                    setDownloadStarted(true);
                    onNotify(`Downloading ${currentInstall.downloadFilename ?? currentInstall.label}`);
                  }}
                >
                  <Download size={16} strokeWidth={2.3} />
                  <span>{currentInstall.downloadLabel}</span>
                </a>
              </div>
            )}

            {downloadStarted && pass.method !== 'x-post' && (
              <ShareAfterDownload />
            )}

            {currentInstall.gatekeeperNote && (
              <div className="ea-gatekeeper-note">
                <div className="ea-gatekeeper-head">
                  <ShieldAlert size={14} strokeWidth={2.2} />
                  <strong>{currentInstall.gatekeeperNote.title}</strong>
                </div>
                <p>{currentInstall.gatekeeperNote.steps}</p>
                <div className="ea-gatekeeper-fix">
                  <code className="mono">{currentInstall.gatekeeperNote.fixCommand}</code>
                  <button
                    type="button"
                    className="btn-ghost ea-copy-small"
                    onClick={() =>
                      copyValue('gatekeeper', currentInstall.gatekeeperNote!.fixCommand, 'xattr command')
                    }
                  >
                    {copiedKey === 'gatekeeper' ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey === 'gatekeeper' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            {currentInstall.commandLabel && (
              <div className="ea-cmd-label">{currentInstall.commandLabel}</div>
            )}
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
            <h2 id="ea-modal-title" className="ea-title" ref={titleRef} tabIndex={-1}>
              {LAUNCH_LOCK ? 'Unlock your download.' : 'Get a pass and 3 squad invites.'}
            </h2>
            <p className="ea-optional">
              {LAUNCH_LOCK
                ? 'Post on X or use a friend’s invite. You also get 3 invites to share.'
                : 'Optional bonus. The CAPSLOCK download is free for everyone.'}
            </p>

            <div className="ea-mode-tabs" role="tablist" aria-label="How to get your pass">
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
                Friend&apos;s invite
              </button>
            </div>

            {mode === 'share' && (
              <form className="ea-form" onSubmit={handleVerifyX}>
                <div className="ea-step-row">
                  <span className="ea-step-pill" data-done={step1Opened}>
                    {step1Opened ? <Check size={12} strokeWidth={2.8} /> : '1'}
                  </span>
                  <span className="ea-label ea-step-hint">Answer one quick question</span>
                  <div className="ea-vibe-chips" role="group" aria-label="Choose a question">
                    {SHARE_QUESTIONS.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        className="ea-vibe-chip"
                        data-active={question.id === q.id}
                        aria-pressed={question.id === q.id}
                        onMouseEnter={() => playClayUi('hover')}
                        onClick={() => {
                          setQuestion(q);
                          playClayUi('select');
                        }}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="ea-question" htmlFor="ea-answer">
                  {question.question}
                </label>
                <input
                  ref={answerInputRef}
                  id="ea-answer"
                  type="text"
                  className="ea-input"
                  placeholder="Your answer"
                  autoComplete="off"
                  maxLength={MAX_ANSWER_LENGTH}
                  value={answer}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    // This form checks the pasted link, so Enter here opens X instead of submitting it.
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (post) handleOpenXIntent();
                  }}
                />
                <PostPreview question={question} post={post} />

                <button type="button" className="btn-dark ea-full-btn ea-tactile-btn" disabled={!post} onClick={handleOpenXIntent}>
                  <span>{step1Opened ? 'Open X again' : 'Post on X'}</span>
                  <ArrowUpRight size={15} />
                </button>

                <div className="ea-step-row" style={{ marginTop: 10 }}>
                  <span className="ea-step-pill" data-active={step1Opened}>
                    2
                  </span>
                  <label className="ea-label" htmlFor="ea-post-url">
                    {LAUNCH_LOCK ? 'Paste your X post link to unlock' : 'Paste your X post link to get your pass'}
                  </label>
                </div>

                <div className="ea-input-row">
                  <input
                    ref={postInputRef}
                    id="ea-post-url"
                    type="url"
                    className="ea-input"
                    data-highlight={step1Opened}
                    placeholder="https://x.com/yourhandle/status/…"
                    value={postUrl}
                    onChange={(e) => {
                      setPostUrl(e.target.value);
                      setError('');
                    }}
                    autoComplete="off"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'ea-error' : undefined}
                    required
                  />
                  <button type="submit" className="btn-dark ea-tactile-btn" disabled={loading}>
                    {loading ? 'Checking…' : LAUNCH_LOCK ? 'Unlock' : 'Get pass'}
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
                    onChange={(e) => {
                      setInviteCode(e.target.value);
                      setError('');
                    }}
                    autoComplete="off"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'ea-error' : undefined}
                    required
                  />
                  <button type="submit" className="btn-dark ea-tactile-btn" disabled={loading}>
                    {loading ? 'Checking…' : LAUNCH_LOCK ? 'Unlock' : 'Get pass'}
                  </button>
                </div>
              </form>
            )}

            {error && (
              <p id="ea-error" className="ea-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
