import { ArrowDown } from 'lucide-react';
import { playClayUi } from '../utils/clayUiSound';

interface DownloadButtonProps {
  onClick?: () => void;
  label?: string;
  fullWidth?: boolean;
}

export function DownloadButton({ onClick, label = 'Download', fullWidth = false }: DownloadButtonProps) {
  return (
    <a
      href="#download"
      className="btn-early-access"
      data-full={fullWidth}
      onMouseEnter={() => playClayUi('hover')}
      onPointerDown={() => playClayUi('press')}
      onClick={() => {
        playClayUi('release');
        onClick?.();
      }}
    >
      {/* Base obsidian layer */}
      <span className="btn-ea-layer btn-ea-base">
        <span className="btn-ea-dot" aria-hidden="true" />
        <span>{label}</span>
        <ArrowDown size={14} strokeWidth={2.4} className="btn-ea-arrow" />
      </span>

      {/* Emil Kowalski clip-path dual-layer terminal-green sweep */}
      <span className="btn-ea-layer btn-ea-green" aria-hidden="true">
        <span className="btn-ea-dot btn-ea-dot-ink" />
        <span>{label}</span>
        <ArrowDown size={14} strokeWidth={2.4} className="btn-ea-arrow" />
      </span>
    </a>
  );
}
