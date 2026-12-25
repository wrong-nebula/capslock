import type { FeedGameItem, GhostRow } from './registry';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashSlug(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type PreviewPreset =
  | 'runner'
  | 'flight'
  | 'automaton'
  | 'lantern'
  | 'prism'
  | 'jelly'
  | 'phosphor'
  | 'sanctuary';

function classifyPreviewPreset(game: FeedGameItem): PreviewPreset {
  const hay = `${game.slug} ${game.title} ${game.tagline}`.toLowerCase();
  if (hay.includes('neon') || hay.includes('dash') || hay.includes('runner')) return 'runner';
  if (hay.includes('flight') || hay.includes('slipstream') || hay.includes('swing')) return 'flight';
  if (hay.includes('neumann') || hay.includes('neuman') || hay.includes('machine') || hay.includes('life')) return 'automaton';
  if (hay.includes('lantern') || hay.includes('lunar') || hay.includes('indigo')) return 'lantern';
  if (hay.includes('prism') || hay.includes('garden') || hay.includes('crystal')) return 'prism';
  if (hay.includes('jelly') || hay.includes('ocean') || hay.includes('pelagia')) return 'jelly';
  if (hay.includes('phosphor') || hay.includes('crt') || hay.includes('wave')) return 'phosphor';
  return 'sanctuary';
}

function buildBackdropPalette(slug: string, sourceKind: string): {
  bg: string;
  accent: string;
  glow: string;
} {
  const h = hashSlug(slug);
  const palettes = [
    { bg: '#0c1512', accent: '#4ade80', glow: 'rgba(74, 222, 128, 0.28)' },
    { bg: '#0d1520', accent: '#38bdf8', glow: 'rgba(56, 189, 248, 0.28)' },
    { bg: '#161124', accent: '#a78bfa', glow: 'rgba(167, 139, 250, 0.28)' },
    { bg: '#1c140c', accent: '#f5a623', glow: 'rgba(245, 166, 35, 0.26)' },
    { bg: '#0d191a', accent: '#2dd4bf', glow: 'rgba(45, 212, 191, 0.26)' },
  ];
  return sourceKind === 'bundle' ? palettes[0] : palettes[h % palettes.length];
}

function formatReadableDate(isoDay: string): string {
  const parts = isoDay.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDay;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[(parts[1] - 1) % 12] || '';
  return `${month} ${parts[2]}`;
}

function sourceLabel(game: FeedGameItem): string {
  if (game.sourceKind === 'clay') return 'Clay';
  if (game.sourceKind === 'bundle') return 'Hosted';
  if (game.platform === 'itch') return 'itch.io';
  if (game.platform === 'swingverse') return 'WebGL';
  return 'Web';
}

/**
 * Renders the visual media stack for a game tile or modal hero:
 * 1) Lightweight 24fps IntersectionObserver-gated live gameplay canvas (always ready, 0ms instant frame 0)
 * 2) Optional looping MP4 preview (when Clay previewSpec provides one)
 * 3) Optional real WebP/JPG cover image on top; if it loads cleanly it hides the canvas overhead,
 *    and if it 404s it removes itself so the live gameplay canvas shines seamlessly underneath.
 */
function renderGamePreviewStack(game: FeedGameItem, highPriority = false): string {
  const preset = classifyPreviewPreset(game);
  const seed = hashSlug(game.slug);

  const canvasTag = `<canvas class="live-preview-canvas" width="384" height="240" data-preset="${preset}" data-seed="${seed}" aria-hidden="true"></canvas>`;

  const videoTag = game.previewVideoUrl
    ? `<video class="cover-media cover-video" src="${escapeHtml(game.previewVideoUrl)}" muted loop playsinline preload="metadata" aria-hidden="true"></video>`
    : '';

  const imgTag = game.thumbnailUrl
    ? `<img src="${escapeHtml(game.thumbnailUrl)}" alt="${escapeHtml(game.title)}" class="cover-media cover-img" ${
        highPriority ? 'fetchpriority="high"' : 'loading="lazy"'
      } decoding="async" onload="this.parentElement&&this.parentElement.setAttribute('data-has-photo','1')" onerror="this.remove()" />`
    : '';

  return `${canvasTag}${videoTag}${imgTag}`;
}

/**
 * Shared 24fps IntersectionObserver-gated gameplay preview engine (inspired by Clay Studio's ExperiencePreview).
 * - Single shared requestAnimationFrame loop across all visible canvases (< 1.2ms/frame total)
 * - Auto-pauses off-screen canvases & videos via IntersectionObserver
 * - Auto-pauses when document.hidden is true
 * - Skips animation when a real static cover image loaded on top (0 wasted GPU/CPU!)
 * - Renders crisp frame 0 statically under prefers-reduced-motion: reduce
 */
const LIVE_PREVIEW_ENGINE_JS = `
(function initCapslockPreviews() {
  const canvases = Array.from(document.querySelectorAll('.live-preview-canvas'));
  const videos = Array.from(document.querySelectorAll('.cover-video'));
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drawRunner(ctx, w, h, t, seed) {
    ctx.fillStyle = '#090d11';
    ctx.fillRect(0, 0, w, h);
    const scroll = (t * 145) % 36;
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.08)';
    ctx.lineWidth = 1;
    for (let x = -scroll; x < w; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    const ground = h * 0.74;
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(w, ground); ctx.stroke();

    // Incoming obstacles
    const obsPhase = (t * 1.15 + (seed % 7) * 0.13) % 1;
    const ox1 = w - obsPhase * (w + 90);
    const ox2 = w - ((obsPhase + 0.52) % 1) * (w + 90);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(ox1, ground - 26, 16, 26);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(ox2, ground - 20, 14, 20);

    // Player & Rival ghost jump arcs over obstacles
    const px = w * 0.25;
    const dist1 = Math.abs(ox1 - px);
    const dist2 = Math.abs(ox2 - px);
    const near = Math.min(dist1, dist2);
    const jump = near < 58 ? Math.sin((1 - near / 58) * Math.PI) * 58 : 0;

    // Rival ghost (dashed cyan trail)
    const gx = px + 24 + Math.sin(t * 1.6) * 8;
    const gJump = Math.abs(ox1 - gx) < 58 ? Math.sin((1 - Math.abs(ox1 - gx) / 58) * Math.PI) * 54 : 0;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx, ground - 22 - gJump, 20, 22);
    ctx.setLineDash([]);

    // Player neon cube + trail
    ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
    ctx.fillRect(px - 22, ground - 18 - jump * 0.7, 18, 18);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px, ground - 22 - jump, 22, 22);

    // Mini HUD split pill
    ctx.fillStyle = 'rgba(12, 16, 20, 0.8)';
    ctx.fillRect(w - 114, 14, 100, 22);
    ctx.fillStyle = '#4ade80';
    ctx.font = '600 10px ui-monospace, Menlo, monospace';
    ctx.fillText('-0.42s GHOST', w - 104, 28);
  }

  function drawFlight(ctx, w, h, t, seed) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0a1426');
    grad.addColorStop(0.52, '#1e2745');
    grad.addColorStop(0.55, '#0b111a');
    grad.addColorStop(1, '#070a0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const hy = h * 0.52 + Math.sin(t * 0.9) * 6;
    const bank = Math.sin(t * 0.8 + seed) * 14;

    // Perspective terrain grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 16, hy);
      ctx.lineTo(w / 2 + i * 95 + bank * 2, h);
      ctx.stroke();
    }
    for (let r = 0; r < 6; r++) {
      const p = ((r / 6) + (t * 0.45) % (1 / 6));
      const y = hy + p * p * (h - hy);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Glowing sky rings flying toward camera
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.38 + i * 0.33) % 1;
      const rad = 10 + p * p * 82;
      const rx = w * 0.5 + Math.sin(i * 2.1 + seed) * (1 - p) * 70 - bank * p;
      const ry = hy - 14 + Math.cos(i * 1.4) * 16;
      ctx.strokeStyle = 'rgba(74, 222, 128, ' + (0.15 + p * 0.75).toFixed(2) + ')';
      ctx.lineWidth = 1.5 + p * 1.8;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pitch HUD reticle
    ctx.strokeStyle = 'rgba(244, 246, 248, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 28, hy); ctx.lineTo(w / 2 - 10, hy);
    ctx.moveTo(w / 2 + 10, hy); ctx.lineTo(w / 2 + 28, hy);
    ctx.stroke();
  }

  function drawAutomaton(ctx, w, h, t, seed) {
    ctx.fillStyle = '#090d11';
    ctx.fillRect(0, 0, w, h);
    const cols = 24, rows = 15;
    const cw = w / cols, ch = h / rows;
    const step = Math.floor(t * 4.5);
    const accent = (seed % 2 === 0) ? [74, 222, 128] : [56, 189, 248];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dx = x - cols / 2, dy = y - rows / 2;
        const ring = Math.hypot(dx, dy);
        const wave = Math.sin(ring * 0.9 - t * 2.6 + (seed % 5)) + Math.cos((x ^ y) * 0.45 + step * 0.35);
        if (wave > 0.45) {
          const alpha = Math.min(0.95, (wave - 0.35) * 0.72);
          ctx.fillStyle = 'rgba(' + accent[0] + ',' + accent[1] + ',' + accent[2] + ',' + alpha.toFixed(2) + ')';
          ctx.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 4);
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
          ctx.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 4);
        }
      }
    }
  }

  function drawLantern(ctx, w, h, t, seed) {
    const isLunar = (seed % 2 === 1);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, isLunar ? '#0b1024' : '#120d26');
    g.addColorStop(1, '#08090f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle rain streaks
    ctx.strokeStyle = 'rgba(180, 200, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      const rx = ((i * 53 + seed * 7) % w);
      const ry = ((i * 37 + t * 140) % (h + 24)) - 24;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 14); ctx.stroke();
    }

    // Floating glowing paper lanterns
    for (let i = 0; i < 7; i++) {
      const lx = ((i * 61 + (seed % 40) + Math.sin(t * 0.7 + i) * 14) % (w - 40)) + 20;
      const ly = h - (((t * (14 + (i % 3) * 5) + i * 42) % (h + 60)) - 20);
      const r = 10 + (i % 3) * 5;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, r * 3.4);
      glow.addColorStop(0, isLunar ? 'rgba(250, 224, 150, 0.85)' : 'rgba(255, 168, 92, 0.85)');
      glow.addColorStop(0.45, isLunar ? 'rgba(167, 139, 250, 0.28)' : 'rgba(244, 114, 182, 0.25)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, r * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath(); ctx.roundRect(lx - r * 0.55, ly - r * 0.75, r * 1.1, r * 1.5, 4); ctx.fill();
    }
  }

  function drawPrism(ctx, w, h, t, seed) {
    ctx.fillStyle = '#090b12';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.5;
    const cols = ['#4ade80', '#38bdf8', '#a78bfa', '#f472b6', '#fbbf24'];
    ctx.globalCompositeOperation = 'screen';
    cols.forEach((col, i) => {
      const a = t * 0.55 + i * 0.34 + (seed % 3);
      const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * 200, cy + Math.sin(a) * 140);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 10 - i;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 210, cy + Math.sin(a) * 150);
      ctx.stroke();
    });
    ctx.globalCompositeOperation = 'source-over';
    // Rotating crystal diamond
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.45);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = i % 2 === 0 ? 48 : 34;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawJelly(ctx, w, h, t, seed) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#061522');
    g.addColorStop(1, '#040912');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5 + Math.sin(t * 0.7 + seed) * 26;
    const cy = h * 0.42 + Math.cos(t * 1.1) * 12;
    const pulse = 1 + Math.sin(t * 2.4) * 0.12;

    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 90);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.48)');
    glow.addColorStop(0.55, 'rgba(167, 139, 250, 0.18)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 90, 0, Math.PI * 2); ctx.fill();

    // Flowing tendrils
    for (let i = -3; i <= 3; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.65)' : 'rgba(167, 139, 250, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + i * 7, cy + 8);
      for (let s = 1; s <= 7; s++) {
        const tx = cx + i * 7 + Math.sin(t * 2.6 + s * 0.7 + i) * (5 + s * 1.8);
        const ty = cy + 8 + s * 13;
        ctx.lineTo(tx, ty);
      }
      ctx.stroke();
    }

    // Translucent bell
    ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 * pulse, 24 / pulse, 0, Math.PI, Math.PI * 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function drawPhosphor(ctx, w, h, t, seed) {
    ctx.fillStyle = '#070d0a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 24; y < h; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = '#4ade80';
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const n = x / w;
      const y = h * 0.5 +
        Math.sin(n * 11 + t * 3.1 + seed) * 34 +
        Math.sin(n * 23 - t * 2.2) * 16;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function drawSanctuary(ctx, w, h, t, seed) {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.38, 12, w * 0.5, h * 0.5, w * 0.65);
    g.addColorStop(0, '#18202c');
    g.addColorStop(1, '#080a0e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Orbiting silver architectural rings & wireframe cube
    const cx = w * 0.5, cy = h * 0.48;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (0.28 + i * 0.14) + i + seed);
      ctx.strokeRect(-42 - i * 16, -42 - i * 16, 84 + i * 32, 84 + i * 32);
      ctx.restore();
    }
    const orbX = cx + Math.cos(t * 1.4) * 56;
    const orbY = cy + Math.sin(t * 1.4) * 28;
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(orbX, orbY, 5, 0, Math.PI * 2); ctx.fill();
  }

  function drawFrame(canvas, t) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const preset = canvas.getAttribute('data-preset') || 'sanctuary';
    const seed = Number(canvas.getAttribute('data-seed')) || 1;
    const w = canvas.width, h = canvas.height;
    if (preset === 'runner') drawRunner(ctx, w, h, t, seed);
    else if (preset === 'flight') drawFlight(ctx, w, h, t, seed);
    else if (preset === 'automaton') drawAutomaton(ctx, w, h, t, seed);
    else if (preset === 'lantern') drawLantern(ctx, w, h, t, seed);
    else if (preset === 'prism') drawPrism(ctx, w, h, t, seed);
    else if (preset === 'jelly') drawJelly(ctx, w, h, t, seed);
    else if (preset === 'phosphor') drawPhosphor(ctx, w, h, t, seed);
    else drawSanctuary(ctx, w, h, t, seed);
  }

  // Paint frame 0 immediately so every tile has instant visual content with 0 layout shift
  canvases.forEach((c) => drawFrame(c, 0.4));
  if (reduced) return;

  const visibleSet = new Set();
  let rafId = 0;
  let lastTs = 0;

  function tick(ts) {
    rafId = 0;
    if (document.hidden || visibleSet.size === 0) return;
    if (ts - lastTs >= 42) {
      lastTs = ts;
      const t = ts * 0.001;
      visibleSet.forEach((c) => {
        if (c.parentElement && c.parentElement.getAttribute('data-has-photo') === '1') return;
        drawFrame(c, t);
      });
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function ensureRunning() {
    if (!rafId && !document.hidden && visibleSet.size > 0) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        if (el.tagName === 'VIDEO') {
          if (entry.isIntersecting) { el.play().catch(() => {}); }
          else { el.pause(); }
        } else {
          if (entry.isIntersecting) visibleSet.add(el);
          else visibleSet.delete(el);
        }
      });
      ensureRunning();
    }, { rootMargin: '120px', threshold: 0.04 });

    canvases.forEach((c) => io.observe(c));
    videos.forEach((v) => io.observe(v));
  } else {
    canvases.forEach((c) => visibleSet.add(c));
    ensureRunning();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) ensureRunning();
  });
})();
`;

const SHARED_BASE_CSS = `
  :root {
    color-scheme: dark;
    --bg: #0b0d10;
    --surface: #13161b;
    --surface-raised: #191d24;
    --border: rgba(255, 255, 255, 0.10);
    --border-strong: rgba(255, 255, 255, 0.18);
    --ink: #f4f6f8;
    --ink-secondary: #a4aebc;
    --ink-muted: #7b8696;
    --accent: #4ade80;
    --accent-ink: #04190c;
    --accent-fill: rgba(74, 222, 128, 0.14);
    --accent-border: rgba(74, 222, 128, 0.42);
    --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
    --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html { background: var(--bg); }
  body {
    margin: 0;
    min-height: 100vh;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  ::selection { background: rgba(74, 222, 128, 0.28); color: #ffffff; }
  input, button, a { caret-color: var(--accent); }
  :focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .tabular { font-variant-numeric: tabular-nums; }
  .live-preview-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
  }
  .cover-media {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 320ms var(--ease-out);
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export function renderGamesDirectoryHtml(games: FeedGameItem[], today: string): string {
  const readableDay = formatReadableDate(today);

  const featured =
    games.find((g) => g.slug === 'swingverse') ||
    games.find((g) => g.thumbnailUrl && g.sourceKind !== 'clay') ||
    games[0] ||
    null;

  const restGames = featured ? games.filter((g) => g.slug !== featured.slug) : games;

  const clayCount = games.filter((g) => g.sourceKind === 'clay').length;
  const itchCount = games.filter((g) => g.platform === 'itch').length;
  const webCount = games.filter((g) => g.sourceKind === 'url' && g.platform !== 'itch').length;
  const liveCount = games.filter((g) => g.hasLiveControls).length;
  const hostedCount = games.filter((g) => g.sourceKind === 'bundle').length;

  const featuredHtml = featured
    ? `
    <section class="spotlight" data-source="${escapeHtml(featured.sourceKind)}" data-platform="${escapeHtml(featured.platform)}" data-live="${featured.hasLiveControls ? '1' : '0'}" data-search="${escapeHtml(`${featured.title} ${featured.tagline} ${featured.authorHandle} ${featured.tags.join(' ')}`.toLowerCase())}">
      <a href="${escapeHtml(featured.playPageUrl)}" class="spotlight-media" aria-label="Open ${escapeHtml(featured.title)}">
        ${renderGamePreviewStack(featured, true)}
        <div class="spotlight-scrim" aria-hidden="true"></div>
      </a>
      <div class="spotlight-body">
        <div class="meta-row">
          <span class="tag tag-accent">Featured</span>
          <span class="tag">${escapeHtml(sourceLabel(featured))}</span>
          ${featured.hasDailySeed ? `<span class="tag tabular">Daily seed · ${escapeHtml(readableDay)}</span>` : ''}
        </div>
        <h2 class="spotlight-title">
          <a href="${escapeHtml(featured.playPageUrl)}">${escapeHtml(featured.title)}</a>
        </h2>
        <p class="spotlight-desc">${escapeHtml(featured.tagline)}</p>
        <div class="spotlight-actions">
          <a class="btn btn-primary" href="${escapeHtml(featured.portalUri)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
            <span>Open in CAPSLOCK</span>
          </a>
          <a class="btn btn-secondary" href="${escapeHtml(featured.playPageUrl)}">View game page</a>
          <a class="btn btn-ghost" href="${escapeHtml(featured.remixUrl)}" target="_blank" rel="noopener">Remix in Clay</a>
        </div>
      </div>
    </section>`
    : '';

  const cardsHtml = restGames
    .map((g) => {
      const searchBlob = `${g.title} ${g.tagline} ${g.authorHandle} ${g.platform} ${g.tags.join(' ')}`.toLowerCase();
      return `
      <article class="card" data-source="${escapeHtml(g.sourceKind)}" data-platform="${escapeHtml(g.platform)}" data-live="${g.hasLiveControls ? '1' : '0'}" data-search="${escapeHtml(searchBlob)}">
        <a href="${escapeHtml(g.playPageUrl)}" class="card-hit">
          <div class="card-media">
            ${renderGamePreviewStack(g, false)}
            <div class="card-media-badges">
              <span class="media-pill">${escapeHtml(sourceLabel(g))}</span>
              ${g.hasLiveControls ? '<span class="media-pill media-pill-live">Live sliders</span>' : ''}
            </div>
          </div>
          <div class="card-body">
            <h3 class="card-title">${escapeHtml(g.title)}</h3>
            <p class="card-tagline">${escapeHtml(g.tagline)}</p>
          </div>
        </a>
        <div class="card-foot">
          <span class="card-author">@${escapeHtml(g.authorHandle)}</span>
          <div class="card-foot-links">
            <a href="${escapeHtml(g.playPageUrl)}" class="text-link text-link-primary">Play</a>
            <a href="${escapeHtml(g.remixUrl)}" class="text-link" target="_blank" rel="noopener">Remix</a>
          </div>
        </div>
      </article>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Play · CAPSLOCK Games</title>
  <meta name="description" content="Launch web and Clay games in a native CAPSLOCK window with live sliders, daily ghost splits, and one-click remixing." />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    ${SHARED_BASE_CSS}
    .page-shell { max-width: 1120px; margin: 0 auto; padding: 0 24px 80px; }

    .topbar {
      position: sticky; top: 0; z-index: 30;
      margin: 0 -24px; padding: 14px 24px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      background: rgba(11, 13, 16, 0.78);
      backdrop-filter: blur(20px) saturate(150%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px;
      color: var(--ink); text-decoration: none; font-weight: 700; font-size: 0.95rem; letter-spacing: -0.02em;
    }
    .brand-led {
      width: 8px; height: 8px; border-radius: 999px; background: var(--accent);
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.65);
    }
    .nav-links { display: flex; align-items: center; gap: 18px; font-size: 0.86rem; font-weight: 600; }
    .nav-links a { color: var(--ink-secondary); text-decoration: none; transition: color 150ms ease; }
    .nav-cta {
      height: 34px; padding: 0 14px; border-radius: 999px;
      display: inline-flex; align-items: center;
      background: rgba(255, 255, 255, 0.08); color: var(--ink) !important;
      border: 1px solid var(--border);
      transition: background-color 150ms ease, transform 120ms var(--ease-out);
    }
    .nav-cta:active { transform: scale(0.97); }
    @media (hover: hover) and (pointer: fine) {
      .nav-links a:hover { color: var(--ink); }
      .nav-cta:hover { background: rgba(255, 255, 255, 0.14); }
    }

    .hero { padding: 44px 0 28px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 20px; }
    .hero h1 {
      margin: 0 0 8px;
      font-size: clamp(2rem, 3.6vw, 2.75rem);
      font-weight: 700;
      line-height: 1.08;
      letter-spacing: -0.03em;
      text-wrap: balance;
    }
    .hero-lead {
      margin: 0; max-width: 58ch; font-size: 0.98rem; line-height: 1.55; color: var(--ink-secondary);
    }

    .spotlight {
      margin-bottom: 28px;
      display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
      border-radius: 16px; overflow: hidden;
      background: var(--surface); border: 1px solid var(--border);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.42);
    }
    .spotlight-media {
      position: relative; aspect-ratio: 16 / 10; background: #090b0e; overflow: hidden; display: block;
    }
    .spotlight-scrim {
      position: absolute; inset: 0;
      background: linear-gradient(90deg, rgba(19, 22, 27, 0) 65%, rgba(19, 22, 27, 0.85) 100%);
      pointer-events: none;
    }
    .spotlight-body {
      padding: 28px 28px 26px; display: flex; flex-direction: column; justify-content: center;
    }
    .meta-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .tag {
      display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 999px;
      font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600;
      background: rgba(255, 255, 255, 0.06); color: var(--ink-secondary);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .tag-accent {
      background: var(--accent-fill); color: var(--accent); border-color: var(--accent-border);
    }
    .spotlight-title { margin: 0 0 8px; font-size: 1.65rem; font-weight: 700; letter-spacing: -0.025em; line-height: 1.15; }
    .spotlight-title a { color: var(--ink); text-decoration: none; }
    .spotlight-desc { margin: 0 0 22px; color: var(--ink-secondary); font-size: 0.92rem; line-height: 1.55; }
    .spotlight-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      height: 40px; padding: 0 16px; border-radius: 999px; text-decoration: none;
      font-size: 0.86rem; font-weight: 700; cursor: pointer; font-family: inherit;
      transition: transform 120ms var(--ease-out), background-color 150ms ease, border-color 150ms ease;
    }
    .btn:active { transform: scale(0.97); }
    .btn-primary { background: var(--accent); color: var(--accent-ink); border: 0; }
    .btn-secondary { background: rgba(255, 255, 255, 0.09); color: var(--ink); border: 1px solid var(--border); }
    .btn-ghost { background: transparent; color: var(--ink-secondary); border: 1px solid var(--border); }
    @media (hover: hover) and (pointer: fine) {
      .btn-primary:hover { background: #60e893; }
      .btn-secondary:hover { background: rgba(255, 255, 255, 0.14); border-color: var(--border-strong); }
      .btn-ghost:hover { color: var(--ink); border-color: var(--border-strong); }
      .spotlight:hover .cover-media { transform: scale(1.03); }
    }

    .controls-row {
      margin-bottom: 20px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
    }
    .controls-right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .search-box {
      position: relative; display: inline-flex; align-items: center;
    }
    .search-input {
      width: 220px; height: 34px; padding: 0 12px 0 32px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      font-family: var(--font-sans); font-size: 0.84rem;
      transition: border-color 140ms ease, width 180ms var(--ease-out);
    }
    .search-input::placeholder { color: var(--ink-muted); }
    .search-input:focus { outline: none; border-color: var(--accent-border); width: 260px; }
    .search-icon {
      position: absolute; left: 11px; color: var(--ink-muted); pointer-events: none;
    }
    @media (max-width: 640px) {
      .search-input, .search-input:focus { width: 100%; font-size: 16px; height: 38px; }
      .search-box, .controls-right { width: 100%; }
    }
    .filters { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      height: 34px; padding: 0 13px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border); background: rgba(255, 255, 255, 0.03);
      color: var(--ink-secondary); font-family: var(--font-sans); font-size: 0.82rem; font-weight: 600;
      transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 120ms var(--ease-out);
    }
    .chip:active { transform: scale(0.97); }
    .chip[data-active="1"] {
      background: var(--accent-fill); border-color: var(--accent-border); color: var(--accent);
    }
    @media (hover: hover) and (pointer: fine) {
      .chip:hover:not([data-active="1"]) { color: var(--ink); border-color: var(--border-strong); }
    }

    .submit-toggle {
      height: 34px; padding: 0 14px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      font-family: var(--font-sans); font-size: 0.82rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 6px;
      transition: border-color 140ms ease, transform 120ms var(--ease-out);
    }
    .submit-toggle:active { transform: scale(0.97); }
    @media (hover: hover) and (pointer: fine) {
      .submit-toggle:hover { border-color: var(--accent-border); }
    }

    .submit-panel {
      margin-bottom: 24px; padding: 16px 18px; border-radius: 14px;
      background: var(--surface); border: 1px solid var(--border);
    }
    .submit-panel[hidden] { display: none; }
    .submit-label {
      display: block; font-size: 0.84rem; font-weight: 700; margin-bottom: 8px; color: var(--ink);
    }
    .submit-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .submit-input {
      flex: 1; min-width: 220px; height: 42px; padding: 0 14px; border-radius: 10px;
      border: 1px solid var(--border); background: #0a0c0f; color: var(--ink);
      font-size: 16px; font-family: inherit;
    }
    .submit-input::placeholder { color: var(--ink-muted); }
    .submit-input:focus { outline: none; border-color: var(--accent-border); }
    .submit-help { margin: 8px 0 0; font-size: 0.78rem; color: var(--ink-muted); }
    .submit-status { margin: 10px 0 0; font-size: 0.82rem; font-weight: 600; }
    .submit-status:empty { display: none; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(276px, 1fr)); gap: 16px; }
    .card {
      border-radius: 14px; overflow: hidden; background: var(--surface);
      border: 1px solid var(--border); display: flex; flex-direction: column;
      content-visibility: auto;
      contain-intrinsic-size: 276px 290px;
      transition: border-color 160ms ease, transform 180ms var(--ease-out);
    }
    .card-hit { text-decoration: none; color: inherit; display: flex; flex-direction: column; flex: 1; }
    .card-media {
      position: relative; aspect-ratio: 16 / 10; background: #090b0e; overflow: hidden;
    }
    .card-media-badges {
      position: absolute; top: 10px; left: 10px; z-index: 2;
      display: flex; gap: 6px;
    }
    .media-pill {
      height: 22px; padding: 0 8px; border-radius: 999px;
      display: inline-flex; align-items: center;
      font-family: var(--font-mono); font-size: 0.68rem; font-weight: 600;
      background: rgba(11, 13, 16, 0.72); color: var(--ink);
      border: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(8px);
    }
    .media-pill-live { color: var(--accent); border-color: rgba(74, 222, 128, 0.4); }
    .card-body { padding: 14px 16px 10px; flex: 1; }
    .card-title {
      margin: 0 0 4px; font-size: 1rem; font-weight: 700; letter-spacing: -0.015em; line-height: 1.3;
      color: var(--ink);
    }
    .card-tagline {
      margin: 0; font-size: 0.84rem; line-height: 1.48; color: var(--ink-secondary);
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .card-foot {
      padding: 10px 16px 13px; border-top: 1px solid rgba(255, 255, 255, 0.05);
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 0.8rem;
    }
    .card-author { color: var(--ink-muted); font-family: var(--font-mono); font-size: 0.74rem; }
    .card-foot-links { display: flex; align-items: center; gap: 12px; }
    .text-link { color: var(--ink-secondary); text-decoration: none; font-weight: 600; transition: color 140ms ease; }
    .text-link-primary { color: var(--accent); }
    @media (hover: hover) and (pointer: fine) {
      .card:hover { border-color: var(--border-strong); transform: translateY(-2px); }
      .card:hover .cover-media { transform: scale(1.03); }
      .text-link:hover { color: var(--ink); }
      .text-link-primary:hover { color: #7ef2a9; }
    }

    .empty-state {
      padding: 44px 20px; text-align: center; border-radius: 14px;
      background: var(--surface); border: 1px solid var(--border);
    }
    .empty-state[hidden] { display: none; }
    .empty-state p { margin: 0 0 14px; color: var(--ink-secondary); }

    @media (max-width: 820px) {
      .spotlight { grid-template-columns: 1fr; }
      .spotlight-scrim { background: linear-gradient(180deg, rgba(19, 22, 27, 0) 55%, rgba(19, 22, 27, 0.92) 100%); }
      .spotlight-body { padding: 20px; }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    <header class="topbar">
      <a class="brand" href="/">
        <span class="brand-led" aria-hidden="true"></span>
        <span>CAPSLOCK</span>
      </a>
      <nav class="nav-links" aria-label="CAPSLOCK Play navigation">
        <a href="/">Overview</a>
        <a href="https://clay.now" target="_blank" rel="noopener">Build on Clay</a>
        <a href="/#download" class="nav-cta">Get the app</a>
      </nav>
    </header>

    <section class="hero">
      <div>
        <h1>Play right now.</h1>
        <p class="hero-lead">Launch any web or Clay game in a clean native window with live physics sliders, daily ghost splits, and one-click remixing.</p>
      </div>
    </section>

    ${featuredHtml}

    <div class="controls-row">
      <div class="filters" role="group" aria-label="Filter games">
        <button type="button" class="chip" data-filter="all" data-active="1">All (${games.length})</button>
        <button type="button" class="chip" data-filter="itch" data-active="0">itch.io (${itchCount})</button>
        <button type="button" class="chip" data-filter="web" data-active="0">Web (${webCount})</button>
        <button type="button" class="chip" data-filter="clay" data-active="0">Clay (${clayCount})</button>
        <button type="button" class="chip" data-filter="live" data-active="0">Live sliders (${liveCount})</button>
        ${hostedCount > 0 ? `<button type="button" class="chip" data-filter="bundle" data-active="0">Hosted (${hostedCount})</button>` : ''}
      </div>
      <div class="controls-right">
        <label class="search-box" aria-label="Search games">
          <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="game-search" class="search-input" type="search" placeholder="Search ${games.length} games..." autocomplete="off" />
        </label>
        <button type="button" class="submit-toggle" id="toggle-submit" aria-expanded="false" aria-controls="submit-panel">
          <span>+ Add a game</span>
        </button>
      </div>
    </div>

    <form class="submit-panel" id="submit-panel" hidden>
      <label class="submit-label" for="publish-url">Add a game by URL</label>
      <div class="submit-row">
        <input
          id="publish-url"
          class="submit-input"
          type="url"
          required
          placeholder="https://swingverse.app or https://clay.now/?exp=flight_game"
        />
        <button type="submit" class="btn btn-primary" id="publish-btn">Add game</button>
      </div>
      <p class="submit-help">Free, instant listing. Reads OpenGraph art automatically and upgrades to Live Sliders if a capslock.json manifest is present.</p>
      <p class="submit-status" id="publish-msg" role="status" aria-live="polite"></p>
    </form>

    <section class="grid" id="games-grid">
      ${cardsHtml}
    </section>

    <div class="empty-state" id="empty-state" hidden>
      <p>No games match this filter yet.</p>
      <button type="button" class="btn btn-secondary" id="reset-filter">Show all games</button>
    </div>
  </div>

  <script>
    ${LIVE_PREVIEW_ENGINE_JS}

    const chips = Array.from(document.querySelectorAll('.chip'));
    const cards = Array.from(document.querySelectorAll('.card'));
    const spotlight = document.querySelector('.spotlight');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('game-search');
    let activeFilter = 'all';

    function applyFilter(filter) {
      activeFilter = filter;
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
      chips.forEach((c) => c.setAttribute('data-active', c.getAttribute('data-filter') === filter ? '1' : '0'));
      let visibleCount = 0;

      const matches = (el) => {
        if (!el) return false;
        const src = el.getAttribute('data-source') || '';
        const plat = el.getAttribute('data-platform') || '';
        const live = el.getAttribute('data-live') === '1';
        const hay = el.getAttribute('data-search') || '';
        if (q && !hay.includes(q)) return false;
        if (filter === 'all') return true;
        if (filter === 'live') return live;
        if (filter === 'itch') return plat === 'itch';
        if (filter === 'web') return src === 'url' && plat !== 'itch';
        return src === filter;
      };

      if (spotlight) {
        const showSpot = matches(spotlight);
        spotlight.style.display = showSpot ? '' : 'none';
        if (showSpot) visibleCount++;
      }

      cards.forEach((card) => {
        const show = matches(card);
        card.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      });

      if (emptyState) emptyState.hidden = visibleCount > 0;
    }

    chips.forEach((btn) => {
      btn.addEventListener('click', () => applyFilter(btn.getAttribute('data-filter') || 'all'));
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => applyFilter(activeFilter));
    }

    const resetBtn = document.getElementById('reset-filter');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        applyFilter('all');
      });
    }

    const toggleBtn = document.getElementById('toggle-submit');
    const panel = document.getElementById('submit-panel');
    const urlInput = document.getElementById('publish-url');
    if (toggleBtn && panel) {
      toggleBtn.addEventListener('click', () => {
        const nextOpen = panel.hidden;
        panel.hidden = !nextOpen;
        toggleBtn.setAttribute('aria-expanded', String(nextOpen));
        if (nextOpen && urlInput) urlInput.focus();
      });
    }

    const msg = document.getElementById('publish-msg');
    const submitBtn = document.getElementById('publish-btn');
    if (panel) {
      panel.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!urlInput || !submitBtn || !msg) return;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Adding...';
        msg.style.color = '#a4aebc';
        msg.textContent = 'Reading game metadata...';
        try {
          const res = await fetch('/api/v1/publish/url', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ url: urlInput.value.trim(), visibility: 'public' }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            msg.style.color = '#f87171';
            msg.textContent = data.error || 'Check the URL and try again.';
          } else {
            msg.style.color = '#4ade80';
            msg.innerHTML = 'Listed! <a href="' + data.playPageUrl + '" style="color:#4ade80;text-underline-offset:3px">Open game page →</a>';
            urlInput.value = '';
          }
        } catch {
          msg.style.color = '#f87171';
          msg.textContent = 'Could not reach the registry. Check your connection and try again.';
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Add game';
        }
      });
    }
  </script>
