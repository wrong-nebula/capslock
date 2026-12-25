// Canonical Clay two-contact tactile UI switch synthesis (zero external files, WebAudio only).

export type ClayUiCue = 'hover' | 'press' | 'release' | 'open' | 'select' | 'on' | 'crystal';

let audioCtx: AudioContext | null = null;
let switchImpulse: AudioBuffer | null = null;
let sfxEnabled = true;
let lastHoverAt = -1;

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

export function setSfxEnabled(next: boolean): void {
  sfxEnabled = next;
}

function getCtx(): AudioContext | null {
  if (!sfxEnabled || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx ??= new Ctor({ latencyHint: 'interactive' });
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getImpulse(ctx: AudioContext): AudioBuffer {
  if (switchImpulse && switchImpulse.sampleRate === ctx.sampleRate) return switchImpulse;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.036), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 2109;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    data[i] = white * Math.exp((-6 * i) / data.length);
  }
  switchImpulse = buf;
  return buf;
}

function contact(ctx: AudioContext, freq: number, level: number, delay = 0): void {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = getImpulse(ctx);
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 1.15;
  gain.gain.value = level;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  src.start(ctx.currentTime + delay);
}

function ping(
  ctx: AudioContext,
  fromHz: number,
  toHz: number,
  level: number,
  lengthSec: number,
  delay = 0
): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const t = ctx.currentTime + delay;
  osc.frequency.setValueAtTime(fromHz, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), t + lengthSec);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + lengthSec);
  osc.connect(amp).connect(ctx.destination);
  osc.onended = () => {
    osc.disconnect();
    amp.disconnect();
  };
  osc.start(t);
  osc.stop(t + lengthSec + 0.002);
}

export function playClayUi(cue: ClayUiCue): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    switch (cue) {
      case 'hover':
        if (t - lastHoverAt < 0.085) return;
        lastHoverAt = t;
        contact(ctx, 3500, 0.04);
        ping(ctx, 1450, 1210, 0.011, 0.024);
        break;
      case 'press':
        contact(ctx, 1840, 0.19);
        contact(ctx, 870, 0.12, 0.006);
        ping(ctx, 310, 110, 0.068, 0.052);
        ping(ctx, 1620, 990, 0.022, 0.025);
        break;
      case 'release':
        contact(ctx, 3380, 0.11);
        ping(ctx, 680, 410, 0.032, 0.04);
        break;
      case 'open':
        contact(ctx, 2900, 0.095);
        ping(ctx, 550, 730, 0.044, 0.074);
        ping(ctx, 905, 1015, 0.036, 0.092, 0.042);
        break;
      case 'select':
        contact(ctx, 2630, 0.14);
        ping(ctx, 662, 659, 0.054, 0.094);
        ping(ctx, 990, 987, 0.036, 0.128, 0.048);
        break;
      case 'on':
        ping(ctx, 825, 832, 0.058, 0.09);
        ping(ctx, 1248, 1240, 0.05, 0.125, 0.046);
        break;
      case 'crystal':
        contact(ctx, 5100, 0.16);
        contact(ctx, 2600, 0.11, 0.025);
        [988, 1319, 1661, 1976].forEach((hz, i) => {
          ping(ctx, hz, hz * 1.006, 0.072, 0.145, 0.03 * i);
          ping(ctx, hz * 2.01, hz * 2, 0.02, 0.1, 0.03 * i);
        });
        contact(ctx, 1410, 0.12, 0.142);
        ping(ctx, 473, 185, 0.055, 0.082, 0.142);
        break;
    }
  } catch {
    // Audio is progressive enhancement.
  }
}
