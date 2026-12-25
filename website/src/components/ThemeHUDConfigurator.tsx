import { useState } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { CAPSLOCK_THEMES, type CapslockTheme } from '../data/capslockData';

const OPACITY_PRESETS = [
  { id: 1.0, label: '100% Full' },
  { id: 0.85, label: '85% Balanced' },
  { id: 0.65, label: '65% Ghost' },
] as const;

export function ThemeHUDConfigurator() {
  const [theme, setTheme] = useState<CapslockTheme>(CAPSLOCK_THEMES[0]);
  const [opacityPreset, setOpacityPreset] = useState<number>(1.0);
  const [hudHovered, setHudHovered] = useState(false);

  // Apple vibrancy split: fade card surface strongly at 65% while keeping typography sharp; snap to 100% on hover.
  const effective = hudHovered ? 1.0 : opacityPreset;
  const surfaceAlpha = Math.max(0.46, Math.min(1.0, 0.46 + (effective - 0.65) * 1.54));
  const contentAlpha = Math.max(0.84, Math.min(1.0, 0.84 + (effective - 0.65) * 0.46));

  const chipStyle = (accentBorder: boolean) => ({
    background: theme.cardBg,
    borderColor: accentBorder ? theme.accentBorder : theme.border,
    opacity: contentAlpha,
    // Blend surface transparency cleanly via CSS mix while keeping sharp ink
    backgroundColor: theme.isLight
      ? `rgba(255, 255, 252, ${surfaceAlpha.toFixed(2)})`
      : theme.cardBg.replace(/[\d.]+\)$/, `${surfaceAlpha.toFixed(2)})`),
  });

  return (
    <div className="configurator-card">
      <div
        className="configurator-stage"
        onMouseEnter={() => setHudHovered(true)}
        onMouseLeave={() => setHudHovered(false)}
      >
        <img
          src="/images/ue5-neonalley.webp"
          alt="Unreal Engine 5 NeonAlley viewport behind the floating CAPSLOCK HUD"
          className="configurator-bg"
          width={1280}
          height={720}
          loading="lazy"
          decoding="async"
        />

        <div className="live-hud-stack" aria-label={`Floating HUD preview in ${theme.name} at ${Math.round(effective * 100)}% opacity`}>
          {/* 1. Ghost Run Delta Card */}
          <div className="live-hud-chip" style={chipStyle(true)}>
            <div className="hud-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span style={{ width: 7, height: 7, borderRadius: 999, background: theme.accent, flexShrink: 0 }} />
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: theme.primaryText, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Neon Dash · CAPSLOCK Live
                </span>
              </div>
              <span className="mono tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: theme.accent }}>
                -0.42s
              </span>
            </div>
            <div className="hud-row" style={{ marginTop: 4 }}>
              <span className="mono" style={{ fontSize: '0.7rem', color: theme.secondaryText }}>
                vs Maya Lin · <strong style={{ color: theme.primaryText }}>Rank #2</strong>
              </span>
              <span className="mono tabular" style={{ fontSize: '0.74rem', fontWeight: 700, color: theme.accent }}>
                1,420 pts
              </span>
            </div>
          </div>

          {/* 2. Compact Squad Voice Card */}
          <div className="live-hud-chip" style={chipStyle(false)}>
            <div className="hud-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Volume2 size={13} color={theme.accent} />
                <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 600, color: theme.primaryText }}>
                  Maya · Kai +5
                </span>
              </div>
              <span
                className="mono"
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: theme.accentFill,
                  color: theme.accent,
                }}
              >
                Mute
              </span>
            </div>
          </div>

          {/* 3. Live Working Agent Progress Card */}
          <div className="live-hud-chip" style={chipStyle(false)}>
            <div className="hud-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ width: 6, height: 6, borderRadius: 999, background: theme.accent }} />
                <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 600, color: theme.primaryText }}>
                  @you/gemini-ue
                </span>
              </div>
              <span className="mono tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: theme.accent }}>
                72%
              </span>
            </div>
            <div
              className="hud-progress-track"
              style={{ background: theme.isLight ? 'rgba(22,22,22,0.1)' : 'rgba(255,255,255,0.12)' }}
            >
              <div className="hud-progress-fill" style={{ background: theme.accent }} />
            </div>
            <div style={{ marginTop: 6, fontSize: '0.72rem', color: theme.secondaryText }}>
              Baking wet-asphalt Lumen reflection probes
            </div>
          </div>

          {/* 4. Surface Context Footer Pill */}
          <div className="live-hud-chip" style={chipStyle(false)}>
            <div className="hud-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={12} color={theme.accent} />
                <span className="mono" style={{ fontSize: '0.72rem', fontWeight: 700, color: theme.primaryText }}>
                  SPAWN
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: theme.accentFill,
                    color: theme.accent,
                  }}
                >
                  Voice
                </span>
                <span
                  className="mono tabular"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: theme.isLight ? 'rgba(22,22,22,0.08)' : 'rgba(255,255,255,0.09)',
                    color: theme.primaryText,
                  }}
                >
                  {Math.round(effective * 100)}%
                </span>
                <span className="mono" style={{ fontSize: '0.68rem', color: theme.secondaryText }}>
                  ^⇧Space
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="configurator-controls">
        <div className="swatch-group" role="radiogroup" aria-label="Choose CAPSLOCK theme">
          {CAPSLOCK_THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={theme.id === item.id}
              aria-label={item.name}
              title={item.name}
              className="swatch-btn"
              data-active={theme.id === item.id}
              style={{ background: item.swatch }}
              onClick={() => setTheme(item)}
            >
              <span className="swatch-dot" style={{ background: item.swatchSecondary }} aria-hidden="true" />
            </button>
          ))}
        </div>

        <div className="opacity-toggle" role="radiogroup" aria-label="HUD opacity preset">
          {OPACITY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={opacityPreset === preset.id}
              className="opacity-btn tabular"
              data-active={opacityPreset === preset.id}
              onClick={() => setOpacityPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <p className="carousel-caption" style={{ marginTop: 18 }}>
        <strong>Every theme, every opacity ({theme.name}).</strong> Per-game HUD presets fade the card surface cleanly at 65% while keeping scores, squad voice, and agent progress sharp. Hover snaps back to 100%.
      </p>
    </div>
  );
}