</body>
</html>`;
}

export function renderPlayPageHtml(game: FeedGameItem, ghosts: GhostRow[], today: string): string {
  const readableDay = formatReadableDate(today);
  const palette = buildBackdropPalette(game.slug, game.sourceKind);
  const preset = classifyPreviewPreset(game);
  const seed = hashSlug(game.slug);

  const ghostRowsHtml =
    ghosts.length > 0
      ? ghosts
          .slice(0, 5)
          .map(
            (g, i) => `
        <div class="ghost-row tabular">
          <span class="rank">#${i + 1}</span>
          <span class="player">@${escapeHtml(g.player_handle)}</span>
          <span class="score">${g.score.toLocaleString()} pts</span>
          <span class="time">${(g.elapsed_ms / 1000).toFixed(2)}s</span>
        </div>`
          )
          .join('')
      : `<p class="ghost-empty">No runs posted yet today. Launch a seeded run in CAPSLOCK to set the first time.</p>`;

  const secondaryLabel = game.sourceKind === 'bundle' ? 'Play in browser' : 'Race today’s seed';
  const canInlineEmbed = game.sourceKind === 'bundle';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(game.title)} · CAPSLOCK Play</title>
  <meta property="og:title" content="${escapeHtml(game.title)} on CAPSLOCK" />
  <meta property="og:description" content="${escapeHtml(game.tagline)}" />
  ${game.thumbnailUrl ? `<meta property="og:image" content="${escapeHtml(game.thumbnailUrl)}" />` : ''}
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    ${SHARED_BASE_CSS}

    body {
      display: grid;
      place-items: center;
      padding: clamp(18px, 4vw, 40px) 18px;
      overflow-x: hidden;
    }

    /* Fullscreen atmospheric shallow-DOF parallax backdrop behind the game modal */
    .parallax-stage {
      position: fixed;
      inset: 0;
      z-index: 0;
      overflow: hidden;
      background: ${palette.bg};
      pointer-events: none;
    }
    .parallax-layer {
      position: absolute;
      inset: -6%;
      width: 112%;
      height: 112%;
      will-change: transform;
      transform: translate3d(0, 0, 0) scale(1.04);
      background:
        radial-gradient(circle at 28% 24%, ${palette.glow} 0%, transparent 56%),
        radial-gradient(circle at 76% 72%, rgba(74, 222, 128, 0.14) 0%, transparent 52%),
        ${palette.bg};
    }
    .parallax-bg-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      filter: blur(10px) saturate(118%) brightness(0.62);
      transform: scale(1.04);
    }
    .parallax-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      filter: blur(10px) saturate(122%) brightness(0.68);
      transform: scale(1.04);
    }
    .parallax-scrim {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 50% 34%, rgba(9, 11, 14, 0.14) 0%, rgba(9, 11, 14, 0.62) 78%),
        linear-gradient(180deg, rgba(9, 11, 14, 0.22) 0%, rgba(9, 11, 14, 0.72) 100%);
    }

    .modal-wrap {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 680px;
    }
    .modal-card {
      position: relative;
      border-radius: 20px;
      overflow: hidden;
      background: rgba(16, 19, 24, 0.80);
      backdrop-filter: blur(26px) saturate(165%);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow:
        0 32px 90px rgba(0, 0, 0, 0.58),
        0 10px 28px rgba(0, 0, 0, 0.36),
        inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }

    .top-crumb {
      position: absolute;
      top: 14px;
      left: 14px;
      z-index: 4;
      height: 32px;
      padding: 0 12px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(11, 13, 16, 0.68);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: var(--ink);
      text-decoration: none;
      font-size: 0.78rem;
      font-weight: 600;
      backdrop-filter: blur(12px);
      transition: background-color 140ms ease, transform 120ms var(--ease-out);
    }
    .top-crumb:active { transform: scale(0.97); }
    @media (hover: hover) and (pointer: fine) {
      .top-crumb:hover { background: rgba(11, 13, 16, 0.88); }
    }

    .cover-wrap {
      position: relative;
      aspect-ratio: 16 / 9;
      max-height: 320px;
      width: 100%;
      overflow: hidden;
      background: #0a0c0f;
    }
    .cover-melt {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(16, 19, 24, 0) 54%, rgba(16, 19, 24, 0.92) 100%);
      pointer-events: none;
    }
    .inline-play-btn {
      position: absolute;
      right: 14px;
      bottom: 14px;
      z-index: 4;
      height: 32px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid rgba(74, 222, 128, 0.45);
      background: rgba(11, 13, 16, 0.78);
      color: var(--accent);
      font-family: var(--font-mono);
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
      backdrop-filter: blur(10px);
      transition: transform 120ms var(--ease-out), background-color 140ms ease;
    }
    .inline-play-btn:active { transform: scale(0.97); }
    .inline-embed {
      position: absolute;
      inset: 0;
      z-index: 5;
      width: 100%;
      height: 100%;
      border: 0;
      background: #090b0e;
    }

    .body { padding: 20px 26px 24px; }
    .badges { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
    .badge {
      display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 999px;
      font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600;
      background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.10);
      color: var(--ink-secondary);
    }
    .badge-live {
      background: var(--accent-fill); border-color: var(--accent-border); color: var(--accent);
    }

    h1 {
      margin: 0 0 8px;
      font-size: clamp(1.55rem, 3vw, 2rem);
      font-weight: 700;
      line-height: 1.12;
      letter-spacing: -0.028em;
      text-wrap: balance;
    }
    .tagline {
      margin: 0 0 22px;
      font-size: 0.94rem;
      line-height: 1.55;
      color: var(--ink-secondary);
      max-width: 58ch;
    }

    .actions { display: flex; flex-wrap: wrap; gap: 9px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      height: 44px; padding: 0 18px; border-radius: 999px; text-decoration: none;
      font-weight: 700; font-size: 0.88rem; cursor: pointer; font-family: inherit;
      transition: transform 120ms var(--ease-out), background-color 150ms ease, border-color 150ms ease;
    }
    .btn:active { transform: scale(0.97); }
    .btn-primary { background: var(--accent); color: var(--accent-ink); border: 0; }
    .btn-secondary { background: rgba(255, 255, 255, 0.10); color: var(--ink); border: 1px solid rgba(255, 255, 255, 0.16); }
    .btn-subtle { background: rgba(255, 255, 255, 0.04); color: var(--ink-secondary); border: 1px solid rgba(255, 255, 255, 0.10); }
    @media (hover: hover) and (pointer: fine) {
      .btn-primary:hover { background: #60e893; }
      .btn-secondary:hover { background: rgba(255, 255, 255, 0.16); border-color: rgba(255, 255, 255, 0.24); }
      .btn-subtle:hover { color: var(--ink); border-color: rgba(255, 255, 255, 0.20); }
    }

    .ghost-box {
      margin-top: 22px; padding: 14px 16px; border-radius: 14px;
      background: rgba(9, 11, 14, 0.52); border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ghost-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
      font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600; color: var(--ink-muted);
    }
    .ghost-row {
      display: grid; grid-template-columns: 36px 1fr auto auto; gap: 12px; padding: 7px 0;
      font-family: var(--font-mono); font-size: 0.8rem;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    .ghost-row .rank { color: var(--accent); font-weight: 700; }
    .ghost-row .score { color: var(--ink); font-weight: 700; }
    .ghost-row .time { color: var(--ink-secondary); }
    .ghost-empty { margin: 0; font-size: 0.84rem; line-height: 1.5; color: var(--ink-secondary); }

    .foot {
      margin-top: 18px; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.07);
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
      font-size: 0.78rem; color: var(--ink-muted);
    }
    .foot a { color: var(--ink-secondary); text-decoration: none; font-weight: 600; }
    @media (hover: hover) and (pointer: fine) {
      .foot a:hover { color: var(--ink); }
    }

    @media (prefers-reduced-transparency: reduce) {
      .modal-card { background: #14171c; backdrop-filter: none; }
      .top-crumb { background: #0e1014; backdrop-filter: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .parallax-layer { transform: scale(1.04) !important; }
    }
    @media (max-width: 560px) {
      .body { padding: 18px 18px 20px; }
      .actions .btn { flex: 1 1 auto; }
    }
  </style>
</head>
<body>
  <div class="parallax-stage" aria-hidden="true">
    <div class="parallax-layer" id="parallax-layer">
      <canvas class="live-preview-canvas parallax-bg-canvas" width="384" height="240" data-preset="${preset}" data-seed="${seed}"></canvas>
      ${
        game.thumbnailUrl
          ? `<img src="${escapeHtml(game.thumbnailUrl)}" alt="" class="parallax-img" decoding="async" onload="this.parentElement&&this.parentElement.setAttribute('data-has-photo','1')" onerror="this.remove()" />`
          : ''
      }
    </div>
    <div class="parallax-scrim"></div>
  </div>

  <main class="modal-wrap">
    <article class="modal-card">
      <a class="top-crumb" href="/games">← All games</a>
      <div class="cover-wrap" id="hero-cover-wrap">
        ${renderGamePreviewStack(game, true)}
        <div class="cover-melt" aria-hidden="true"></div>
        ${
          canInlineEmbed
            ? `<button type="button" class="inline-play-btn" id="inline-play-btn" data-src="${escapeHtml(game.dailySeedUrl)}">▶ Play preview here</button>`
            : ''
        }
      </div>

      <div class="body">
        <div class="badges">
          <span class="badge">${escapeHtml(sourceLabel(game))}</span>
          ${game.hasLiveControls ? '<span class="badge badge-live">Live sliders</span>' : ''}
          ${game.hasDailySeed ? `<span class="badge tabular">Daily seed · ${escapeHtml(readableDay)}</span>` : ''}
          <span class="badge">@${escapeHtml(game.authorHandle)}</span>
        </div>

        <h1>${escapeHtml(game.title)}</h1>
        <p class="tagline">${escapeHtml(game.tagline)}</p>

        <div class="actions">
          <a class="btn btn-primary" href="${escapeHtml(game.portalUri)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
            <span>Open in CAPSLOCK</span>
          </a>
          <a class="btn btn-secondary" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener">${secondaryLabel}</a>
          <a class="btn btn-subtle" href="${escapeHtml(game.remixUrl)}" target="_blank" rel="noopener">Remix in Clay</a>
          <button type="button" class="btn btn-subtle" id="copy-portal-btn" data-uri="${escapeHtml(game.portalUri)}">Copy invite link</button>
        </div>

        <div class="ghost-box">
          <div class="ghost-head tabular">
            <span>Today’s ghosts</span>
            <span>Seed ${escapeHtml(today)}</span>
          </div>
          ${ghostRowsHtml}
        </div>

        <div class="foot">
          <span>One key for games, agents, and your friends.</span>
          <a href="/#download">Download CAPSLOCK →</a>
        </div>
      </div>
    </article>
  </main>

  <script>
    ${LIVE_PREVIEW_ENGINE_JS}

    (function () {
      const layer = document.getElementById('parallax-layer');
      if (!layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      let targetX = 0, targetY = 0, currentX = 0, currentY = 0;
      let scrollY = window.scrollY || 0;
      let rafId = 0;

      function tick() {
        rafId = 0;
        const scrollShift = Math.max(-20, Math.min(20, -scrollY * 0.08));
        const goalY = targetY + scrollShift;
        currentX += (targetX - currentX) * 0.09;
        currentY += (goalY - currentY) * 0.09;
        layer.style.transform = 'translate3d(' + currentX.toFixed(2) + 'px, ' + currentY.toFixed(2) + 'px, 0) scale(1.04)';
        if (Math.abs(targetX - currentX) > 0.08 || Math.abs(goalY - currentY) > 0.08) {
          rafId = window.requestAnimationFrame(tick);
        }
      }

      function schedule() {
        if (!rafId) rafId = window.requestAnimationFrame(tick);
      }

      window.addEventListener('pointermove', (e) => {
        const nx = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
        const ny = (e.clientY / (window.innerHeight || 1) - 0.5) * 2;
        targetX = -nx * 16;
        targetY = -ny * 12;
        schedule();
      }, { passive: true });

      window.addEventListener('pointerleave', () => {
        targetX = 0;
        targetY = 0;
        schedule();
      });

      window.addEventListener('scroll', () => {
        scrollY = window.scrollY || 0;
        schedule();
      }, { passive: true });
    })();

    const inlineBtn = document.getElementById('inline-play-btn');
    const heroWrap = document.getElementById('hero-cover-wrap');
    if (inlineBtn && heroWrap) {
      inlineBtn.addEventListener('click', () => {
        const src = inlineBtn.getAttribute('data-src');
        if (!src) return;
        const frame = document.createElement('iframe');
        frame.className = 'inline-embed';
        frame.src = src;
        frame.title = 'Live gameplay preview';
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
        heroWrap.appendChild(frame);
        inlineBtn.remove();
      });
    }

    const copyBtn = document.getElementById('copy-portal-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const uri = copyBtn.getAttribute('data-uri') || '';
        try {
          await navigator.clipboard.writeText(uri);
          copyBtn.textContent = 'Link copied';
          setTimeout(() => { copyBtn.textContent = 'Copy invite link'; }, 1800);
        } catch {
          copyBtn.textContent = uri;
        }
      });
    }
  </script>
</body>
</html>`;
}
