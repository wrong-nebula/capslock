import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, Copy, KeyRound, LockOpen, Mail, Share2, Sparkles, X } from 'lucide-react';
import { INSTALL_TARGETS } from '../data/capslockData';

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

const DEFAULT_TWEET =
  'Unlocking CAPSLOCK early access: press Caps Lock to launch web & Steam games, hop in squad voice, and race friends ghosts without alt-tabbing. https://capslock.run';

export function EarlyAccessModal({
  open,
  pass,
  initialInviteCode,
  onClose,
  onUnlocked,
  onNotify,
}: EarlyAccessModalProps) {
  const [mode, setMode] = useState<'share' | 'invite' | 'waitlist'>(initialInviteCode ? 'invite' : 'share');
  const [tweetText, setTweetText] = useState(DEFAULT_TWEET);
  const [postUrl, setPostUrl] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode ?? '');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [waitlistDone, setWaitlistDone] = useState(false);
  const [selectedInstall, setSelectedInstall] = useState(INSTALL_TARGETS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setMode('invite');
    }
  }, [initialInviteCode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentInstall = INSTALL_TARGETS.find((t) => t.id === selectedInstall) ?? INSTALL_TARGETS[0];

  const handleOpenXIntent = () => {
    const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
    setError('');
  };

  const handleVerifyX = async (e: FormEvent) => {
    e.preventDefault();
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
        method?: 'x-post';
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
      setWaitlistDone(true);
      onNotify('Added to CAPSLOCK waitlist');
    } catch {
      setError('Could not join waitlist right now.');
    } finally {
      setLoading(false);
    }
  };

  const copyValue = async (key: string, value: string, label: string) => {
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
        <div className="ea-modal-top">
          <div className="ea-badge">
            <span className="inline-badge-dot" aria-hidden="true" />
            <span>{pass ? `EARLY ACCESS ${pass.passNumber}` : 'EARLY ACCESS · SHARE TO UNLOCK'}</span>
          </div>
          <button type="button" className="ea-close-btn" aria-label="Close modal" onClick={onClose}>
            <X size={16} strokeWidth={2.2} />
          </button>
        </div>

        {pass ? (
          <div className="ea-unlocked">
            <div className="ea-unlocked-head">
              <LockOpen size={20} color="#16a34a" strokeWidth={2.2} />
              <div>
                <h2 id="ea-modal-title">You are in ({pass.passNumber})</h2>
                <p>{pass.handle} · Early access download unlocked + 3 squad invites ready.</p>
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
                  onClick={() => setSelectedInstall(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="ea-cmd-box">
              <code className="mono">{currentInstall.command}</code>
              <button
                type="button"
                className="btn-dark"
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
                  <Sparkles size={14} />
                  <span>Your 3 squad invite links (skip the X step for friends)</span>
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
              Share on X to unlock CAPSLOCK now.
            </h2>
            <p className="ea-subtitle">
              Post once to unlock the native macOS/Windows/Linux download right away plus 3 squad invite links for your friends.
            </p>

            <div className="ea-mode-tabs" role="tablist" aria-label="Unlock method">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'share'}
                className="segmented-btn"
                data-active={mode === 'share'}
                onClick={() => {
                  setMode('share');
                  setError('');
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
                onClick={() => {
                  setMode('invite');
                  setError('');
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
                onClick={() => {
                  setMode('waitlist');
                  setError('');
                }}
              >
                <Mail size={13} />
                Waitlist
              </button>
            </div>

            {mode === 'share' && (
              <form className="ea-form" onSubmit={handleVerifyX}>
                <label className="ea-label" htmlFor="ea-tweet">
                  1. Edit &amp; post on X (no OAuth login required)
                </label>
                <textarea
                  id="ea-tweet"
                  className="ea-textarea"
                  rows={3}
                  value={tweetText}
                  onChange={(e) => setTweetText(e.target.value)}
                  maxLength={280}
                />
                <button type="button" className="btn-dark ea-full-btn" onClick={handleOpenXIntent}>
                  <span>Post on X</span>
                  <ArrowUpRight size={15} />
                </button>

                <label className="ea-label" htmlFor="ea-post-url" style={{ marginTop: 14 }}>
                  2. Paste your X post URL to verify &amp; unlock
                </label>
                <div className="ea-input-row">
                  <input
                    id="ea-post-url"
                    type="url"
                    className="ea-input"
                    placeholder="https://x.com/yourhandle/status/..."
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-dark" disabled={loading}>
                    {loading ? 'Checking...' : 'Unlock'}
                  </button>
                </div>
              </form>
            )}

            {mode === 'invite' && (
              <form className="ea-form" onSubmit={handleVerifyInvite}>
                <label className="ea-label" htmlFor="ea-invite-input">
                  Paste a friend&apos;s invite link or code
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
                  <button type="submit" className="btn-dark" disabled={loading}>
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
                      <button type="submit" className="btn-dark" disabled={loading}>
                        {loading ? 'Saving...' : 'Join'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {error && <p className="ea-error" role="alert">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}
