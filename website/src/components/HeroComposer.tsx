import { useState, type FormEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { STARTER_COMMANDS, type StarterCommand } from '../data/capslockData';

interface HeroComposerProps {
  onNotify: (message: string) => void;
}

function resolveFreeformCommand(raw: string): StarterCommand {
  const q = raw.trim();
  const lower = q.toLowerCase();

  const exact = STARTER_COMMANDS.find((c) => c.label.toLowerCase() === lower);
  if (exact) return exact;

  if (lower.includes('gravity') || lower.includes('speed') || lower.includes('slider') || lower.includes('set ')) {
    return {
      id: 'custom-slider',
      label: q,
      audience: 'Vibecoders',
      tier: 'T2 LIVE SDK',
      latency: '4.6 ms',
      tokens: '0 tok',
      target: 'capslock-live.js · :4820',
      outcome: `Hot-patched "${q}" directly into the live viewport without restarting.`,
    };
  }
  if (lower.includes('watch') || lower.includes('ping me') || lower.includes('shader') || lower.includes('bake')) {
    return {
      id: 'custom-watch',
      label: q,
      audience: 'Game Devs',
      tier: 'T3 WATCHER',
      latency: '36 ms',
      tokens: '0 tok',
      target: 'LocalWatcherManager · $0',
      outcome: `Armed local Vision OCR watcher for "${q}" at $0/hr.`,
    };
  }
  if (lower.includes('undo') || lower.includes('rewind') || lower.includes('revert')) {
    return {
      id: 'custom-rewind',
      label: q,
      audience: 'Game Devs',
      tier: 'T0 REWIND',
      latency: '2.8 ms',
      tokens: '0 tok',
      target: 'ActionJournal',
      outcome: 'Rewound previous multi-step voice & agent mutations cleanly.',
    };
  }
  if (lower.includes('@') || lower.includes('claude') || lower.includes('gemini') || lower.includes('gpt') || lower.includes('ask ')) {
    return {
      id: 'custom-mesh',
      label: q,
      audience: 'Vibecoders',
      tier: 'T4 MESH [!]',
      latency: '135 ms',
      tokens: '~190 tok',
      target: 'Menubar Approval Gate',
      outcome: `Routed "${q}" through SafetyGate — awaiting 1-tap [!] approval.`,
    };
  }
  if (lower.includes('voice') || lower.includes('squad') || lower.includes('maya') || lower.includes('kai')) {
    return {
      id: 'custom-squad',
      label: q,
      audience: 'Gamers',
      tier: 'T0 GRAMMAR',
      latency: '11 ms',
      tokens: '0 tok',
      target: 'E2EE Squad Room',
      outcome: `Executed "${q}" over AES-256-GCM Squad Room with Neural AEC.`,
    };
  }

  return {
    id: 'custom-run',
    label: q,
    audience: 'Gamers',
    tier: 'T1 AX LIVE',
    latency: '5.2 ms',
    tokens: '0 tok',
    target: 'AXLiveCache · Local',
    outcome: `Matched "${q}" locally via Parakeet Ultra ANE + AXLiveCache (0 tokens).`,
  };
}

export function HeroComposer({ onNotify }: HeroComposerProps) {
  const [query, setQuery] = useState(STARTER_COMMANDS[0].label);
  const [activeCommand, setActiveCommand] = useState<StarterCommand>(STARTER_COMMANDS[0]);
  const [stageMode, setStageMode] = useState<'hardware' | 'ui'>('hardware');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      onNotify('Type a command or tap any starter chip below.');
      return;
    }
    const resolved = resolveFreeformCommand(cleaned);
    setActiveCommand(resolved);
    onNotify(`${resolved.tier} · ${resolved.latency} (${resolved.tokens})`);
  };

  const handleChipClick = (cmd: StarterCommand) => {
    setQuery(cmd.label);
    setActiveCommand(cmd);
  };

  return (
    <section id="top" className="hero">
      <div className="container">
        <h1 className="hero-title">One key for every game and agent.</h1>
        <p className="hero-subtitle">
          CAPSLOCK puts your games, E2EE squad voice, live sliders, and AI agents one tap away — without ever leaving your viewport.
        </p>

        <form className="composer-shell" onSubmit={handleSubmit} role="search" aria-label="Try a CAPSLOCK command">
          <button
            type="button"
            className="composer-keycap-btn"
            aria-label="Simulate Caps Lock key press"
            title="Press Caps Lock"
            onClick={() => {
              const nextIdx = (STARTER_COMMANDS.findIndex((c) => c.id === activeCommand.id) + 1) % STARTER_COMMANDS.length;
              handleChipClick(STARTER_COMMANDS[nextIdx]);
            }}
          >
            <span className="composer-keycap-dot" aria-hidden="true" />
            <ArrowUp size={16} strokeWidth={2.4} />
          </button>

          <input
            type="text"
            className="composer-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe what you want to launch, tune, or watch..."
            aria-label="CAPSLOCK command input"
            maxLength={140}
          />

          <button type="submit" className="composer-run-btn">
            Run it
          </button>
        </form>

        <div className="chip-cloud" role="group" aria-label="Example CAPSLOCK commands">
          {STARTER_COMMANDS.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              className="starter-chip"
              data-active={activeCommand.id === cmd.id}
              onClick={() => handleChipClick(cmd)}
            >
              {cmd.label}
            </button>
          ))}
        </div>

        <div className="command-trace-slot" aria-live="polite">
          <div className="command-trace-pill">
            <div className="command-trace-left">
              <span className="tier-badge">{activeCommand.tier}</span>
              <span className="command-trace-outcome">{activeCommand.outcome}</span>
            </div>
            <span className="command-trace-meta tabular">
              {activeCommand.latency} · {activeCommand.tokens}
            </span>
          </div>
        </div>

        <div className="hero-stage-wrap">
          <div className="hero-stage-card">
            <div className="hero-stage-switcher" role="tablist" aria-label="Hero showcase view">
              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'hardware'}
                className="segmented-btn"
                data-active={stageMode === 'hardware'}
                onClick={() => setStageMode('hardware')}
              >
                Physical Key
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'ui'}
                className="segmented-btn"
                data-active={stageMode === 'ui'}
                onClick={() => setStageMode('ui')}
              >
                Real macOS UI
              </button>
            </div>

            <div className="hero-stage-media" data-visible={stageMode === 'hardware'}>
              <img
                src="/images/hero-keycap.jpg"
                alt="Studio macro photograph of a fingertip poised above a matte-anthracite machined aluminum Caps Lock keycap with a glowing phosphor-green LED"
                width={1600}
                height={900}
                fetchPriority="high"
              />
            </div>

            <div className="hero-stage-media" data-visible={stageMode === 'ui'}>
              <div className="hero-stage-ui-frame">
                <img
                  src="/images/ui-play.png"
                  alt="CAPSLOCK native SwiftUI Play overlay showing Neon Dash, NeonAlley UE5, Helldivers 2, Hades II, and Balatro"
                  width={2160}
                  height={1376}
                />
              </div>
            </div>
          </div>

          <p className="stage-caption">
            Native Swift 6 on macOS + Rust core on Windows &amp; Linux. Local-first on <span className="mono">127.0.0.1:4820</span>.
          </p>
        </div>
      </div>
    </section>
  );
}
