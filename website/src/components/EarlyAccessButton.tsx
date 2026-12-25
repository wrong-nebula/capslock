import { ArrowRight, LockOpen } from 'lucide-react';
import { playClayUi } from '../utils/clayUiSound';
import type { EarlyAccessPass } from './EarlyAccessModal';

interface EarlyAccessButtonProps {
  onClick: () => void;
  earlyAccessPass?: EarlyAccessPass | null;
  label?: string;
  fullWidth?: boolean;
}

export function EarlyAccessButton({
  onClick,
  earlyAccessPass,
  label = 'Get Early Access',
  fullWidth = false,
}: EarlyAccessButtonProps) {
  const text = earlyAccessPass ? `Unlocked ${earlyAccessPass.passNumber}` : label;

  return (
    <button
      type="button"
      className="btn-early-access"
      data-full={fullWidth}
      data-unlocked={Boolean(earlyAccessPass)}
      onMouseEnter={() => playClayUi('hover')}
      onPointerDown={() => playClayUi('press')}
      onClick={() => {
        playClayUi('release');
        onClick();
      }}
    >
      {/* Base obsidian layer */}
      <span className="btn-ea-layer btn-ea-base">
        <span className="btn-ea-dot" aria-hidden="true" />
        {earlyAccessPass && <LockOpen size={14} strokeWidth={2.3} />}
        <span>{text}</span>
        {!earlyAccessPass && <ArrowRight size={14} strokeWidth={2.4} className="btn-ea-arrow" />}
      </span>

      {/* Emil Kowalski clip-path dual-layer terminal-green sweep */}
      <span className="btn-ea-layer btn-ea-green" aria-hidden="true">
        <span className="btn-ea-dot btn-ea-dot-ink" />
        {earlyAccessPass && <LockOpen size={14} strokeWidth={2.3} />}
        <span>{text}</span>
        {!earlyAccessPass && <ArrowRight size={14} strokeWidth={2.4} className="btn-ea-arrow" />}
      </span>
    </button>
  );
}
