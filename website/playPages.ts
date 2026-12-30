import type { FeedGameItem, GhostRow } from './registry';
import { creatorName, creatorPath, findProfile, findProfileByAuthor, profileType } from './creatorProfiles';
import { findCreatorByAuthor } from './creators';
import { GAME_GOAL_CSS, GAME_GOAL_JS, goalOfTheDay, renderGoal } from './gameGoals';
import { GAME_LINKS_CSS, platformLabel, renderGameLinks, type GameLink } from './gameLinks';
import { offersRemix, phoneNote } from './gameNotes';
import { RENAMED_GAMES_JS } from './renamedGames';
import { usesDailySeed } from './runs';
import { aiMadeLabel } from './aiMade';
import { AI_MADE_CSS, AI_MADE_HUB_SLUG, aiMadeFaq, renderAiLine, renderAiMadeNotes } from './aiMadePage';
import { findGuide, GUIDE_CSS, renderGuide, renderGuideMarkdown } from './gameGuides';
import { CATEGORY_HUBS, hasTag, type CategoryHub } from './categories';
import { CLAY_API_ORIGIN } from './clayTaste';
import {
  CHALLENGE_CSS,
  CHALLENGE_JS,
  challengePlayLabel,
  renderChallengeBanner,
  renderChallengeDialog,
  renderDailyBoard,
  renderTheaterTarget,
} from './challengeUi';
import { challengeHeadline, type Challenge } from './challenges';
import type { BoardRow } from './dailyBoard';
import { SHEET_CSS, SHEET_JS } from './sheet';
import { INSTALL_DRAWER_CSS, INSTALL_DRAWER_JS, renderInstallDrawer } from './installDrawer';

export function escapeHtml(input: string): string {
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
  if (game.platform === 'spawn') return 'Spawn';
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

  let sharedIo = null;
  if (typeof IntersectionObserver !== 'undefined') {
    sharedIo = new IntersectionObserver((entries) => {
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

    canvases.forEach((c) => sharedIo.observe(c));
    videos.forEach((v) => sharedIo.observe(v));
  } else {
    canvases.forEach((c) => visibleSet.add(c));
    ensureRunning();
  }

  window.__registerCapslockCanvas = function (el) {
    if (!el) return;
    drawFrame(el, 0.6);
    if (reduced) return;
    if (sharedIo) sharedIo.observe(el);
    else { visibleSet.add(el); ensureRunning(); }
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) ensureRunning();
  });
})();
`;

export const SHARED_BASE_CSS = `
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
  html { background: var(--bg); -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
  /* Taps answer at once instead of waiting to see if a double-tap zoom follows. */
  a, button, select, summary, [role="button"] { touch-action: manipulation; }
  button { user-select: none; -webkit-user-select: none; }
  body {
    margin: 0;
    min-height: 100vh;
    min-height: 100svh;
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

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export interface DirectoryRenderOptions {
  origin?: string;
  category?: CategoryHub | null;
  initialQuery?: string;
  allCount?: number;
  dailyChallenge?: { game: FeedGameItem; ghosts: GhostRow[] } | null;
  similarTo?: { anchor: FeedGameItem; reasons: Record<string, string> } | null;
}

export interface RelatedGameCard {
  game: FeedGameItem;
  matchPct: number;
  reason: string;
}

export interface PlayPageRenderOptions {
  origin?: string;
  /** True for games whose runs the server can check. Only those get a post button. */
  canPost?: boolean;
  /** Set when the page is opened through a /r/<id> challenge link. */
  challenge?: Challenge | null;
  /** Today's top 10, for games whose results can be posted. */
  board?: BoardRow[];
  /** Other places to play the game, in the order they are shown. */
  links?: GameLink[];
  /** All of the game's daily goals. The page picks today's. */
  goals?: string[];
  relatedGames?: RelatedGameCard[];
  categories?: CategoryHub[];
}

export function renderPlayMarkdown(
  game: FeedGameItem,
  origin: string,
  today: string,
  categories: CategoryHub[],
  relatedGames: RelatedGameCard[],
  links: GameLink[] = []
): string {
  const creator = findCreatorByAuthor(game.authorHandle);
  const guide = findGuide(game.slug);
  const aiLabel = aiMadeLabel(game.slug);
  const catLinks = categories.map((c) => `[${c.label}](${origin}/games/${c.slug})`).join(', ');
  const relLines = relatedGames
    .map((r) => `- [${r.game.title}](${origin}/play/${encodeURIComponent(r.game.slug)}) (${r.matchPct}% match): ${r.game.tagline}`)
    .join('\n');
  return [
    `# ${game.title}`,
    '',
    `> ${guide?.summary ?? game.tagline}`,
    '',
    `- **Canonical URL:** ${origin}/play/${encodeURIComponent(game.slug)}`,
    `- **Play directly (no download):** ${game.playUrl}`,
    ...(links.length > 0 ? [`- **Also play on:** ${links.map((l) => `[${platformLabel(l.platform)}](${l.url})`).join(', ')}`] : []),
    `- **Open in CAPSLOCK native overlay:** \`${game.portalUri}\``,
    ...(offersRemix(game.slug) ? [`- **Remix in Clay:** ${game.remixUrl}`] : []),
    creator
      ? `- **Creator:** [${creatorName(creator)}](${origin}${creatorPath(creator)})${findProfile(creator.x) ? ` (@${creator.x})` : ''}`
      : `- **Creator:** @${game.authorHandle}`,
    `- **Platform / Genre:** ${game.genre}`,
    `- **Categories:** ${catLinks}`,
    ...(aiLabel ? [`- **AI:** [${aiLabel}](${origin}/games/${AI_MADE_HUB_SLUG})`] : []),
    `- **Price:** Free ($0, no download required)`,
    usesDailySeed(game.slug) ? `- **Daily Seed (${today}):** Enabled` : '',
    `- **Live Physics Sliders:** ${game.hasLiveControls ? 'Supported (capslock-live.js / Clay)' : 'Standard browser game'}`,
    game.tags.length > 0 ? `- **Tags:** ${game.tags.join(', ')}` : '',
    '',
    '## Quick Answer',
    `${game.title} is a free browser game by @${game.authorHandle} you can play immediately with zero download on CAPSLOCK. Launch it directly in your browser or press Caps Lock in the native CAPSLOCK app for macOS, Windows, and Linux/Omarchy to hop into encrypted squad voice.`,
    '',
    guide ? renderGuideMarkdown(guide, game.title) : '',
    '',
    relatedGames.length > 0 ? '## Related Games' : '',
    relLines,
    '',
    `Browse all free browser games at [${origin}/games](${origin}/games).`,
    '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function renderGamesDirectoryHtml(
  games: FeedGameItem[],
  today: string,
  opts: DirectoryRenderOptions = {}
): string {
  const origin = (opts.origin || 'https://capslock.run').replace(/\/+$/, '');
  const category = opts.category ?? null;
  const isAiMade = category?.slug === AI_MADE_HUB_SLUG;
  const withCount = (text: string) => text.replace('{count}', String(games.length));
  const similarTo = opts.similarTo ?? null;
  const dailyChallenge = opts.dailyChallenge ?? null;
  const initialQuery = opts.initialQuery ?? '';
  const allCount = opts.allCount ?? games.length;
  const readableDay = formatReadableDate(today);

  const canonicalUrl = similarTo
    ? `${origin}/games/like/${encodeURIComponent(similarTo.anchor.slug)}`
    : category
      ? `${origin}/games/${encodeURIComponent(category.slug)}`
      : `${origin}/games`;
  const pageTitle = similarTo
    ? `${games.length} Free Browser Games Like ${similarTo.anchor.title} (No Download) | CAPSLOCK`
    : category
      ? withCount(category.title)
      : `${allCount} Free Browser Games You Can Play Now (No Download) | CAPSLOCK`;
  const pageDescription = similarTo
    ? `Play ${games.length} free browser games like ${similarTo.anchor.title} with no download on CAPSLOCK.`
    : category
      ? withCount(category.description)
      : `Play ${allCount} free browser games with no download: 3D worlds, puzzles, multiplayer games and new games made with AI. Search by mood or title and start playing.`;
  const heroHeading = similarTo
    ? `Games like ${similarTo.anchor.title}`
    : category
      ? category.h1
      : 'Free browser games you can play now';
  const heroLead = similarTo
    ? ''
    : category
      ? category.answerSummary
      : `Pick from ${allCount} games that run in your browser, with nothing to download: 3D worlds, puzzles, multiplayer games and new ones made with AI. Search by mood or title, or hit Random for a surprise.`;

  const featured =
    (!category &&
      !similarTo &&
      (dailyChallenge?.game ||
        games.find((g) => g.slug === 'swingverse') ||
        games.find((g) => g.thumbnailUrl && g.sourceKind !== 'clay') ||
        games[0])) ||
    null;
  const featuredGhosts =
    featured && dailyChallenge && dailyChallenge.game.slug === featured.slug ? dailyChallenge.ghosts : [];

  const restGames = featured ? games.filter((g) => g.slug !== featured.slug) : games;

  const clayCount = games.filter((g) => g.sourceKind === 'clay').length;
  const spawnCount = games.filter((g) => g.platform === 'spawn').length;
  const itchCount = games.filter((g) => g.platform === 'itch').length;
  const webCount = games.filter((g) => g.sourceKind === 'url' && g.platform !== 'itch' && g.platform !== 'spawn').length;
  const liveCount = games.filter((g) => g.hasLiveControls).length;
  const hostedCount = games.filter((g) => g.sourceKind === 'bundle').length;

  const jsonLdGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#org`,
        name: 'CAPSLOCK',
        url: origin,
        logo: `${origin}/images/capslock-icon.webp`,
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: origin,
        name: 'CAPSLOCK',
        publisher: { '@id': `${origin}/#org` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/games?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#page`,
        url: canonicalUrl,
        name: pageTitle,
        description: pageDescription,
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: games.length,
          itemListElement: games.slice(0, 24).map((g, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: g.title,
            url: `${origin}/play/${encodeURIComponent(g.slug)}`,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CAPSLOCK', item: origin },
          { '@type': 'ListItem', position: 2, name: 'Games', item: `${origin}/games` },
          ...(category
            ? [{ '@type': 'ListItem', position: 3, name: category.label, item: canonicalUrl }]
            : []),
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'Are CAPSLOCK browser games free with no download?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Yes. All ${allCount}+ games on capslock.run/games launch free directly in your browser with no download or install required. You can optionally install the native CAPSLOCK overlay for macOS, Windows, or Linux/Omarchy for one-key launch, encrypted squad voice, and 65% ghost HUD splits.`,
            },
          },
          ...(isAiMade
            ? aiMadeFaq(games).map(({ question, answer }) => ({
                '@type': 'Question',
                name: question,
                acceptedAnswer: { '@type': 'Answer', text: answer },
              }))
            : [
                {
                  '@type': 'Question',
                  name: 'How does Clay.now taste matching recommend my next game?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Sign in with your Clay.now account or enter your Clay handle to analyze your published Clay experiences, drops, 3D charms, and taste neighbors. CAPSLOCK embeds your Clay taste vector with Cloudflare Workers AI and matches it semantically against every game in the directory.',
                  },
                },
              ]),
        ],
      },
    ],
  };

  const categoryNavHtml = `
    <nav class="hub-rail" aria-label="Game categories">
      <a class="hub-pill" href="/games" data-active="${category ? '0' : '1'}">All (${allCount})</a>
      ${CATEGORY_HUBS.map(
        (h) =>
          `<a class="hub-pill" href="/games/${encodeURIComponent(h.slug)}" data-active="${
            category?.slug === h.slug ? '1' : '0'
          }">${escapeHtml(h.shortLabel)}</a>`
      ).join('')}
    </nav>
    <script>
      (function (rail) {
        const active = rail.querySelector('[data-active="1"]');
        if (active) rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
      })(document.querySelector('.hub-rail'));
    </script>`;

  const featuredGhostStrip =
    featured && featuredGhosts.length > 0
      ? `<div class="daily-ghosts tabular">${featuredGhosts
          .slice(0, 3)
          .map(
            (g, i) =>
              `<span class="daily-ghost-chip"><strong>#${i + 1}</strong> @${escapeHtml(g.player_handle)} · ${(g.elapsed_ms / 1000).toFixed(2)}s</span>`
          )
          .join('')}</div>`
      : featured && usesDailySeed(featured.slug)
        ? `<p class="daily-ghost-empty tabular">Seed ${escapeHtml(today)} · Be the first to post a ghost run today</p>`
        : '';

  const featuredHtml = featured
    ? `
    <section class="spotlight" data-slug="${escapeHtml(featured.slug)}" data-title="${escapeHtml(featured.title.toLowerCase())}" data-source="${escapeHtml(featured.sourceKind)}" data-platform="${escapeHtml(featured.platform)}" data-live="${featured.hasLiveControls ? '1' : '0'}" data-search="${escapeHtml(`${featured.title} ${featured.tagline} ${featured.authorHandle} ${featured.tags.join(' ')}`.toLowerCase())}">
      <a href="${escapeHtml(featured.playPageUrl)}" class="spotlight-media" aria-label="Open ${escapeHtml(featured.title)}">
        ${renderGamePreviewStack(featured, true)}
        <div class="spotlight-scrim" aria-hidden="true"></div>
      </a>
      <div class="spotlight-body">
        <div class="meta-row">
          <span class="tag tag-accent">${usesDailySeed(featured.slug) ? 'Today’s challenge' : 'Game of the day'} · ${escapeHtml(readableDay)}</span>
          <span class="tag">${escapeHtml(sourceLabel(featured))}</span>
        </div>
        <h2 class="spotlight-title">
          <a href="${escapeHtml(featured.playPageUrl)}">${escapeHtml(featured.title)}</a>
        </h2>
        <p class="spotlight-desc">${escapeHtml(featured.tagline)}</p>
        ${featuredGhostStrip}
        <div class="spotlight-actions">
          <a class="btn btn-primary" href="${escapeHtml(featured.playPageUrl)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
            <span>${usesDailySeed(featured.slug) ? 'Race today’s seed' : 'Play now'}</span>
          </a>
          <a class="btn btn-secondary" href="${escapeHtml(featured.portalUri)}" data-cl-track="portal_launch" data-cl-target="${escapeHtml(featured.slug)}">Open in CAPSLOCK</a>
          ${offersRemix(featured.slug) ? `<a class="btn btn-ghost" href="${escapeHtml(featured.remixUrl)}" target="_blank" rel="noopener" data-cl-track="clay_remix" data-cl-target="${escapeHtml(featured.slug)}">Remix in Clay</a>` : ''}
        </div>
      </div>
    </section>`
    : '';

  const cardsHtml = restGames
    .map((g, idx) => {
      const searchBlob = `${g.title} ${g.tagline} ${g.authorHandle} ${g.platform} ${g.genre} ${g.tags.join(' ')}`.toLowerCase();
      const simReason = similarTo?.reasons?.[g.slug] || '';
      return `
      <article class="card" data-idx="${idx}" data-slug="${escapeHtml(g.slug)}" data-title="${escapeHtml(g.title.toLowerCase())}" data-display-title="${escapeHtml(g.title)}" data-thumb="${escapeHtml(g.thumbnailUrl || '')}" data-source="${escapeHtml(g.sourceKind)}" data-platform="${escapeHtml(g.platform)}" data-live="${g.hasLiveControls ? '1' : '0'}" data-pin="${escapeHtml(g.pinUri)}" data-search="${escapeHtml(searchBlob)}">
        <a href="${escapeHtml(g.playPageUrl)}" class="card-hit">
          <div class="card-media">
            ${renderGamePreviewStack(g, false)}
            <div class="card-media-badges">
              <span class="media-pill">${escapeHtml(sourceLabel(g))}</span>
              ${g.hasLiveControls ? '<span class="media-pill media-pill-live">Live sliders</span>' : ''}
              <span class="media-pill media-pill-match" hidden></span>
            </div>
          </div>
          <div class="card-body">
            <h3 class="card-title">${escapeHtml(g.title)}</h3>
            <p class="card-tagline">${escapeHtml(simReason || g.tagline)}</p>
            ${isAiMade ? renderAiLine(g, escapeHtml) : ''}
          </div>
          <div class="card-foot">
            <span class="card-author">@${escapeHtml(g.authorHandle)}</span>
            <span class="card-foot-actions">
              <button type="button" class="card-save-btn" data-save-slug="${escapeHtml(g.slug)}" aria-label="Save ${escapeHtml(g.title)}" aria-pressed="false" title="Save game">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              </button>
            </span>
          </div>
        </a>
      </article>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <meta name="theme-color" content="#0b0d10" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDescription)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" type="text/plain" href="/llms.txt" title="CAPSLOCK LLM Directory" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(pageDescription)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(origin)}/images/ui-play.webp" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${safeJsonLd(jsonLdGraph)}</script>
  <style>
    ${SHARED_BASE_CSS}
    .page-shell {
      /* In landscape the notch can be wider than the gutter. */
      --gutter: max(24px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px));
      max-width: 1120px; margin: 0 auto; padding: 0 var(--gutter) 80px;
    }

    .topbar {
      position: sticky; top: 0; z-index: 30;
      margin: 0 calc(-1 * var(--gutter)); padding: max(14px, env(safe-area-inset-top, 0px)) var(--gutter) 14px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      background: rgba(11, 13, 16, 0.80);
      backdrop-filter: blur(20px) saturate(150%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px;
      color: var(--ink); text-decoration: none; font-weight: 700; font-size: 0.95rem; letter-spacing: -0.02em;
    }
    .brand-led {
      width: 8px; height: 8px; border-radius: 999px; background: var(--accent);
    }
    .nav-links { display: flex; align-items: center; gap: 14px; font-size: 0.85rem; font-weight: 600; flex-wrap: wrap; }
    .nav-links a { color: var(--ink-secondary); text-decoration: none; transition: color 150ms ease; }
    .clay-btn {
      height: 34px; padding: 0 13px; border-radius: 999px; cursor: pointer;
      display: inline-flex; align-items: center; gap: 7px;
      background: var(--accent-fill); color: var(--accent);
      border: 1px solid var(--accent-border);
      font-family: var(--font-sans); font-size: 0.82rem; font-weight: 600;
      transition: background-color 150ms ease, transform 120ms var(--ease-out);
    }
    .clay-btn:active { transform: scale(0.97); }
    .clay-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--accent); }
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
      .clay-btn:hover { background: rgba(74, 222, 128, 0.22); }
    }

    /* Clean centered Apple-frosted Clay sign-in dialog */
    .clay-backdrop {
      position: fixed; inset: 0; z-index: 90;
      display: grid; place-items: center; padding: 20px;
      background: rgba(6, 8, 11, 0.64);
      backdrop-filter: blur(12px);
      opacity: 0; pointer-events: none;
      transition: opacity 200ms var(--ease-out);
    }
    .clay-backdrop[data-open="1"] { opacity: 1; pointer-events: auto; }
    .clay-modal {
      position: relative; width: 100%; max-width: 396px; padding: 24px 24px 20px;
      border-radius: 22px;
      background: rgba(18, 22, 27, 0.94);
      backdrop-filter: blur(28px) saturate(165%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        0 32px 80px rgba(0, 0, 0, 0.62),
        0 8px 24px rgba(0, 0, 0, 0.36),
        inset 0 1px 0 rgba(255, 255, 255, 0.14);
      transform: translateY(10px) scale(0.96);
      opacity: 0;
      transition: transform 250ms var(--ease-out), opacity 190ms ease;
    }
    .clay-backdrop[data-open="1"] .clay-modal { transform: translateY(0) scale(1); opacity: 1; }
    .clay-modal-top {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px;
    }
    .clay-x-btn {
      width: 30px; height: 30px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.10);
      background: rgba(255, 255, 255, 0.04); color: var(--ink-secondary); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
      transition: background-color 140ms ease, color 140ms ease, transform 120ms var(--ease-out);
    }
    .clay-x-btn:active { transform: scale(0.93); }
    @media (hover: hover) and (pointer: fine) { .clay-x-btn:hover { background: rgba(255, 255, 255, 0.10); color: var(--ink); } }
    .clay-panel-title { margin: 0; font-size: 1.18rem; font-weight: 700; letter-spacing: -0.024em; }
    .clay-panel-sub { margin: 0 0 18px; font-size: 0.85rem; color: var(--ink-secondary); line-height: 1.5; }
    .clay-oauth-stack { display: flex; flex-direction: column; gap: 9px; }
    .clay-oauth-btn {
      width: 100%; height: 44px; border-radius: 12px; padding: 0 16px; text-decoration: none;
      display: inline-flex; align-items: center; justify-content: center; gap: 10px;
      font-size: 0.88rem; font-weight: 700; font-family: inherit; cursor: pointer;
      transition: transform 120ms var(--ease-out), background-color 150ms ease, border-color 150ms ease;
    }
    .clay-oauth-btn:active { transform: scale(0.98); }
    .clay-oauth-gh {
      background: #f4f6f8; color: #090b0e; border: 1px solid rgba(255, 255, 255, 0.9);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
    }
    @media (hover: hover) and (pointer: fine) { .clay-oauth-gh:hover { background: #ffffff; } }
    .clay-oauth-dc {
      background: rgba(255, 255, 255, 0.06); color: var(--ink); border: 1px solid rgba(255, 255, 255, 0.13);
    }
    @media (hover: hover) and (pointer: fine) { .clay-oauth-dc:hover { background: rgba(255, 255, 255, 0.11); border-color: rgba(255, 255, 255, 0.22); } }
    .clay-sso-link {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      width: 100%; margin-top: 10px; padding: 6px 0;
      font-size: 0.78rem; font-weight: 600; color: var(--accent); text-decoration: none;
      opacity: 0.9; transition: opacity 140ms ease;
    }
    @media (hover: hover) and (pointer: fine) { .clay-sso-link:hover { opacity: 1; text-decoration: underline; text-underline-offset: 3px; } }
    .clay-divider {
      display: flex; align-items: center; gap: 10px; margin: 16px 0 12px;
      font-family: var(--font-mono); font-size: 0.7rem; color: var(--ink-muted);
    }
    .clay-divider::before, .clay-divider::after {
      content: ''; flex: 1; height: 1px; background: rgba(255, 255, 255, 0.08);
    }
    .clay-handle-pill {
      display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 14px;
      border-radius: 999px; background: #0a0c0f; border: 1px solid rgba(255, 255, 255, 0.12);
      transition: border-color 150ms ease;
    }
    .clay-handle-pill:focus-within { border-color: var(--accent-border); }
    .clay-handle-input {
      flex: 1; min-width: 0; height: 34px; border: 0; background: transparent; color: var(--ink);
      font-size: 16px; font-family: var(--font-mono);
    }
    .clay-handle-input:focus { outline: none; }
    .clay-handle-go {
      height: 34px; padding: 0 14px; border-radius: 999px; border: 0; cursor: pointer;
      background: var(--accent); color: var(--accent-ink); font-family: inherit;
      font-size: 0.8rem; font-weight: 700; flex: 0 0 auto;
      transition: transform 120ms var(--ease-out), background-color 140ms ease;
    }
    .clay-handle-go:active { transform: scale(0.96); }
    @media (hover: hover) and (pointer: fine) { .clay-handle-go:hover { background: #60e893; } }
    .clay-status { margin: 10px 0 0; font-size: 0.8rem; font-weight: 600; text-align: center; }
    .clay-status:empty { display: none; }

    @keyframes shelfReveal {
      from { opacity: 0; transform: translateY(10px) scale(0.99); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .taste-shelf {
      margin: 18px 0 26px; padding: 20px; border-radius: 18px;
      background: linear-gradient(145deg, rgba(18, 28, 23, 0.90) 0%, rgba(18, 21, 27, 0.96) 100%);
      border: 1px solid rgba(74, 222, 128, 0.24);
      animation: shelfReveal 280ms var(--ease-out) both;
    }
    .taste-shelf[hidden] { display: none; }
    .taste-head {
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px;
      margin-bottom: 14px;
    }
    .taste-title { margin: 0 0 4px; font-size: 1.12rem; font-weight: 700; letter-spacing: -0.02em; }
    .taste-summary { margin: 0; font-size: 0.85rem; color: var(--ink-secondary); line-height: 1.5; max-width: 66ch; }
    .taste-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .taste-axes { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
    .taste-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 11px; }
    .taste-card {
      display: flex; gap: 12px; padding: 11px; border-radius: 13px; text-decoration: none; color: inherit;
      background: rgba(11, 13, 16, 0.68); border: 1px solid rgba(255, 255, 255, 0.08);
      transition: border-color 150ms ease, transform 180ms var(--ease-out), background-color 150ms ease;
    }
    .taste-card:active { transform: scale(0.985); }
    @media (hover: hover) and (pointer: fine) {
      .taste-card:hover { border-color: var(--accent-border); background: rgba(16, 22, 20, 0.86); transform: translateY(-2px); }
    }
    .taste-thumb {
      width: 82px; height: 62px; border-radius: 9px; overflow: hidden; flex: 0 0 82px;
      background: #0d1218; position: relative;
    }
    .taste-thumb canvas, .taste-thumb img {
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
    }
    .taste-thumb img { z-index: 2; }
    .taste-meta { min-width: 0; flex: 1; }
    .taste-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
    .taste-card-title { font-weight: 700; font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .taste-match {
      font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600;
      color: var(--ink-muted); flex: 0 0 auto;
    }
    .taste-icon-btn {
      width: 32px; height: 32px; padding: 0; border-radius: 999px;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .source-select {
      height: 36px; padding: 0 12px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink-secondary);
      font-family: var(--font-sans); font-size: 0.82rem; font-weight: 600; cursor: pointer;
    }
    .source-select:focus { outline: none; border-color: var(--accent-border); color: var(--ink); }
    .taste-reason { margin: 0; font-size: 0.78rem; color: var(--ink-secondary); line-height: 1.42; }

    .hero { padding: 36px 0 18px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 20px; }
    .hero-crumb {
      display: inline-flex; align-items: center; gap: 6px; margin-bottom: 10px;
      font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-muted); text-decoration: none;
    }
    @media (hover: hover) and (pointer: fine) { .hero-crumb:hover { color: var(--ink); } }
    .hero h1 {
      margin: 0 0 8px;
      font-size: clamp(1.9rem, 3.5vw, 2.65rem);
      font-weight: 700;
      line-height: 1.08;
      letter-spacing: -0.03em;
      text-wrap: balance;
    }
    .hero-lead {
      margin: 0; max-width: 62ch; font-size: 0.96rem; line-height: 1.55; color: var(--ink-secondary);
    }

    .hub-rail {
      display: flex; flex-wrap: wrap; gap: 6px;
    }
    .hub-pill {
      height: 30px; padding: 0 12px; border-radius: 999px; text-decoration: none;
      display: inline-flex; align-items: center;
      font-size: 0.79rem; font-weight: 600;
      border: 1px solid var(--border); background: rgba(255, 255, 255, 0.025); color: var(--ink-secondary);
      transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
    }
    .hub-pill[data-active="1"] {
      background: rgba(255, 255, 255, 0.10); color: var(--ink); border-color: var(--border-strong);
    }
    @media (hover: hover) and (pointer: fine) { .hub-pill:hover { color: var(--ink); border-color: var(--border-strong); } }

    .spotlight {
      margin-bottom: 26px;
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
    .btn-sm { height: 32px; padding: 0 12px; font-size: 0.78rem; }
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
      margin-bottom: 12px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
    }
    .controls-right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .search-box {
      position: relative; display: inline-flex; align-items: center;
    }
    .search-input {
      width: 260px; height: 36px; padding: 0 38px 0 32px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      font-family: var(--font-sans); font-size: 0.84rem;
      transition: border-color 140ms ease, width 180ms var(--ease-out);
    }
    .search-input::placeholder { color: var(--ink-muted); }
    .search-input:focus { outline: none; border-color: var(--accent-border); width: 320px; }
    .search-icon {
      position: absolute; left: 11px; color: var(--ink-muted); pointer-events: none;
    }
    .search-kbd {
      position: absolute; right: 10px; pointer-events: none;
      font-family: var(--font-mono); font-size: 0.68rem; color: var(--ink-muted);
      border: 1px solid var(--border); border-radius: 4px; padding: 1px 5px;
    }
    .vibe-popover {
      position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30;
      padding: 10px; border-radius: 14px; background: #14181e;
      border: 1px solid var(--border-strong); box-shadow: 0 18px 42px rgba(0, 0, 0, 0.56);
    }
    .vibe-popover[hidden] { display: none; }
    .vibe-popover-label {
      margin: 0 0 8px; font-family: var(--font-mono); font-size: 0.7rem; color: var(--ink-muted);
    }
    .vibe-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .vibe-chip {
      height: 28px; padding: 0 10px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border); background: rgba(255, 255, 255, 0.04);
      color: var(--ink-secondary); font-family: var(--font-sans); font-size: 0.76rem; font-weight: 600;
      transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease;
    }
    @media (hover: hover) and (pointer: fine) { .vibe-chip:hover { color: var(--accent); border-color: var(--accent-border); background: var(--accent-fill); } }

    .surprise-btn {
      height: 36px; padding: 0 12px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink-secondary);
      font-family: var(--font-sans); font-size: 0.8rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 6px;
      transition: color 140ms ease, border-color 140ms ease, transform 120ms var(--ease-out);
    }
    .surprise-btn:active { transform: scale(0.96); }
    @media (hover: hover) and (pointer: fine) { .surprise-btn:hover { color: var(--ink); border-color: var(--border-strong); } }
    .surprise-kbd {
      font-family: var(--font-mono); font-size: 0.68rem; color: var(--ink-muted);
      border: 1px solid var(--border); border-radius: 4px; padding: 0 4px;
    }

    .resume-shelf { margin: 0 0 22px; }
    .resume-shelf[hidden] { display: none; }
    .resume-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px;
    }
    .resume-tabs { display: inline-flex; gap: 6px; }
    .resume-tab {
      height: 28px; padding: 0 11px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border); background: transparent; color: var(--ink-muted);
      font-family: var(--font-sans); font-size: 0.78rem; font-weight: 600;
    }
    .resume-tab[aria-pressed="true"] {
      background: rgba(255, 255, 255, 0.09); color: var(--ink); border-color: var(--border-strong);
    }
    .resume-rail {
      display: flex; gap: 10px; overflow-x: auto; min-height: 54px; padding-bottom: 4px; scrollbar-width: none;
    }
    .resume-rail::-webkit-scrollbar { display: none; }
    .resume-item {
      flex: 0 0 auto; display: inline-flex; align-items: center; gap: 10px;
      padding: 7px 12px 7px 7px; border-radius: 12px; text-decoration: none; color: inherit;
      background: var(--surface); border: 1px solid var(--border);
      transition: border-color 140ms ease, transform 140ms var(--ease-out);
    }
    @media (hover: hover) and (pointer: fine) { .resume-item:hover { border-color: var(--border-strong); transform: translateY(-1px); } }
    .resume-thumb {
      width: 44px; height: 34px; border-radius: 7px; overflow: hidden;
      background: #0d1218; flex: 0 0 44px; position: relative;
    }
    .resume-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .resume-title { font-size: 0.82rem; font-weight: 700; white-space: nowrap; }

    .daily-ghosts { display: flex; flex-wrap: wrap; gap: 6px; margin: -8px 0 18px; }
    .daily-ghost-chip {
      font-family: var(--font-mono); font-size: 0.72rem; color: var(--ink-secondary);
      padding: 4px 9px; border-radius: 8px; background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .daily-ghost-chip strong { color: var(--accent); }
    .daily-ghost-empty { margin: -8px 0 18px; font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-muted); }

    .card[data-kb="1"] {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent);
    }
    .card-foot-actions { display: inline-flex; align-items: center; gap: 4px; }
    .card-save-btn {
      width: 26px; height: 26px; padding: 0; border-radius: 999px; border: 0;
      background: transparent; color: var(--ink-muted); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
      transition: color 130ms ease, background-color 130ms ease, transform 120ms var(--ease-out);
    }
    @media (hover: hover) and (pointer: fine) { .card-save-btn:hover { color: var(--ink); background: rgba(255, 255, 255, 0.08); } }
    .card-save-btn[aria-pressed="true"] { color: var(--accent); }
    .card-save-btn[aria-pressed="true"] svg { fill: currentColor; }
    .taste-card-wrap { position: relative; }
    .taste-card-ctrls {
      position: absolute; top: 8px; right: 8px; z-index: 3; display: flex; gap: 4px;
      opacity: 0; transition: opacity 140ms ease;
    }
    .taste-card-wrap:focus-within .taste-card-ctrls { opacity: 1; }
    @media (hover: none) { .taste-card-ctrls { opacity: 1; } }
    @media (hover: hover) and (pointer: fine) { .taste-card-wrap:hover .taste-card-ctrls { opacity: 1; } }
    .taste-mini-btn {
      width: 24px; height: 24px; border-radius: 999px; border: 1px solid var(--border);
      background: rgba(11, 13, 16, 0.86); color: var(--ink-secondary); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; font-size: 12px;
    }
    @media (hover: hover) and (pointer: fine) { .taste-mini-btn:hover { color: var(--ink); border-color: var(--border-strong); } }
    .taste-mini-btn[data-saved="1"] { color: var(--accent); border-color: var(--accent-border); }
    .search-telemetry {
      margin: 0 0 16px; min-height: 20px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-muted);
    }
    .search-telemetry[hidden] { display: none; }
    .search-telemetry strong { color: var(--accent); font-weight: 600; }

    @media (max-width: 640px) {
      .search-input, .search-input:focus { width: 100%; font-size: 16px; }
      .search-box, .controls-right { width: 100%; }
      .search-kbd { display: none; }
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
      height: 36px; padding: 0 14px; border-radius: 999px; cursor: pointer;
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
      position: absolute; top: 10px; left: 10px; right: 10px; z-index: 2;
      display: flex; flex-wrap: wrap; gap: 6px;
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
    .media-pill-match { margin-left: auto; color: var(--accent); border-color: rgba(74, 222, 128, 0.55); background: rgba(10, 22, 16, 0.85); }
    .media-pill-match[hidden] { display: none; }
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

    .seo-footer {
      margin-top: 48px; padding-top: 24px; border-top: 1px solid rgba(255, 255, 255, 0.07);
      display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 24px;
      font-size: 0.84rem; color: var(--ink-secondary); line-height: 1.55;
    }
    .seo-footer h2 { margin: 0 0 8px; font-size: 0.96rem; color: var(--ink); }
    .seo-footer p { margin: 0 0 10px; }
    .seo-footer a { color: var(--ink); text-decoration: none; font-weight: 600; }
    @media (hover: hover) and (pointer: fine) { .seo-footer a:hover { color: var(--accent); } }

    @media (max-width: 640px) {
      .page-shell { --gutter: max(16px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px)); }
      .hero { padding: 26px 0 16px; }

      /* One line, always. A header that wraps covers the games and jumps when the font loads. */
      .topbar { gap: 10px; }
      .brand, .nav-creators, .nav-cta { flex: none; }
      .nav-links { flex-wrap: nowrap; gap: 10px; min-width: 0; white-space: nowrap; }
      /* The logo already links home. */
      .nav-links .nav-overview, .nav-wide { display: none; }
      .clay-btn, .nav-cta { padding: 0 12px; }
      /* A long Clay handle gives way before anything else does. */
      .clay-btn, #clay-btn-label { min-width: 0; }
      #clay-btn-label { overflow: hidden; text-overflow: ellipsis; }
      .clay-dot { flex: none; }

      /* Categories swipe sideways, search comes first, and the other filters share one line. */
      .controls-row { gap: 8px; }
      .hub-rail {
        position: relative; flex: none; width: calc(100% + 2 * var(--gutter)); margin: 0 calc(-1 * var(--gutter)); padding: 4px var(--gutter);
        flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain;
      }
      .hub-rail::-webkit-scrollbar { display: none; }
      .hub-pill { flex: none; height: 36px; }
      .search-box { order: -1; }
      .search-input, .search-input:focus { height: 44px; }
      .source-select { flex: 1 1 110px; min-width: 0; text-overflow: ellipsis; }
      .source-select, .surprise-btn, .submit-toggle { height: 40px; }
      .resume-rail { margin: 0 calc(-1 * var(--gutter)); padding: 0 var(--gutter) 4px; scroll-padding: 0 var(--gutter); }
    }
    @media (max-width: 374px) {
      .clay-dot { display: none; }
    }
    @media (max-width: 359px) {
      /* The footer links to creators too. */
      .nav-links .nav-creators { display: none; }
    }
    @media (hover: none) {
      .surprise-kbd { display: none; }
    }
    @media (pointer: coarse) {
      .source-select { font-size: 16px; }
      .brand, .nav-creators { padding: 12px 0; margin: -12px 0; }
      .hero-crumb { padding: 14px 0; margin: -14px 0 -4px; }
      .clay-btn, .nav-cta, .hub-pill, .resume-tab, .vibe-chip, .card-save-btn, .taste-mini-btn, .clay-x-btn, .btn-sm { position: relative; }
      .clay-btn::after, .nav-cta::after, .btn-sm::after { content: ''; position: absolute; inset: -6px -3px; }
      .hub-pill::after { content: ''; position: absolute; inset: -4px -3px; }
      .resume-tab::after, .vibe-chip::after, .clay-x-btn::after { content: ''; position: absolute; inset: -8px -3px; }
      .card-save-btn::after { content: ''; position: absolute; inset: -9px; }
      .taste-mini-btn { width: 32px; height: 32px; }
      .taste-card { padding-right: 84px; }
      .vibe-chips { gap: 14px 6px; }
    }
    @media (max-width: 820px) {
      .spotlight { grid-template-columns: 1fr; }
      .spotlight-scrim { background: linear-gradient(180deg, rgba(19, 22, 27, 0) 55%, rgba(19, 22, 27, 0.92) 100%); }
      .spotlight-body { padding: 20px; }
      .seo-footer { grid-template-columns: 1fr; }
    }
    ${isAiMade ? AI_MADE_CSS : ''}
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
        <a class="nav-overview" href="/">Overview</a>
        <a class="nav-creators" href="/creators">Creators</a>
        <button type="button" class="clay-btn" id="clay-account-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="clay-auth-modal">
          <span class="clay-dot" aria-hidden="true"></span>
          <span id="clay-btn-label">Sign in<span class="nav-wide"> with Clay</span></span>
        </button>
        <a href="/#download" class="nav-cta"><span>Get <span class="nav-wide">the </span>app</span></a>
      </nav>
    </header>

    <div class="clay-backdrop" id="clay-modal-backdrop" data-open="0" aria-hidden="true">
      <div class="clay-modal" id="clay-auth-modal" role="dialog" aria-modal="true" aria-labelledby="clay-modal-title">
        <div class="clay-modal-top">
          <h2 class="clay-panel-title" id="clay-modal-title">Login on Clay</h2>
          <button type="button" class="clay-x-btn" id="clay-panel-close" aria-label="Close sign in">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <p class="clay-panel-sub">Sync your Clay.now worlds and shaders to rank what to play next.</p>
        <div class="clay-oauth-stack">
          <a class="clay-oauth-btn clay-oauth-gh" href="${CLAY_API_ORIGIN}/api/v1/auth/github/login?returnTo=${encodeURIComponent(`${origin}/games`)}">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>
            <span>Using Github</span>
          </a>
          <a class="clay-oauth-btn clay-oauth-dc" href="${CLAY_API_ORIGIN}/api/v1/auth/x/login?returnTo=${encodeURIComponent(`${origin}/games`)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            <span>Using X</span>
          </a>
        </div>
        <div class="clay-divider">or preview by handle</div>
        <form class="clay-handle-pill" id="clay-handle-form">
          <input id="clay-handle-input" class="clay-handle-input" type="text" placeholder="@neilsonks" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Clay handle" />
          <button type="submit" class="clay-handle-go" id="clay-analyze-btn">Go →</button>
        </form>
        <p class="clay-status" id="clay-status" role="status" aria-live="polite"></p>
      </div>
    </div>

    <section class="taste-shelf" id="taste-shelf" hidden>
      <div class="taste-head">
        <div>
          <h2 class="taste-title" id="taste-title">Next games for you</h2>
        </div>
        <div class="taste-actions">
          <button type="button" class="btn btn-ghost btn-sm taste-icon-btn" id="taste-refresh-btn" aria-label="Refresh picks" title="Refresh picks">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
          </button>
          <button type="button" class="btn btn-ghost btn-sm" id="taste-signout-btn">Sign out</button>
        </div>
      </div>
      <div class="taste-axes" id="taste-axes"></div>
      <div class="taste-grid" id="taste-grid"></div>
    </section>

    <section class="hero">
      <div>
        ${
          similarTo
            ? `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><a class="hero-crumb" href="/play/${encodeURIComponent(similarTo.anchor.slug)}">← Back to ${escapeHtml(similarTo.anchor.title)}</a><a class="hero-crumb" href="/games">All ${allCount} games</a></div>`
            : category
              ? `<a class="hero-crumb" href="/games">← All ${allCount} games</a>`
              : ''
        }
        <h1>${escapeHtml(heroHeading)}</h1>
        ${heroLead ? `<p class="hero-lead">${escapeHtml(heroLead)}</p>` : ''}
      </div>
    </section>

    ${
      similarTo
        ? ''
        : `<section class="resume-shelf" id="resume-shelf" hidden aria-label="Continue playing and saved games">
      <div class="resume-head">
        <div class="resume-tabs" role="group" aria-label="Library shelf">
          <button type="button" class="resume-tab" id="resume-tab-recent" aria-pressed="true">Continue playing</button>
          <button type="button" class="resume-tab" id="resume-tab-saved" aria-pressed="false">Saved</button>
        </div>
      </div>
      <div class="resume-rail" id="resume-rail"></div>
    </section>
    <script>
      // Hold the shelf's space now. It fills in once the whole list has loaded, and would push the page down then.
      try {
        const has = (key) => JSON.parse(localStorage.getItem(key) || '[]').length > 0;
        if (has('capslock.recentGames.v1') || has('capslock.savedGames.v1')) document.getElementById('resume-shelf').hidden = false;
      } catch {}
    </script>`
    }

    <div class="controls-row">
      ${categoryNavHtml}
      <div class="controls-right">
        <select id="source-filter" class="source-select" aria-label="Filter by source">
          <option value="all">All sources (${games.length})</option>
          ${webCount > 0 ? `<option value="web">Web (${webCount})</option>` : ''}
          ${spawnCount > 0 ? `<option value="spawn">Spawn (${spawnCount})</option>` : ''}
          ${itchCount > 0 ? `<option value="itch">itch.io (${itchCount})</option>` : ''}
          ${clayCount > 0 ? `<option value="clay">Clay (${clayCount})</option>` : ''}
          ${liveCount > 0 ? `<option value="live">Live sliders (${liveCount})</option>` : ''}
          ${hostedCount > 0 ? `<option value="bundle">Hosted (${hostedCount})</option>` : ''}
        </select>
        <div class="search-box">
          <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="game-search" class="search-input" type="search" enterkeyhint="search" value="${escapeHtml(initialQuery)}" placeholder="Search by vibe or title..." autocomplete="off" aria-label="Search games semantically or by title" />
          <span class="search-kbd" aria-hidden="true">/</span>
          <div class="vibe-popover" id="vibe-popover" hidden>
            <p class="vibe-popover-label">Search by mood, squad, or time</p>
            <div class="vibe-chips">
              <button type="button" class="vibe-chip" data-vibe="5 min break">5 min break</button>
              <button type="button" class="vibe-chip" data-vibe="co-op with friends">co-op with friends</button>
              <button type="button" class="vibe-chip" data-vibe="chill driving">chill driving</button>
              <button type="button" class="vibe-chip" data-vibe="retro roguelike">retro roguelike</button>
            </div>
          </div>
        </div>
        <button type="button" class="surprise-btn" id="surprise-btn" title="Surprise me (press R)">
          <span>Random</span>
          <span class="surprise-kbd" aria-hidden="true">R</span>
        </button>
        <button type="button" class="submit-toggle" id="toggle-submit" aria-expanded="false" aria-controls="submit-panel">
          <span>+ Add</span>
        </button>
      </div>
    </div>

    <div class="search-telemetry tabular" id="search-telemetry" hidden>
      <span id="search-telemetry-text"></span>
      <span id="search-telemetry-mode"></span>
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
        <button type="submit" class="btn btn-primary" id="publish-btn">Submit game</button>
      </div>
      <p class="submit-help">Free to submit. We review every game before it appears on CAPSLOCK.</p>
      <p class="submit-status" id="publish-msg" role="status" aria-live="polite"></p>
    </form>

    ${featuredHtml}

    <section class="grid" id="games-grid">
      ${cardsHtml}
    </section>

    <div class="empty-state" id="empty-state" hidden>
      <p>No games match this query yet.</p>
      <button type="button" class="btn btn-secondary" id="reset-filter">Show all games</button>
    </div>

    ${isAiMade ? renderAiMadeNotes(games, escapeHtml) : ''}

    <footer class="seo-footer">
      <div>
        <h2>Play free browser games, no download required</h2>
        <p>Every game on CAPSLOCK runs directly in your browser with zero installs or launcher bloat. Install the native <a href="/#download">CAPSLOCK app</a> on macOS, Windows, or Linux/Omarchy to launch any title from your Caps Lock key with encrypted squad voice.</p>
      </div>
      <div>
        <h2>Open web discovery</h2>
        <p>See the <a href="/creators">top game creators</a>. Powered by <a href="/.well-known/capslock.json">capslock/0.1</a>, Cloudflare Workers AI semantic embeddings, and <a href="https://clay.now" target="_blank" rel="noopener">Clay.now</a> creative taste profiles. Machine-readable catalog at <a href="/llms.txt">/llms.txt</a> and <a href="/sitemap.xml">/sitemap.xml</a>.</p>
      </div>
      <div>
        <h2>What we count</h2>
        <p>We count which games get played, for how long, how well they load, what people search for, which links to other platforms they click, how many finish a daily goal, and how many people download CAPSLOCK or share it on X, so we know what to add and what to fix. No names, emails, or IP addresses are stored. Turn on Do Not Track or Global Privacy Control in your browser and we count nothing. <a href="/privacy">Privacy</a></p>
      </div>
    </footer>
  </div>

  <script>
    ${LIVE_PREVIEW_ENGINE_JS}

    // --- 1. Ultra-Fast Foundry Bitmask Local Search + Semantic Edge Fusion ---
    const sourceFilter = document.getElementById('source-filter');
    const grid = document.getElementById('games-grid');
    const cards = Array.from(document.querySelectorAll('.card'));
    const spotlight = document.querySelector('.spotlight');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('game-search');
    const telemetry = document.getElementById('search-telemetry');
    const telemetryText = document.getElementById('search-telemetry-text');
    const telemetryMode = document.getElementById('search-telemetry-mode');

    function asciiMask(str) {
      let lo = 0, hi = 0;
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        if (c >= 97 && c <= 122) lo |= (1 << (c - 97));
        else if (c >= 48 && c <= 57) hi |= (1 << (c - 48));
      }
      return [lo, hi];
    }

    const indexedCards = cards.map((el) => {
      const slug = el.getAttribute('data-slug') || '';
      const title = el.getAttribute('data-title') || '';
      const hay = el.getAttribute('data-search') || '';
      const [lo, hi] = asciiMask(hay);
      return {
        el,
        idx: Number(el.getAttribute('data-idx') || 0),
        slug,
        title,
        hay,
        lo,
        hi,
        src: el.getAttribute('data-source') || '',
        plat: el.getAttribute('data-platform') || '',
        live: el.getAttribute('data-live') === '1',
        matchPill: el.querySelector('.media-pill-match'),
      };
    });

    let activeFilter = 'all';
    let semanticTimer = 0;
    let semanticReqId = 0;
    let semanticHitsMap = new Map();
    let shownCount = 0;
    let directMatchCount = 0;

    function passesFilter(item, filter) {
      if (filter === 'all') return true;
      if (filter === 'live') return item.live;
      if (filter === 'spawn') return item.plat === 'spawn';
      if (filter === 'itch') return item.plat === 'itch';
      if (filter === 'web') return item.src === 'url' && item.plat !== 'itch' && item.plat !== 'spawn';
      return item.src === filter;
    }

    function applyFilterAndRank(filter, useSemantic) {
      const t0 = performance.now();
      activeFilter = filter;
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
      if (sourceFilter && sourceFilter.value !== filter) sourceFilter.value = filter;

      if (!useSemantic) semanticHitsMap.clear();
      const [qLo, qHi] = asciiMask(q);
      const tokens = q ? q.split(/[^a-z0-9]+/).filter(Boolean) : [];

      let visibleCount = 0;
      let directMatches = 0;
      if (spotlight) {
        const spotItem = {
          src: spotlight.getAttribute('data-source') || '',
          plat: spotlight.getAttribute('data-platform') || '',
          live: spotlight.getAttribute('data-live') === '1',
        };
        const spotHay = spotlight.getAttribute('data-search') || '';
        const spotSlug = spotlight.getAttribute('data-slug') || '';
        const showSpot =
          passesFilter(spotItem, filter) &&
          (!q || spotHay.includes(q) || semanticHitsMap.has(spotSlug));
        spotlight.style.display = showSpot ? '' : 'none';
        if (showSpot) visibleCount++;
        if (q && showSpot && spotHay.includes(q)) directMatches++;
      }

      const scored = [];
      for (const item of indexedCards) {
        if (!passesFilter(item, filter)) {
          item.el.style.display = 'none';
          if (item.matchPill) item.matchPill.hidden = true;
          continue;
        }
        if (!q) {
          item.el.style.display = '';
          if (item.matchPill) item.matchPill.hidden = true;
          scored.push({ item, score: -item.idx });
          visibleCount++;
          continue;
        }

        let localScore = 0;
        if ((item.lo & qLo) === qLo && (item.hi & qHi) === qHi) {
          if (item.title === q) localScore = 100;
          else if (item.title.startsWith(q)) localScore = 90;
          else if (item.title.includes(q)) localScore = 76;
          else if (item.hay.includes(q)) localScore = 58;
          else if (tokens.length > 1) {
            let hits = 0;
            for (const tk of tokens) {
              if (item.hay.includes(tk)) hits++;
            }
            if (hits === tokens.length) localScore = 48;
          }
        }

        if (localScore > 0) directMatches++;
        const sem = semanticHitsMap.get(item.slug);
        if (localScore > 0 || sem) {
          const finalScore = sem ? Math.max(localScore, sem.matchPct) + (localScore > 0 ? 15 : 0) : localScore;
          item.el.style.display = '';
          if (item.matchPill) {
            if (sem && sem.matchKind === 'semantic') {
              item.matchPill.textContent = sem.matchPct + '% vibe';
              item.matchPill.hidden = false;
            } else if (sem && sem.matchPct >= 75) {
              item.matchPill.textContent = sem.matchPct + '% match';
              item.matchPill.hidden = false;
            } else {
              item.matchPill.hidden = true;
            }
          }
          scored.push({ item, score: finalScore });
          visibleCount++;
        } else {
          item.el.style.display = 'none';
          if (item.matchPill) item.matchPill.hidden = true;
        }
      }

      if (grid) {
        scored.sort((a, b) => b.score - a.score);
        const frag = document.createDocumentFragment();
        for (const s of scored) frag.appendChild(s.item.el);
        grid.appendChild(frag);
      }

      shownCount = visibleCount;
      directMatchCount = directMatches;
      if (emptyState) emptyState.hidden = visibleCount > 0;
      const elapsed = Math.max(0.05, performance.now() - t0);
      if (telemetry && telemetryText && telemetryMode) {
        if (!q) {
          telemetry.hidden = true;
        } else {
          telemetry.hidden = false;
          telemetryText.innerHTML = '<strong>' + visibleCount + '</strong> ' + (visibleCount === 1 ? 'game' : 'games') + ' for "' + q.replace(/</g, '&lt;') + '"';
          if (!useSemantic) {
            telemetryMode.textContent = elapsed.toFixed(2) + ' ms · local bitmask';
          }
        }
      }
    }

    // Log a search once the person has stopped typing, not once per keystroke.
    let searchLogTimer = 0;
    let lastLoggedSearch = '';
    function logSearchNow() {
      window.clearTimeout(searchLogTimer);
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase().slice(0, 64);
      if (q.length < 2 || q === lastLoggedSearch || !window.__capslockTrack) return;
      lastLoggedSearch = q;
      // With a source filter on, "no match" says nothing about the whole catalog.
      window.__capslockTrack('search', q, String(shownCount), activeFilter === 'all' ? directMatchCount : undefined);
    }
    function scheduleSearchLog() {
      window.clearTimeout(searchLogTimer);
      searchLogTimer = window.setTimeout(logSearchNow, 1200);
    }
    document.addEventListener('click', (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href*="/play/"]') : null;
      const card = link ? link.closest('[data-slug]') : null;
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase().slice(0, 64);
      if (!card || q.length < 2) return;
      logSearchNow();
      if (window.__capslockTrack) window.__capslockTrack('search_pick', card.getAttribute('data-slug'), q);
    }, { capture: true, passive: true });

    async function runSemanticEdgeSearch(rawQ) {
      const q = rawQ.trim();
      if (q.length < 3) return;
      const reqId = ++semanticReqId;
      try {
        const res = await fetch('/api/v1/search?q=' + encodeURIComponent(q) + '&limit=48');
        if (reqId !== semanticReqId || !res.ok) return;
        const data = await res.json();
        if (!data.ok || !Array.isArray(data.hits)) return;
        semanticHitsMap = new Map(data.hits.map((h) => [h.slug, h]));
        applyFilterAndRank(activeFilter, true);
        if (telemetryMode && q === (searchInput ? searchInput.value.trim() : '')) {
          telemetryMode.textContent =
            data.elapsedMs + ' ms · ' + (data.mode === 'hybrid' ? 'Workers AI semantic (' + data.vectorCount + ' vectors)' : 'edge lexical');
        }
      } catch {
        // local bitmask results already shown
      }
    }

    if (sourceFilter) {
      sourceFilter.addEventListener('change', () => applyFilterAndRank(sourceFilter.value || 'all', semanticHitsMap.size > 0));
    }

    if (searchInput) {
      const vibePopover = document.getElementById('vibe-popover');
      function updateVibePopover() {
        if (!vibePopover) return;
        vibePopover.hidden = !(document.activeElement === searchInput && searchInput.value.trim().length === 0);
      }
      searchInput.addEventListener('focus', updateVibePopover);
      searchInput.addEventListener('blur', () => window.setTimeout(() => { if (vibePopover) vibePopover.hidden = true; }, 140));
      if (vibePopover) {
        vibePopover.querySelectorAll('[data-vibe]').forEach((chip) => {
          chip.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const q = chip.getAttribute('data-vibe') || '';
            searchInput.value = q;
            vibePopover.hidden = true;
            applyFilterAndRank(activeFilter, false);
            runSemanticEdgeSearch(q);
            scheduleSearchLog();
          });
        });
      }
      searchInput.addEventListener('input', () => {
        const val = searchInput.value;
        updateVibePopover();
        applyFilterAndRank(activeFilter, false);
        scheduleSearchLog();
        window.clearTimeout(semanticTimer);
        if (val.trim().length >= 3) {
          semanticTimer = window.setTimeout(() => runSemanticEdgeSearch(val), 150);
        }
      });
      if (searchInput.value.trim().length > 0) {
        applyFilterAndRank('all', false);
        runSemanticEdgeSearch(searchInput.value);
        scheduleSearchLog();
      }
    }

    // --- 1b. Continue Playing, Saved Shelf, Random (R) & Keyboard Arcade Nav ---
    ${RENAMED_GAMES_JS}
    const RECENT_KEY = 'capslock.recentGames.v1';
    const SAVED_KEY = 'capslock.savedGames.v1';
    const DISMISSED_KEY = 'capslock.dismissedTaste.v1';
    function readJsonList(key) {
      try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
    }
    function writeJsonList(key, list) {
      try { localStorage.setItem(key, JSON.stringify(list)); } catch {}
    }
    const cardCatalogBySlug = new Map();
    cards.forEach((c) => {
      const slug = c.getAttribute('data-slug');
      if (slug) {
        cardCatalogBySlug.set(slug, {
          slug,
          title: c.getAttribute('data-display-title') || slug,
          thumb: c.getAttribute('data-thumb') || '',
          url: c.querySelector('a.card-hit')?.getAttribute('href') || ('/play/' + encodeURIComponent(slug)),
        });
      }
    });

    const resumeShelf = document.getElementById('resume-shelf');
    const resumeRail = document.getElementById('resume-rail');
    const tabRecent = document.getElementById('resume-tab-recent');
    const tabSaved = document.getElementById('resume-tab-saved');
    let resumeMode = 'recent';

    function syncSaveButtons() {
      const savedSet = new Set(readJsonList(SAVED_KEY).map((x) => (typeof x === 'string' ? x : x.slug)));
      document.querySelectorAll('.card-save-btn').forEach((btn) => {
        const s = btn.getAttribute('data-save-slug') || '';
        btn.setAttribute('aria-pressed', savedSet.has(s) ? 'true' : 'false');
      });
    }

    function renderResumeShelf() {
      if (!resumeShelf || !resumeRail) return;
      const recents = readJsonList(RECENT_KEY);
      const saved = readJsonList(SAVED_KEY);
      if (recents.length === 0 && saved.length === 0) {
        resumeShelf.hidden = true;
        return;
      }
      if (resumeMode === 'recent' && recents.length === 0 && saved.length > 0) resumeMode = 'saved';
      if (resumeMode === 'saved' && saved.length === 0 && recents.length > 0) resumeMode = 'recent';
      if (tabRecent) {
        tabRecent.setAttribute('aria-pressed', resumeMode === 'recent' ? 'true' : 'false');
        tabRecent.textContent = recents.length > 0 ? 'Continue playing (' + recents.length + ')' : 'Continue playing';
      }
      if (tabSaved) {
        tabSaved.setAttribute('aria-pressed', resumeMode === 'saved' ? 'true' : 'false');
        tabSaved.textContent = saved.length > 0 ? 'Saved (' + saved.length + ')' : 'Saved';
      }
      const list = (resumeMode === 'saved' ? saved : recents).slice(0, 10);
      resumeRail.innerHTML = list
        .map((entry) => {
          const slug = typeof entry === 'string' ? entry : entry.slug;
          const meta = cardCatalogBySlug.get(slug) || (typeof entry === 'object' ? entry : { slug, title: slug, thumb: '', url: '/play/' + encodeURIComponent(slug) });
          const img = meta.thumb ? '<img src="' + String(meta.thumb).replace(/"/g, '&quot;') + '" alt="" loading="lazy" onerror="this.remove()" />' : '';
          return '<a class="resume-item" href="' + String(meta.url || ('/play/' + encodeURIComponent(slug))).replace(/"/g, '&quot;') + '">' +
            '<span class="resume-thumb">' + img + '</span>' +
            '<span class="resume-title">' + String(meta.title || slug).replace(/</g, '&lt;') + '</span>' +
          '</a>';
        })
        .join('');
      resumeShelf.hidden = false;
    }

    function toggleSaveSlug(slug, title, thumb) {
      if (!slug) return false;
      const list = readJsonList(SAVED_KEY);
      const idx = list.findIndex((x) => (typeof x === 'string' ? x : x.slug) === slug);
      let nextSaved = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        const meta = cardCatalogBySlug.get(slug);
        list.unshift({ slug, title: title || meta?.title || slug, thumb: thumb || meta?.thumb || '', url: '/play/' + encodeURIComponent(slug) });
        nextSaved = true;
      }
      writeJsonList(SAVED_KEY, list.slice(0, 40));
      syncSaveButtons();
      renderResumeShelf();
      return nextSaved;
    }

    document.querySelectorAll('.card-save-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleSaveSlug(btn.getAttribute('data-save-slug') || '');
      });
    });
    if (tabRecent) tabRecent.addEventListener('click', () => { resumeMode = 'recent'; renderResumeShelf(); });
    if (tabSaved) tabSaved.addEventListener('click', () => { resumeMode = 'saved'; renderResumeShelf(); });
    syncSaveButtons();
    renderResumeShelf();

    function pickRandomGame() {
      const visible = cards.filter((c) => c.style.display !== 'none');
      if (visible.length === 0) return;
      const pool = visible.slice(0, Math.min(60, visible.length));
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      const href = chosen?.querySelector('a.card-hit')?.getAttribute('href');
      if (href) window.location.href = href;
    }
    const surpriseBtn = document.getElementById('surprise-btn');
    if (surpriseBtn) surpriseBtn.addEventListener('click', pickRandomGame);

    let kbIdx = -1;
    function getVisibleCards() {
      return Array.from(grid ? grid.querySelectorAll('.card') : []).filter((c) => c.style.display !== 'none');
    }
    function setKbFocus(nextIdx) {
      const vis = getVisibleCards();
      vis.forEach((c) => c.removeAttribute('data-kb'));
      if (vis.length === 0 || nextIdx < 0) { kbIdx = -1; return; }
      kbIdx = Math.max(0, Math.min(vis.length - 1, nextIdx));
      const target = vis[kbIdx];
      target.setAttribute('data-kb', '1');
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    window.addEventListener('keydown', (e) => {
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '');
      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInput?.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (document.activeElement === searchInput && searchInput) {
          searchInput.value = '';
          searchInput.blur();
          semanticHitsMap.clear();
          applyFilterAndRank(activeFilter, false);
        }
        setKbFocus(-1);
        return;
      }
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        pickRandomGame();
        return;
      }
      if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        const vis = getVisibleCards();
        if (vis.length === 0) return;
        e.preventDefault();
        const cols = grid ? Math.max(1, Math.round(grid.clientWidth / 292)) : 3;
        if (kbIdx < 0) { setKbFocus(0); return; }
        if (e.key === 'ArrowRight') setKbFocus(kbIdx + 1);
        else if (e.key === 'ArrowLeft') setKbFocus(kbIdx - 1);
        else if (e.key === 'ArrowDown') setKbFocus(kbIdx + cols);
        else if (e.key === 'ArrowUp') setKbFocus(kbIdx - cols);
      } else if (e.key === 'Enter' && kbIdx >= 0) {
        const vis = getVisibleCards();
        const href = vis[kbIdx]?.querySelector('a.card-hit')?.getAttribute('href');
        if (href) window.location.href = href;
      } else if ((e.key === 'p' || e.key === 'P') && kbIdx >= 0) {
        const vis = getVisibleCards();
        const pinUri = vis[kbIdx]?.getAttribute('data-pin');
        if (pinUri) window.location.href = pinUri;
      }
    });

    const resetBtn = document.getElementById('reset-filter');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        semanticHitsMap.clear();
        applyFilterAndRank('all', false);
      });
    }

    // --- 2. Clay.now Account Modal, Seamless clay.now Auto-SSO & Taste Shelf ---
    const CLAY_STORAGE_KEY = 'capslock.clayAccount.v1';
    const CLAY_SIGNOUT_KEY = 'capslock.claySignedOut.v1';
    const CLAY_SSO_CHECKED_KEY = 'capslock.claySsoChecked.v1';
    const CLAY_OPEN_AFTER_SSO_KEY = 'capslock.openClayAfterSso.v1';
    const CLAY_SSO_CHECK_URL = '${CLAY_API_ORIGIN}/api/v1/auth/sso/check?returnTo=${encodeURIComponent(`${origin}/games`)}';
    const clayBtn = document.getElementById('clay-account-btn');
    const clayBtnLabel = document.getElementById('clay-btn-label');
    // Phones only show the first part, so the header stays on one line.
    function setClayLabel(text, wideText) {
      if (!clayBtnLabel) return;
      const wide = document.createElement('span');
      wide.className = 'nav-wide';
      wide.textContent = wideText;
      clayBtnLabel.replaceChildren(text, wide);
    }
    const clayBackdrop = document.getElementById('clay-modal-backdrop');
    const clayClose = document.getElementById('clay-panel-close');
    const clayForm = document.getElementById('clay-handle-form');
    const clayHandleInput = document.getElementById('clay-handle-input');
    const clayAnalyzeBtn = document.getElementById('clay-analyze-btn');
    const clayStatus = document.getElementById('clay-status');
    const tasteShelf = document.getElementById('taste-shelf');
    const tasteTitle = document.getElementById('taste-title');
    const tasteSummary = document.getElementById('taste-summary');
    const tasteAxes = document.getElementById('taste-axes');
    const tasteGrid = document.getElementById('taste-grid');
    const tasteRefreshBtn = document.getElementById('taste-refresh-btn');
    const tasteSwitchBtn = document.getElementById('taste-switch-btn');
    const tasteSignoutBtn = document.getElementById('taste-signout-btn');

    function setClayModalOpen(open) {
      if (!clayBackdrop) return;
      clayBackdrop.setAttribute('data-open', open ? '1' : '0');
      clayBackdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
      clayBtn?.setAttribute('aria-expanded', String(open));
      if (open && clayHandleInput) setTimeout(() => clayHandleInput.focus(), 80);
    }

    function readClaySession() {
      try {
        const raw = localStorage.getItem(CLAY_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }
    function writeClaySession(val) {
      try {
        if (!val) localStorage.removeItem(CLAY_STORAGE_KEY);
        else {
          localStorage.setItem(CLAY_STORAGE_KEY, JSON.stringify(val));
          sessionStorage.removeItem(CLAY_SIGNOUT_KEY);
        }
      } catch {
        // ignore
      }
    }

    function escapeInline(str) {
      return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function presetForRec(rec) {
      const hay = (rec.slug + ' ' + rec.title + ' ' + rec.tagline).toLowerCase();
      if (hay.includes('flight') || hay.includes('slipstream') || hay.includes('swing')) return 'flight';
      if (hay.includes('sand') || hay.includes('swarm') || hay.includes('automata')) return 'automaton';
      if (hay.includes('fluid') || hay.includes('ocean') || hay.includes('jelly')) return 'jelly';
      if (hay.includes('prism') || hay.includes('crystal') || hay.includes('isles')) return 'prism';
      if (hay.includes('neon') || hay.includes('dash') || hay.includes('runner')) return 'runner';
      return 'sanctuary';
    }
    function seedForSlug(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    }

    function renderTasteShelf(data) {
      if (!tasteShelf || !tasteTitle || !tasteAxes || !tasteGrid) return;
      tasteTitle.textContent = 'Next games for @' + data.profile.handle;
      tasteAxes.innerHTML = (data.tasteAxes || [])
        .map((a) => '<span class="tag">' + escapeInline(a) + '</span>')
        .join('');
      const savedSet = new Set(readJsonList(SAVED_KEY).map((x) => (typeof x === 'string' ? x : x.slug)));
      tasteGrid.innerHTML = (data.recommendations || [])
        .map((rec) => {
          const preset = presetForRec(rec);
          const seed = seedForSlug(rec.slug || rec.title);
          const img = rec.thumbnailUrl
            ? '<img src="' + escapeInline(rec.thumbnailUrl) + '" alt="" loading="lazy" onload="this.parentElement&&(this.parentElement.dataset.hasPhoto=1)" onerror="this.remove()" />'
            : '';
          const isSaved = savedSet.has(rec.slug);
          return (
            '<div class="taste-card-wrap">' +
              '<a class="taste-card" href="' + escapeInline(rec.playPageUrl) + '">' +
                '<div class="taste-thumb">' +
                  '<canvas class="live-preview-canvas" width="164" height="124" data-preset="' + preset + '" data-seed="' + seed + '" aria-hidden="true"></canvas>' +
                  img +
                '</div>' +
                '<div class="taste-meta">' +
                  '<div class="taste-card-top">' +
                    '<span class="taste-card-title">' + escapeInline(rec.title) + '</span>' +
                    '<span class="taste-match tabular">' + rec.matchPct + '% match</span>' +
                  '</div>' +
                  '<p class="taste-reason">' + escapeInline(rec.reason) + '</p>' +
                '</div>' +
              '</a>' +
              '<div class="taste-card-ctrls">' +
                '<button type="button" class="taste-mini-btn" data-taste-save="' + escapeInline(rec.slug) + '" data-taste-title="' + escapeInline(rec.title) + '" data-taste-thumb="' + escapeInline(rec.thumbnailUrl || '') + '" data-saved="' + (isSaved ? '1' : '0') + '" title="Save pick" aria-label="Save pick">♥</button>' +
                '<button type="button" class="taste-mini-btn" data-taste-skip="' + escapeInline(rec.slug) + '" title="Show different pick" aria-label="Dismiss pick">×</button>' +
              '</div>' +
            '</div>'
          );
        })
        .join('');
      tasteGrid.querySelectorAll('[data-taste-save]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          const s = btn.getAttribute('data-taste-save') || '';
          const nowSaved = toggleSaveSlug(s, btn.getAttribute('data-taste-title') || '', btn.getAttribute('data-taste-thumb') || '');
          btn.setAttribute('data-saved', nowSaved ? '1' : '0');
        });
      });
      tasteGrid.querySelectorAll('[data-taste-skip]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          const s = btn.getAttribute('data-taste-skip') || '';
          if (!s) return;
          const dismissed = readJsonList(DISMISSED_KEY);
          if (!dismissed.includes(s)) dismissed.unshift(s);
          writeJsonList(DISMISSED_KEY, dismissed.slice(0, 30));
          const sess = readClaySession();
          if (sess) loadClayTaste(sess, false);
        });
      });
      tasteShelf.hidden = false;
      setClayLabel('@' + data.profile.handle, ' · Clay');
      if (window.__registerCapslockCanvas) {
        tasteGrid.querySelectorAll('.live-preview-canvas').forEach((c) => window.__registerCapslockCanvas(c));
      }
    }

    async function loadClayTaste(session, refresh) {
      if (!session) return;
      if (clayStatus) {
        clayStatus.style.color = '#a4aebc';
        clayStatus.textContent = 'Analyzing Clay.now taste profile...';
      }
      const headers = {};
      let url = '/api/v1/taste/recommend';
      const params = new URLSearchParams();
      if (session.handle) params.set('handle', session.handle);
      if (refresh) params.set('refresh', '1');
      const dismissed = readJsonList(DISMISSED_KEY).slice(0, 24);
      if (dismissed.length > 0) params.set('exclude', dismissed.join(','));
      const liked = [
        ...readJsonList(SAVED_KEY).map((x) => (typeof x === 'string' ? x : x.slug)),
        ...readJsonList(RECENT_KEY).slice(0, 6).map((x) => (typeof x === 'string' ? x : x.slug)),
      ].filter(Boolean);
      if (liked.length > 0) params.set('liked', Array.from(new Set(liked)).slice(0, 16).join(','));
      if (params.toString()) url += '?' + params.toString();
      if (session.token) headers['Authorization'] = 'Bearer ' + session.token;

      try {
        const res = await fetch(url, { headers });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (clayStatus) {
            clayStatus.style.color = '#f87171';
            clayStatus.textContent = data.error || 'Could not load Clay taste profile.';
          }
          return;
        }
        writeClaySession({ ...session, handle: data.profile.handle });
        renderTasteShelf(data);
        setClayModalOpen(false);
        if (clayStatus) clayStatus.textContent = '';
      } catch {
        if (clayStatus) {
          clayStatus.style.color = '#f87171';
          clayStatus.textContent = 'Could not reach Clay taste engine. Try again.';
        }
      }
    }

    let ssoProbeInFlight = false;
    async function trySilentClaySso() {
      if (ssoProbeInFlight || readClaySession()) return false;
      try { if (sessionStorage.getItem(CLAY_SIGNOUT_KEY) === '1') return false; } catch {}
      ssoProbeInFlight = true;
      try {
        const ssoRes = await fetch('${CLAY_API_ORIGIN}/api/v1/auth/sso', {
          credentials: 'include',
        });
        if (ssoRes.ok) {
          const sso = await ssoRes.json();
          if (sso.authenticated && sso.sessionToken && sso.user?.handle) {
            const sess = { token: sso.sessionToken, handle: sso.user.handle };
            writeClaySession(sess);
            await loadClayTaste(sess, false);
            return true;
          }
        }
      } catch {
        // Silent fallback when third-party cookies are blocked
      } finally {
        ssoProbeInFlight = false;
      }
      return false;
    }

    if (clayBtn) {
      clayBtn.addEventListener('click', async () => {
        const isOpen = clayBackdrop?.getAttribute('data-open') === '1';
        if (isOpen) { setClayModalOpen(false); return; }
        // If not signed in yet, automatically check active clay.now session before showing login
        if (!readClaySession()) {
          if (await trySilentClaySso()) return;
          let checkedTopLevel = false;
          try { checkedTopLevel = sessionStorage.getItem(CLAY_SSO_CHECKED_KEY) === '1'; } catch {}
          if (!checkedTopLevel && navigator.cookieEnabled) {
            try {
              sessionStorage.setItem(CLAY_SSO_CHECKED_KEY, '1');
              sessionStorage.setItem(CLAY_OPEN_AFTER_SSO_KEY, '1');
            } catch {}
            window.location.href = CLAY_SSO_CHECK_URL;
            return;
          }
        }
        setClayModalOpen(true);
      });
    }
    if (clayClose) clayClose.addEventListener('click', () => setClayModalOpen(false));
    if (clayBackdrop) {
      clayBackdrop.addEventListener('click', (e) => {
        if (e.target === clayBackdrop) setClayModalOpen(false);
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && clayBackdrop?.getAttribute('data-open') === '1') {
        setClayModalOpen(false);
      }
    });
    if (clayForm && clayHandleInput) {
      clayForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const handle = clayHandleInput.value.trim().replace(/^@/, '');
        if (!handle) return;
        if (clayAnalyzeBtn) clayAnalyzeBtn.disabled = true;
        await loadClayTaste({ handle }, false);
        if (clayAnalyzeBtn) clayAnalyzeBtn.disabled = false;
      });
    }
    if (tasteRefreshBtn) {
      tasteRefreshBtn.addEventListener('click', () => loadClayTaste(readClaySession(), true));
    }
    if (tasteSwitchBtn) {
      tasteSwitchBtn.addEventListener('click', () => setClayModalOpen(true));
    }
    if (tasteSignoutBtn) {
      tasteSignoutBtn.addEventListener('click', () => {
        writeClaySession(null);
        try { sessionStorage.setItem(CLAY_SIGNOUT_KEY, '1'); } catch {}
        if (tasteShelf) tasteShelf.hidden = true;
        setClayLabel('Sign in', ' with Clay');
      });
    }

    // Complete Clay OAuth redirect (?auth_code=...), restore local session, or auto-detect active clay.now sign-in
    (async function bootClayAccount() {
      const params = new URLSearchParams(window.location.search);
      const authCode = params.get('auth_code');
      const clayHandleParam = params.get('clay');
      if (params.has('clay_sso')) {
        const ssoState = params.get('clay_sso');
        try {
          if (sessionStorage.getItem('capslock.analyticsReturn') === '1') {
            sessionStorage.removeItem('capslock.analyticsReturn');
            window.location.replace('/analytics?clay_sso=' + encodeURIComponent(ssoState || 'none'));
            return;
          }
        } catch {}
        params.delete('clay_sso');
        const clean = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
        window.history.replaceState({}, '', clean);
        try { sessionStorage.setItem(CLAY_SSO_CHECKED_KEY, '1'); } catch {}
        if (ssoState === 'none') {
          let shouldOpen = false;
          try {
            shouldOpen = sessionStorage.getItem(CLAY_OPEN_AFTER_SSO_KEY) === '1';
            sessionStorage.removeItem(CLAY_OPEN_AFTER_SSO_KEY);
          } catch {}
          if (shouldOpen) setClayModalOpen(true);
          return;
        }
      }
      if (authCode) {
        try {
          if (sessionStorage.getItem('capslock.analyticsReturn') === '1') {
            sessionStorage.removeItem('capslock.analyticsReturn');
            window.location.replace('/analytics?auth_code=' + encodeURIComponent(authCode));
            return;
          }
        } catch {}
        params.delete('auth_code');
        const cleanUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
        window.history.replaceState({}, '', cleanUrl);
        try { sessionStorage.removeItem(CLAY_OPEN_AFTER_SSO_KEY); } catch {}
        try {
          const exRes = await fetch('/api/v1/clay/exchange', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ code: authCode }),
          });
          const ex = await exRes.json();
          if (ex.ok && ex.sessionToken && ex.user?.handle) {
            const sess = { token: ex.sessionToken, handle: ex.user.handle };
            writeClaySession(sess);
            await loadClayTaste(sess, false);
            return;
          }
        } catch {
          // ignore
        }
      }
      if (clayHandleParam) {
        await loadClayTaste({ handle: clayHandleParam.replace(/^@/, '') }, false);
        return;
      }
      const existing = readClaySession();
      if (existing && (existing.token || existing.handle)) {
        await loadClayTaste(existing, false);
        return;
      }
      // 1. Silent automatic SSO (instant, zero reload on Chrome/Arc/Edge/Brave)
      if (await trySilentClaySso()) return;
      // 2. If arriving directly from clay.now (even on Safari ITP), auto-sync once
      let signedOut = false;
      let checked = false;
      try {
        signedOut = sessionStorage.getItem(CLAY_SIGNOUT_KEY) === '1';
        checked = sessionStorage.getItem(CLAY_SSO_CHECKED_KEY) === '1';
      } catch {}
      const fromClay = /clay\.now|clay\.wrong\.systems/i.test(document.referrer || '');
      if (fromClay && !signedOut && !checked && navigator.cookieEnabled) {
        try { sessionStorage.setItem(CLAY_SSO_CHECKED_KEY, '1'); } catch {}
        window.location.href = CLAY_SSO_CHECK_URL;
      }
    })();

    // Auto-sync immediately when returning from a clay.now tab where you just signed in
    window.addEventListener('focus', () => { trySilentClaySso(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) trySilentClaySso();
    });

    // --- 3. Add a game panel ---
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
        submitBtn.textContent = 'Submitting...';
        msg.style.color = '#a4aebc';
        msg.textContent = 'Reading the game page...';
        try {
          const res = await fetch('/api/v1/publish/url', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ url: urlInput.value.trim() }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            msg.style.color = '#f87171';
            msg.textContent = data.error || 'Check the URL and try again.';
          } else {
            msg.style.color = '#4ade80';
            msg.textContent = 'Thanks! ' + data.title + ' is waiting for review.';
            urlInput.value = '';
          }
        } catch {
          msg.style.color = '#f87171';
          msg.textContent = 'Could not reach the registry. Check your connection and try again.';
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Submit game';
        }
      });
    }
  </script>
  <script src="/sdk/capslock-analytics.js" defer data-area="${category ? 'CategoryHub' : 'Games'}"></script>
</body>
</html>`;
}

export function renderPlayPageHtml(
  game: FeedGameItem,
  ghosts: GhostRow[],
  today: string,
  opts: PlayPageRenderOptions = {}
): string {
  const origin = (opts.origin || 'https://capslock.run').replace(/\/+$/, '');
  const categories = opts.categories ?? [];
  const relatedGames = opts.relatedGames ?? [];
  const canonicalUrl = `${origin}/play/${encodeURIComponent(game.slug)}`;
  const markdownUrl = `${origin}/play/${encodeURIComponent(game.slug)}.md`;
  const readableDay = formatReadableDate(today);
  const palette = buildBackdropPalette(game.slug, game.sourceKind);
  const preset = classifyPreviewPreset(game);
  const seed = hashSlug(game.slug);
  const aiLabel = aiMadeLabel(game.slug);
  const maker = findProfileByAuthor(game.authorHandle);
  const creator = findCreatorByAuthor(game.authorHandle);
  const guide = findGuide(game.slug);
  const note = phoneNote(game.slug);

  const challenge = opts.challenge ?? null;
  const canPost = opts.canPost ?? false;
  const links = opts.links ?? [];
  // A game with a checked top 10 shows that instead.
  const goal = canPost ? null : goalOfTheDay(opts.goals ?? [], today);
  const shareTitle = challenge ? `${challengeHeadline(challenge)} in ${game.title}. Beat it.` : null;
  const shareImage = challenge ? `${origin}/r/${challenge.id}/card.png` : game.thumbnailUrl;

  const pageTitle = shareTitle ?? `Play ${game.title} Free Online (No Download) | CAPSLOCK`;
  const pageDescription = challenge
    ? `Play ${game.title} free in your browser and send your own score back. No download, no login.`
    : guide
      ? guide.summary
      : `${game.tagline} Play ${game.title} free in your browser with zero download, or open in CAPSLOCK for squad voice.`;

  const jsonLdGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#org`,
        name: 'CAPSLOCK',
        url: origin,
        logo: `${origin}/images/capslock-icon.webp`,
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: origin,
        name: 'CAPSLOCK',
        publisher: { '@id': `${origin}/#org` },
      },
      {
        '@type': ['VideoGame', 'WebApplication'],
        '@id': `${canonicalUrl}#game`,
        name: game.title,
        description: guide?.summary ?? game.tagline,
        url: canonicalUrl,
        ...(links.length > 0 ? { sameAs: links.map((l) => l.url) } : {}),
        image: game.thumbnailUrl || `${origin}/images/ui-play.webp`,
        genre: [game.genre, ...categories.map((c) => c.label)],
        applicationCategory: 'Game',
        operatingSystem: 'Web Browser, macOS, Windows, Linux',
        gamePlatform: ['Web Browser', 'macOS', 'Windows', 'Linux'],
        playMode: hasTag(game, ['multiplayer', 'party', 'co-op', 'coop', 'pvp', 'mmo', 'mmorpg', 'io']) ? ['MultiPlayer', 'SinglePlayer'] : ['SinglePlayer'],
        author: {
          '@type': maker ? profileType(maker) : 'Person',
          ...(maker
            ? { '@id': `${origin}${creatorPath(maker)}#person`, name: maker.name, url: `${origin}${creatorPath(maker)}` }
            : { name: `@${game.authorHandle}` }),
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        isPartOf: { '@id': `${origin}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CAPSLOCK', item: origin },
          { '@type': 'ListItem', position: 2, name: 'Games', item: `${origin}/games` },
          ...(categories[0]
            ? [{ '@type': 'ListItem', position: 3, name: categories[0].label, item: `${origin}/games/${categories[0].slug}` }]
            : []),
          { '@type': 'ListItem', position: categories[0] ? 4 : 3, name: game.title, item: canonicalUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Does ${game.title} require a download?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `No. ${game.title} runs directly in your web browser for free with zero download. You can also open it via ${game.portalUri} inside the native CAPSLOCK overlay for full-screen focus and squad voice.`,
            },
          },
          ...(offersRemix(game.slug)
            ? [
                {
                  '@type': 'Question',
                  name: `Can I remix ${game.title}?`,
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text:
                      game.sourceKind === 'clay'
                        ? `Yes. ${game.title} runs on Clay.now, where you can remix it in one click.`
                        : `CAPSLOCK can start a new Clay.now project inspired by ${game.title}. It does not change or copy the original game.`,
                  },
                },
              ]
            : []),
          ...(guide
            ? [
                {
                  '@type': 'Question',
                  name: `Can you play ${game.title} on a phone?`,
                  acceptedAnswer: { '@type': 'Answer', text: guide.phone },
                },
              ]
            : []),
          ...(usesDailySeed(game.slug)
            ? [
                {
                  '@type': 'Question',
                  name: `Does ${game.title} have a daily seed?`,
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: `Yes. Everyone who plays ${game.title} on CAPSLOCK on ${today} gets the same course.`,
                  },
                },
              ]
            : []),
        ],
      },
    ],
  };

  const ghostSectionHtml =
    ghosts.length > 0
      ? `
        <div class="ghost-box">
          <div class="ghost-head tabular">
            <span>Today’s ghosts</span>
            <span>Seed ${escapeHtml(today)}</span>
          </div>
          ${ghosts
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
            .join('')}
        </div>`
      : '';

  // Only sites that allow framing. Clay, Spawn, and most portals refuse it
  // (X-Frame-Options or frame-ancestors) and would show a blank box, so they open in a tab.
  // Each one was played inside the page in Chrome before it was added. Left out on purpose:
  // games that ask to be played on their own site (Slow Roads, Cookie Clicker, Worldle, Flagle, Travle,
  // LoLdle, TimeGuessr, Pokemon Showdown), and games that never start, need a login or a human check.
  const EMBEDDABLE_SLUGS = new Set([
    'sandspiel',
    'hexgl',
    'suika-web',
    'bruno-simon',
    'lusion-labs',
    'universal-paperclips',
    'a-dark-room',
    'townscaper-web',
    'zubspace',
    'shapez-io',
    'codenames',
    'costcodle',
    'deadshot',
    'diep',
    'ev-io',
    'florr',
    'framed',
    'gartic-phone',
    'globle',
    'guessthe-game',
    'kirka-io',
    'little-alchemy-2',
    'maptap',
    'minefun-io',
    'minesweeper-online',
    'minute-cryptic',
    'murdle',
    'puzzmo',
    'redactle',
    'sandtris',
    'semantle',
    'skribbl',
    'smash-karts',
    'spotle',
    'squaredle',
    'starblast-io',
    'suroi-io',
    'veck-io',
    'wordbomb-io',
    'worldguessr',
    'alpine-viper',
    'ants-of-empire',
    'apex-zero',
    'arctic-drive',
    'bike-game',
    'black-ice',
    'blade-lab',
    'browser-sport',
    'castle-siege',
    'chennai-madness',
    'coo',
    'deadstock',
    'downhill-world',
    'drone-brawl',
    'dunerace',
    'etna-on-skis',
    'fall-line',
    'falling-cats',
    'first-light',
    'formula-team-manager',
    'formula-tirri',
    'freefall-nyc',
    'fryslan-fun',
    'highacre',
    'hollowcore',
    'initial-midnight',
    'jerusalem-3d',
    'kaido9',
    'kayitta-body-cam-game',
    'keyaki',
    'khaali-taxi',
    'kitesurf',
    'lakewind',
    'ligne-morte',
    'lof-last-on-the-floor',
    'machicolation',
    'midnight-circuit',
    'mote',
    'nava',
    'next-stop-lah',
    'papertrails',
    'pokhara',
    'ride-around-sf',
    'rim-rush',
    'roofline-mx',
    'sakura-pass',
    'saltlight',
    'sindi',
    'slingshot',
    'slopwater',
    'steel-crawlers',
    'ten-fingers',
    'thin-air',
    'tokyo-night-racer',
    'turbo-coast',
    'wakefire',
    'wickhollow',
    'wordville',
    'a-graphic-adventure-collection',
    'amsterdamn',
    'bang-a-rang-d1-jam',
    'bugel',
    'chitte',
    'cinder-sky',
    'cold-smoke',
    'college-hoops',
    'costa-gt-rally',
    'cruising-bones',
    'daily-gami',
    'delta-drift',
    'demolition-derby',
    'exotherm',
    'fellrun',
    'fever-dream',
    'formulazero',
    'hexwreck-arena',
    'holding-point',
    'hollowcast',
    'ion-rush',
    'jetstream',
    'kapunch',
    'kayon',
    'last-chair',
    'last-drop',
    'leapfrog',
    'lego-sky',
    'lowline',
    'model-drift',
    'monaco-grand-prix',
    'not-half-life-3',
    'one-more-run',
    'phaseblade',
    'port-city-2050',
    'ragdoll-havoc',
    'ramhold',
    'ridgeline',
    'road-cycling-tour',
    'rogue-rumble',
    'shattershot',
    'silicon-raid-3d',
    'sky8',
    'snow-rider',
    'soccershooter',
    'songwall',
    'sparrow-palace',
    'starship-game',
    'su-battle-royale',
    'sugar-game',
    'sunny-wings-3d',
    'tarnwake',
    'temple-run-ai-founders',
    'term-sht',
    'the-call-sheet',
    'the-lumen-accord',
    'theogony',
    'tickletron-daily-garden',
    'tide-engine',
    'tiny-osijek',
    'turncoat-royale',
    'val-blanc',
    'vapor-strike',
    'vapor-strike-3d',
    'zero-trace',
    'apex-formula',
    'baller',
    'bishops-gambit-3d',
    'bitume',
    'blockzilla',
    'cape-lookout-golf-club',
    'cayley',
    'curva-ciega',
    'dot-rumble',
    'drift-world',
    'ecotechnotopia',
    'faceoff',
    'fall-line-mont-vireaux',
    'fly-pieter-com',
    'full-send',
    'gliderx',
    'harness-hollow',
    'hollowflux',
    'hounds-of-war',
    'katun-1876',
    'kottbullar-metal',
    'loop-lagoon',
    'petit-goal',
    'polygon-shooter-skybreak',
    'rogue-lith',
    'santas-inference-workshop',
    'slingshot-escape-the-solar-system',
    'sumo-squeeze',
    'tank-daily-boss-duel',
    'tankers',
    'thimblekeep',
    'tiny-skies',
    'vibe-skate',
    'watchmakers-garden',
    'amsterdam-canal-racer',
    'artificial-playground',
    'backrooms-exe',
    'baseball-pinball',
    'big-butt-skateboarding',
    'bike-life',
    'bridge-squad',
    'claybound',
    'crab-park',
    'dirt-line',
    'doodle-district',
    'enhanced-tank-battle',
    'firewood-splitting-simulator',
    'flowline',
    'great-taxi-assignment',
    'grok-pong',
    'hexagon-tunnel-runner',
    'hoppy-pogo',
    'horizon-drive',
    'indiana-bones',
    'isocity',
    'jelly-sub',
    'kappa-sauna',
    'kings-gambit',
    'lanternfall',
    'messenger',
    'metropolis-city-builder',
    'microgames',
    'miettes',
    'neon-scramble',
    'operation-blackout',
    'paint-but',
    'peanuts-and-pistachios',
    'pillow-fight',
    'playglenn',
    'red-panda-vibes',
    'rekill',
    'rex-beach-rampage',
    'rms-titanic',
    'roadster-stunt-arena',
    'rotshot',
    'san-francisco-the-game',
    'sandy-sandworm',
    'starfall',
    'starter-kit-racing',
    'starter-kit-racing-120-cars',
    'starter-kit-racing-endel',
    'sunmere',
    'train-nap',
    'vesperfall',
    'voyage-space-flight',
    'waddle-box',
    'wildbrush',
    'wrong-way-chicken',
    'ww2-dogfight-arena',
    'akina-drift-king',
    'anomaly-arcade',
    'apex-padel-vr',
    'asterism',
    'bee-garden',
    'brushwild',
    'can-it-hold-santa',
    'capybaras-delivering-food',
    'ccs-railroad',
    'divotle',
    'do-not-mix',
    'ev-loong',
    'eyrie',
    'hold-short',
    'iceland-on-car',
    'jianghu',
    'kanso',
    'life-is-binary',
    'longshot',
    'mt-baker',
    'multiworlds',
    'nebula-rush',
    'phantasy-codex-adventure',
    'pocket-brawl',
    'quarantaine',
    'quicky-game',
    'reach-the-relay',
    'ringscape',
    'ship-42',
    'skate-gunner',
    'sky-break-emberfall',
    'snapfc',
    'starglade',
    'stormglass',
    'sundive',
    'survive-the-whiteout',
    'swarm-protocol',
    'swingers',
    'tempo',
    'throne-of-embers',
    'tidefall',
    'toddler-is-loose',
    'up-with-a-stranger',
    'vana-rush',
    'velocity-loop',
    'volvo-240',
    'wandering-isle',
    'wild-tag-rush',
    'winter-command',
    'wrong-meeting',
    'demon-tamers',
    '1on1-jam',
    'banner-chase',
    'bay-pilot',
    'bayline',
    'bridge-e-oo',
    'clickwasher-td',
    'clover-river-highlands',
    'coming-end',
    'desk-to-valley',
    'drift-district',
    'eco-guardian',
    'endless-road',
    'every-last-dog',
    'grand-theft-gpu',
    'grandma-gta',
    'harbor-havoc',
    'hollowlands',
    'kage-shadow-run',
    'kart-maker',
    'lanternwake',
    'light-duty',
    'long-wind',
    'monsoon-rescue',
    'neon-groove',
    'new-york-street-race',
    'nova-lancer',
    'office-printer',
    'one-last-egg',
    'paa-the-eel',
    'pandal',
    'paw-haven',
    'pocketbound',
    'redline-riot',
    'shipsnatch',
    'silverilla-reloaded',
    'sk8r-capys',
    'smashpit',
    'snow-bolt',
    'spellwright',
    'stampede-dash',
    'street3',
    'sunbreak',
    'sunset-city',
    'symblify',
    'tet3d',
    'tiny-god',
    'top-tank',
    'tower-100',
    'vapor-rush-v2',
    'voyage-log',
    'you-fire-me-i-fire-you',
    'avion',
    'beetlejump',
    'bumbana-battle-royale',
    'cable-car-driver',
    'cargo-ship-crane-operator',
    'centerline',
    'copa-pixel-3d',
    'duality',
    'faceshot',
    'final-boss',
    'formula-drip',
    'haldane-4',
    'keep-filming',
    'ketje-rider',
    'last-blue',
    'lemonanza-tycoon',
    'marble-run-gp',
    'mirror-shot',
    'one-good-pot',
    'presort',
    'revracers',
    'san-francisco-parking-simulator',
    'skyletter',
    'slime-escape',
    'slope-bansko',
    'stoke-slopes',
    'the-bad-bunch',
    'the-general-from-france',
    'the-static-fringe',
    'toy-making-chaos',
    'under-the-street',
    'up-shift-creek',
    'way-down',
    'wizards-are-the-worst',
  ]);
  const canInlineEmbed = game.sourceKind === 'bundle' || EMBEDDABLE_SLUGS.has(game.slug);

  const relatedHtml =
    relatedGames.length > 0
      ? `
    <section class="related-panel" aria-labelledby="related-heading">
      <div class="related-head">
        <h2 id="related-heading">More games like ${escapeHtml(game.title)}</h2>
        <a href="/games/like/${encodeURIComponent(game.slug)}">All 18 <span class="related-name">like ${escapeHtml(game.title)} </span>→</a>
      </div>
      <div class="related-grid">
        ${relatedGames
          .map(
            (r) => `
          <a class="related-card" href="${escapeHtml(r.game.playPageUrl)}">
            <div class="related-thumb">
              <canvas class="live-preview-canvas" width="128" height="96" data-preset="${classifyPreviewPreset(r.game)}" data-seed="${hashSlug(r.game.slug)}" aria-hidden="true"></canvas>
              ${
                r.game.thumbnailUrl
                  ? `<img src="${escapeHtml(r.game.thumbnailUrl)}" alt="${escapeHtml(r.game.title)}" loading="lazy" decoding="async" onload="this.parentElement&&(this.parentElement.dataset.hasPhoto=1)" onerror="this.remove()" />`
                  : ''
              }
            </div>
            <div class="related-body">
              <span class="related-title">${escapeHtml(r.game.title)}</span>
              <span class="related-reason">${escapeHtml(r.reason)}</span>
            </div>
          </a>`
          )
          .join('')}
      </div>
    </section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <meta name="theme-color" content="#0b0d10" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDescription)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" type="text/markdown" href="${escapeHtml(markdownUrl)}" title="${escapeHtml(game.title)} Markdown" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${escapeHtml(challenge ? `${origin}/r/${challenge.id}` : canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(pageDescription)}" />
  ${shareImage ? `<meta property="og:image" content="${escapeHtml(shareImage)}" />` : ''}
  ${
    challenge
      ? `<meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="robots" content="noindex, follow" />`
      : ''
  }
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${safeJsonLd(jsonLdGraph)}</script>
  <style>
    ${SHARED_BASE_CSS}

    body {
      display: grid;
      place-items: center;
      padding: clamp(18px, 4vw, 40px) max(18px, env(safe-area-inset-right, 0px)) max(clamp(18px, 4vw, 40px), env(safe-area-inset-bottom, 0px)) max(18px, env(safe-area-inset-left, 0px));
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

    @keyframes modalEnter {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .modal-wrap {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 680px;
    }
    .modal-wrap[data-theater="1"] { max-width: 1120px; }
    @keyframes stageExpand {
      from { opacity: 0.78; transform: scale(0.985); }
      to { opacity: 1; transform: scale(1); }
    }
    .modal-wrap[data-theater="1"] .modal-card {
      animation: stageExpand 180ms var(--ease-out) both;
    }
    .modal-wrap[data-theater="1"] .cover-wrap {
      max-height: 74vh;
      aspect-ratio: 16 / 9;
      border-radius: 0;
    }
    .modal-wrap[data-theater="1"] .top-crumb,
    .modal-wrap[data-theater="1"] .cover-play-affordance { display: none; }
    .theater-bar {
      display: none; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 10px 14px; background: rgba(9, 11, 14, 0.94);
      border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      border-radius: 20px 20px 0 0;
      font-size: 0.78rem;
    }
    .modal-wrap[data-theater="1"] .theater-bar { display: flex; }
    .theater-left, .theater-right { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .theater-title { font-weight: 700; color: var(--ink); }
    .theater-pill {
      position: relative; white-space: nowrap; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.05); color: var(--ink-secondary); text-decoration: none;
      font-family: inherit; font-size: 0.76rem; font-weight: 600; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px;
      transition: transform 140ms var(--ease-out), color 140ms ease, border-color 140ms ease;
    }
    .theater-pill:active { transform: scale(0.97); }
    .theater-pill::after { content: ''; position: absolute; inset: -8px -3px; }
    @media (hover: hover) and (pointer: fine) {
      .theater-pill:hover { color: var(--ink); border-color: rgba(255, 255, 255, 0.28); }
    }
    /* On phones the game takes the whole screen. A 16:9 box in the card is too small to play in. */
    @media (max-width: 760px), (max-height: 500px) and (pointer: coarse) {
      body:has(.modal-wrap[data-theater="1"]) { overflow: hidden; }
      .modal-wrap[data-theater="1"] { position: fixed; inset: 0; z-index: 10; max-width: none; }
      .modal-wrap[data-theater="1"] > :not(.modal-card) { display: none; }
      .modal-wrap[data-theater="1"] .modal-card {
        height: 100%; display: flex; flex-direction: column;
        border: 0; border-radius: 0; background: #090b0e; backdrop-filter: none;
      }
      .modal-wrap[data-theater="1"] .modal-card > :not(.theater-bar):not(.cover-wrap) { display: none; }
      .modal-wrap[data-theater="1"] .cover-wrap {
        flex: 1; min-height: 0; max-height: none; aspect-ratio: auto;
        margin-bottom: env(safe-area-inset-bottom);
      }
      .theater-bar {
        flex-wrap: nowrap; border-radius: 0;
        padding: max(8px, env(safe-area-inset-top, 0px)) max(10px, env(safe-area-inset-right, 0px)) 8px max(10px, env(safe-area-inset-left, 0px));
      }
      .theater-left { min-width: 0; flex: 1; flex-wrap: nowrap; }
      .theater-right { flex-wrap: nowrap; }
      .theater-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .theater-pill { flex: none; }
      #theater-fs-btn { display: none; }
      .theater-bar:has(.theater-target) .theater-pill-text { display: none; }
    }
    .theater-pill-accent {
      background: rgba(74, 222, 128, 0.14);
      color: var(--accent);
      border-color: rgba(74, 222, 128, 0.36);
    }
    @media (hover: hover) and (pointer: fine) {
      .theater-pill-accent:hover {
        color: #86efac;
        background: rgba(74, 222, 128, 0.22);
        border-color: rgba(74, 222, 128, 0.52);
      }
    }

    @keyframes bannerIn {
      from { opacity: 0; transform: translateY(-4px) scale(0.99); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .squad-banner {
      margin-bottom: 16px; padding: 11px 12px 11px 14px; border-radius: 13px;
      background: rgba(74, 222, 128, 0.08); border: 1px solid rgba(74, 222, 128, 0.28);
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      animation: bannerIn 180ms var(--ease-out) both;
    }
    .squad-banner[hidden] { display: none; }
    .squad-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
    .squad-code { font-family: var(--font-mono); font-size: 0.75rem; font-weight: 600; color: var(--accent); letter-spacing: 0.02em; }
    .squad-sub { font-size: 0.79rem; color: var(--ink-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .squad-actions { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; }
    .squad-close {
      width: 28px; height: 28px; padding: 0; border-radius: 999px;
      border: 1px solid transparent; background: transparent; color: var(--ink-muted);
      cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
      transition: background-color 130ms ease, color 130ms ease, transform 130ms var(--ease-out);
    }
    .squad-close:active { transform: scale(0.92); }
    @media (hover: hover) and (pointer: fine) {
      .squad-close:hover { background: rgba(255, 255, 255, 0.08); color: var(--ink); }
    }
    .modal-card {
      position: relative;
      border-radius: 20px;
      overflow: visible;
      background: rgba(15, 18, 23, 0.85);
      backdrop-filter: blur(26px) saturate(160%);
      border: 1px solid rgba(255, 255, 255, 0.13);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.08),
        0 28px 80px rgba(0, 0, 0, 0.56),
        0 8px 24px rgba(0, 0, 0, 0.34);
      animation: modalEnter 160ms var(--ease-out) both;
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
      border-radius: 20px 20px 0 0;
      overflow: hidden;
      background: #0a0c0f;
    }
    .cover-wrap[data-embeddable="1"] { cursor: pointer; }
    .cover-wrap .cover-media,
    .cover-wrap .live-preview-canvas {
      transition: transform 420ms var(--ease-out);
      will-change: transform;
    }
    .cover-melt {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(16, 19, 24, 0) 54%, rgba(16, 19, 24, 0.92) 100%);
      pointer-events: none;
    }
    .cover-play-affordance {
      position: absolute;
      inset: 0;
      z-index: 3;
      display: grid;
      place-items: center;
      pointer-events: none;
      opacity: 0;
      transition: opacity 160ms var(--ease-out);
    }
    .cover-play-disc {
      width: 56px;
      height: 56px;
      border-radius: 999px;
      display: grid;
      place-items: center;
      background: rgba(11, 13, 16, 0.74);
      border: 1px solid rgba(255, 255, 255, 0.24);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      color: var(--ink);
      backdrop-filter: blur(12px);
      transform: scale(0.92);
      transition: transform 180ms var(--ease-out), background-color 150ms ease, border-color 150ms ease;
    }
    @media (hover: hover) and (pointer: fine) {
      .cover-wrap[data-embeddable="1"]:hover .cover-media,
      .cover-wrap[data-embeddable="1"]:hover .live-preview-canvas { transform: scale(1.022); }
      .cover-wrap[data-embeddable="1"]:hover .cover-play-affordance { opacity: 1; }
      .cover-wrap[data-embeddable="1"]:hover .cover-play-disc { transform: scale(1); border-color: rgba(255, 255, 255, 0.34); }
    }
    .cover-wrap[data-embeddable="1"]:active .cover-play-disc { transform: scale(0.95); }
    .cover-wrap[data-embeddable="1"]:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .embed-loader {
      position: absolute;
      inset: 0;
      z-index: 4;
      display: none;
      align-items: center;
      justify-content: center;
      gap: 10px;
      background: rgba(9, 11, 14, 0.72);
      backdrop-filter: blur(10px);
      color: var(--ink-secondary);
      font-family: var(--font-mono);
      font-size: 0.78rem;
      font-weight: 600;
      pointer-events: none;
    }
    .modal-wrap[data-theater="1"] .embed-loader[data-loading="1"] { display: flex; }
    .embed-spinner {
      width: 15px;
      height: 15px;
      border-radius: 999px;
      border: 2px solid rgba(255, 255, 255, 0.16);
      border-top-color: var(--accent);
      animation: spin 680ms linear infinite;
    }
    .inline-embed {
      position: absolute;
      inset: 0;
      z-index: 5;
      width: 100%;
      height: 100%;
      border: 0;
      background: #090b0e;
      opacity: 0;
      transition: opacity 220ms ease;
    }
    .inline-embed[data-ready="1"] { opacity: 1; }

    .body { padding: 20px 26px 24px; }
    .meta-line {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 22px; margin-bottom: 10px;
      font-family: var(--font-mono); font-size: 0.76rem; color: var(--ink-muted);
      /* Each dot hangs in the gap before its item, so the one that would start a new line is cut off here. */
      clip-path: inset(-12px -5px -12px -5px);
    }
    .meta-line > * { position: relative; }
    .meta-line > :not(:first-child, .badge-live)::before {
      content: '·'; position: absolute; left: -22px; width: 22px; text-align: center; color: var(--ink-muted); pointer-events: none;
    }
    .meta-line a { color: var(--ink-secondary); text-decoration: none; transition: color 140ms ease; }
    @media (hover: hover) and (pointer: fine) { .meta-line a:hover { color: var(--ink); } }
    .badge-live {
      display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 999px;
      font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600;
      background: var(--accent-fill); border: 1px solid var(--accent-border); color: var(--accent);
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
      margin: 0 0 20px;
      font-size: 0.94rem;
      line-height: 1.55;
      color: var(--ink-secondary);
      max-width: 58ch;
      text-wrap: pretty;
    }
    .phone-note {
      display: none;
      margin: 0 0 16px;
      padding: 10px 12px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      font-size: 0.86rem;
      line-height: 1.45;
      text-wrap: pretty;
    }
    @media (hover: none) and (pointer: coarse) { .phone-note { display: block; } }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .actions-main {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .actions-utils {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      position: relative;
    }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      height: 42px; padding: 0 18px; border-radius: 999px; text-decoration: none;
      font-weight: 700; font-size: 0.86rem; cursor: pointer; font-family: inherit; white-space: nowrap;
      transition: transform 150ms var(--ease-out), background-color 150ms ease, border-color 150ms ease, color 150ms ease;
    }
    .btn:active { transform: scale(0.97); }
    .btn-primary {
      background: var(--accent); color: var(--accent-ink); border: 0; padding: 0 20px;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.34);
    }
    .btn-primary svg { transition: transform 160ms var(--ease-out); }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.085); color: var(--ink); border: 1px solid rgba(255, 255, 255, 0.15);
    }
    .icon-btn {
      position: relative;
      width: 42px;
      height: 42px;
      padding: 0;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.045);
      color: var(--ink-secondary);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: transform 140ms var(--ease-out), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .icon-btn:active { transform: scale(0.95); }
    .icon-btn[aria-pressed="true"],
    .icon-btn[data-active="1"] {
      color: var(--accent);
      border-color: rgba(74, 222, 128, 0.45);
      background: rgba(74, 222, 128, 0.12);
    }
    @keyframes heartPop {
      0% { transform: scale(1); }
      45% { transform: scale(1.2); }
      100% { transform: scale(1); }
    }
    .icon-btn[aria-pressed="true"] svg.ic-heart {
      fill: currentColor;
      animation: heartPop 240ms var(--ease-out);
    }
    .icon-btn .ic-swap {
      position: relative; width: 16px; height: 16px;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .icon-btn .ic-swap svg {
      position: absolute; inset: 0;
      transition: transform 180ms var(--ease-out), opacity 180ms ease, filter 180ms ease;
    }
    .icon-btn .ic-done { opacity: 0; transform: scale(0.86); filter: blur(2px); }
    .icon-btn[data-active="1"] .ic-base { opacity: 0; transform: scale(0.86); filter: blur(2px); }
    .icon-btn[data-active="1"] .ic-done { opacity: 1; transform: scale(1); filter: blur(0); }

    .util-tip {
      position: absolute;
      bottom: calc(100% + 7px);
      left: 50%;
      transform: translateX(-50%) scale(0.96);
      transform-origin: bottom center;
      padding: 4px 8px;
      border-radius: 7px;
      background: #0d1015;
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: var(--ink);
      font-family: var(--font-sans);
      font-size: 0.72rem;
      font-weight: 600;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transition: opacity 125ms var(--ease-out), transform 125ms var(--ease-out);
      transition-delay: 260ms;
      z-index: 20;
    }
    .actions-utils[data-instant="1"] .util-tip {
      transition-duration: 0ms;
      transition-delay: 0ms;
    }
    @media (hover: hover) and (pointer: fine) {
      .btn-primary:hover { background: #60e893; }
      .btn-primary:hover svg { transform: translateX(2px); }
      .btn-secondary:hover { background: rgba(255, 255, 255, 0.14); border-color: rgba(255, 255, 255, 0.24); }
      .icon-btn:hover { color: var(--ink); border-color: rgba(255, 255, 255, 0.24); background: rgba(255, 255, 255, 0.09); }
      .icon-btn:hover .util-tip,
      .icon-btn:focus-visible .util-tip { opacity: 1; transform: translateX(-50%) scale(1); }
    }

    /* Origin-aware More Popover (scales from trigger bottom-right, never scale(0)) */
    .more-popover {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      z-index: 30;
      min-width: 196px;
      padding: 6px;
      border-radius: 14px;
      background: rgba(19, 23, 29, 0.95);
      backdrop-filter: blur(18px) saturate(150%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.07),
        0 18px 46px rgba(0, 0, 0, 0.60);
      transform-origin: bottom right;
      opacity: 0;
      transform: scale(0.96) translateY(4px);
      pointer-events: none;
      visibility: hidden;
      transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out), visibility 0s linear 150ms;
    }
    .more-popover[data-open="1"] {
      opacity: 1;
      transform: scale(1) translateY(0);
      pointer-events: auto;
      visibility: visible;
      transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out), visibility 0s;
    }
    .more-sep {
      height: 1px;
      margin: 4px 6px;
      background: rgba(255, 255, 255, 0.08);
    }
    .more-item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 9px 10px;
      border-radius: 9px;
      border: 0;
      background: transparent;
      color: var(--ink-secondary);
      text-decoration: none;
      font-family: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      transition: background-color 120ms ease, color 120ms ease, transform 120ms var(--ease-out);
    }
    .more-item:active { transform: scale(0.98); }
    .more-item:focus-visible { outline: none; background: rgba(255, 255, 255, 0.09); color: var(--ink); }
    @media (hover: hover) and (pointer: fine) {
      .more-item:hover { background: rgba(255, 255, 255, 0.08); color: var(--ink); }
    }
    .more-ic-swap {
      position: relative;
      width: 15px;
      height: 15px;
      flex: 0 0 15px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .more-ic-swap svg {
      position: absolute;
      inset: 0;
      transition: transform 180ms var(--ease-out), opacity 180ms ease, filter 180ms ease;
    }
    .more-ic-swap .ic-done { opacity: 0; transform: scale(0.84); filter: blur(2px); }
    .more-item[data-copied="1"] .more-ic-swap .ic-base { opacity: 0; transform: scale(0.84); filter: blur(2px); }
    .more-item[data-copied="1"] .more-ic-swap .ic-done { opacity: 1; transform: scale(1); filter: blur(0); }
    @keyframes labelBlurIn {
      from { filter: blur(2.5px); opacity: 0.45; transform: translateY(2px); }
      to { filter: blur(0); opacity: 1; transform: translateY(0); }
    }
    .icon-btn[aria-expanded="true"] .util-tip { opacity: 0 !important; }
    .more-item-label { display: inline-block; }
    .more-item[data-copied="1"] { color: var(--accent); }
    .more-item[data-copied="1"] .more-item-label {
      animation: labelBlurIn 180ms var(--ease-out) both;
    }

${GAME_LINKS_CSS}
${GAME_GOAL_CSS}
    .ghost-box {
      margin-top: 20px; padding: 14px 16px; border-radius: 14px;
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
    .ghost-line {
      margin-top: 20px; padding-top: 16px; border-top: 1px solid rgba(255, 255, 255, 0.08);
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
      font-family: var(--font-mono); font-size: 0.76rem; color: var(--ink-muted);
    }
    .ghost-line a { color: var(--ink-secondary); text-decoration: none; font-family: var(--font-sans); font-weight: 600; transition: color 140ms ease; }
    @media (hover: hover) and (pointer: fine) { .ghost-line a:hover { color: var(--ink); } }

    .related-panel {
      margin-top: 14px; padding: 18px 20px; border-radius: 20px;
      background: rgba(15, 18, 23, 0.80);
      backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }
    .related-head {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px;
    }
    .related-head h2 { margin: 0; font-size: 0.94rem; font-weight: 700; letter-spacing: -0.015em; }
    .related-head a { color: var(--accent); text-decoration: none; font-size: 0.8rem; font-weight: 600; transition: opacity 140ms ease; }
    @media (hover: hover) and (pointer: fine) { .related-head a:hover { opacity: 0.85; } }
    .related-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .related-card {
      display: flex; align-items: center; gap: 10px; padding: 9px; border-radius: 12px;
      background: rgba(9, 11, 14, 0.56); border: 1px solid rgba(255, 255, 255, 0.08);
      text-decoration: none; color: inherit;
      transition: border-color 150ms ease, transform 150ms var(--ease-out), background-color 150ms ease;
    }
    .related-card:active { transform: scale(0.985); }
    @media (hover: hover) and (pointer: fine) {
      .related-card:hover { border-color: rgba(255, 255, 255, 0.24); background: rgba(20, 24, 30, 0.80); transform: translateY(-1px); }
      .related-card:hover .related-thumb img,
      .related-card:hover .related-thumb canvas { transform: scale(1.05); }
    }
    .related-thumb {
      width: 64px; height: 48px; border-radius: 8px; overflow: hidden; flex: 0 0 64px;
      background: #0d1218; position: relative;
    }
    .related-thumb canvas, .related-thumb img {
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      transition: transform 280ms var(--ease-out);
    }
    .related-thumb img { z-index: 2; }
    .related-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
    .related-title { font-size: 0.85rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .related-reason { display: block; font-size: 0.76rem; color: var(--ink-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @media (max-width: 560px) {
      .related-grid { grid-template-columns: minmax(0, 1fr); }
    }

    @media (prefers-reduced-transparency: reduce) {
      .modal-card, .related-panel, .more-popover { background: #14171c; backdrop-filter: none; }
      .top-crumb { background: #0e1014; backdrop-filter: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .parallax-layer { transform: scale(1.04) !important; }
      .modal-card, .modal-wrap[data-theater="1"] .modal-card, .squad-banner,
      .icon-btn[aria-pressed="true"] svg.ic-heart, .more-item[data-copied="1"] .more-item-label {
        animation: none !important;
      }
      .cover-wrap .cover-media, .cover-wrap .live-preview-canvas,
      .related-thumb img, .related-thumb canvas { transition: none !important; }
    }
    @media (max-width: 560px) {
      .body { padding: 18px 18px 22px; }
      .squad-banner { flex-wrap: wrap; }
      .squad-sub { white-space: normal; }
      /* Play gets the full width. Everything else fits on the line below it. */
      .actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 8px; }
      .actions-main { display: contents; }
      .actions-main .btn-primary { grid-column: 1 / -1; height: 48px; font-size: 0.95rem; }
      .actions-main .btn-secondary { padding: 0 8px; }
      .related-head a { white-space: nowrap; }
      .related-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    }
    @media (max-width: 760px) {
      /* Start at the top. Centering made the card slide up the screen while the page loaded. */
      body { align-items: start; }
    }
    @media (max-width: 374px) {
      .body { padding: 16px 14px 20px; }
      .actions-main .btn-secondary { font-size: 0.8rem; }
    }
    @media (max-width: 349px) {
      .actions { grid-template-columns: minmax(0, 1fr); }
    }
    @media (pointer: coarse) {
      .top-crumb::after { content: ''; position: absolute; inset: -7px -4px; }
      .meta-line a::after { content: ''; position: absolute; inset: -8px -6px; }
      .related-head a, .ghost-line a { padding: 12px 0; margin: -12px 0; }
      .more-item { min-height: 44px; }
      .squad-close { position: relative; }
      .squad-close::after { content: ''; position: absolute; inset: -8px; }
    }
    ${SHEET_CSS}
    ${INSTALL_DRAWER_CSS}
    ${CHALLENGE_CSS}
    ${guide ? GUIDE_CSS : ''}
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

  <main class="modal-wrap" id="modal-wrap" data-theater="0">
    <article class="modal-card" id="play-modal-card">
      <div class="theater-bar" id="theater-bar">
        <div class="theater-left">
          <button type="button" class="theater-pill" id="theater-exit-btn">← Back</button>
          <span class="theater-title">${escapeHtml(game.title)}</span>
          ${renderTheaterTarget(challenge, escapeHtml)}
        </div>
        <div class="theater-right">
          ${canPost ? '<button type="button" class="theater-pill theater-pill-accent" data-post-score>Post score</button>' : ''}
          <button type="button" class="theater-pill" id="theater-fs-btn">Fullscreen</button>
          <a class="theater-pill" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener" aria-label="Open in a new tab">↗ <span class="theater-pill-text">New tab</span></a>
        </div>
      </div>
      <a class="top-crumb" href="/games">← All games</a>
      <div class="cover-wrap" id="hero-cover-wrap" data-embeddable="${canInlineEmbed ? '1' : '0'}" ${canInlineEmbed ? `role="button" tabindex="0" aria-label="Play ${escapeHtml(game.title)} now" data-src="${escapeHtml(game.dailySeedUrl)}"` : ''}>
        ${renderGamePreviewStack(game, true)}
        <div class="cover-melt" aria-hidden="true"></div>
        ${
          canInlineEmbed
            ? `<div class="embed-loader" id="embed-loader" data-loading="0" aria-live="polite"><span class="embed-spinner" aria-hidden="true"></span><span>Loading ${escapeHtml(game.title)}…</span></div><div class="cover-play-affordance" aria-hidden="true"><span class="cover-play-disc"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v14l11-7-11-7z"/></svg></span></div>`
            : ''
        }
      </div>

      <div class="body">
        ${challenge ? renderChallengeBanner(challenge, canPost, escapeHtml) : ''}
        <div class="squad-banner" id="squad-banner" hidden>
          <div class="squad-info">
            <span class="squad-code" id="squad-banner-code"></span>
            <span class="squad-sub">Room link copied · Share with friends</span>
          </div>
          <div class="squad-actions">
            <a class="theater-pill theater-pill-accent" id="squad-join-app" href="${escapeHtml(game.portalUri)}">Join in CAPSLOCK</a>
            <a class="theater-pill" id="squad-join-web" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener">Open in new tab</a>
            <button type="button" class="squad-close" id="squad-close-btn" aria-label="Dismiss squad room">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
        </div>

        <div class="meta-line">
          ${creator ? `<a href="${creatorPath(creator)}">${escapeHtml(creatorName(creator))}</a>` : `<span>@${escapeHtml(game.authorHandle)}</span>`}
          ${categories
            .map(
              (c) =>
                `<a href="/games/${encodeURIComponent(c.slug)}">${escapeHtml(c.shortLabel)}</a>`
            )
            .join('')}
          ${aiLabel ? `<a href="/games/${AI_MADE_HUB_SLUG}">${escapeHtml(aiLabel)}</a>` : ''}
          ${game.hasLiveControls ? '<span class="badge-live">Live sliders</span>' : ''}
        </div>

        <h1>${escapeHtml(game.title)}</h1>
        <p class="tagline">${escapeHtml(game.tagline)}</p>
        ${note ? `<p class="phone-note">${escapeHtml(note)}</p>` : ''}

        <div class="actions">
          <div class="actions-main">
            ${
              canInlineEmbed
                ? `<button type="button" class="btn btn-primary" id="play-now-btn" data-src="${escapeHtml(game.dailySeedUrl)}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
                    <span>${challengePlayLabel(challenge)}</span>
                  </button>`
                : `<a class="btn btn-primary" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener" data-cl-track="browser_play" data-cl-target="${escapeHtml(game.slug)}" data-cl-meta="${escapeHtml(game.platform)}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
                    <span>${challengePlayLabel(challenge)}</span>
                  </a>`
            }
            <a class="btn btn-secondary" href="${escapeHtml(game.portalUri)}" data-cl-track="portal_launch" data-cl-target="${escapeHtml(game.slug)}" data-cl-meta="${escapeHtml(game.platform)}">Open in CAPSLOCK</a>
          </div>

          <div class="actions-utils" id="actions-utils" data-instant="0">
            <button type="button" class="icon-btn" id="squad-invite-btn" data-active="0" aria-label="Squad invite" data-cl-track="copy_link" data-cl-target="${escapeHtml(game.slug)}" data-cl-meta="squad">
              <span class="ic-swap" aria-hidden="true">
                <svg class="ic-base" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                <svg class="ic-done" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              </span>
              <span class="util-tip" id="squad-tip">Squad invite</span>
            </button>

            <button type="button" class="icon-btn" id="play-save-btn" aria-pressed="false" aria-label="Save game">
              <svg class="ic-heart" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              <span class="util-tip" id="save-tip">Save</span>
            </button>

            <button type="button" class="icon-btn" id="more-menu-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="more-popover" aria-label="More actions">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
              <span class="util-tip">More</span>
            </button>

            <div class="more-popover" id="more-popover" role="menu" data-open="0" aria-hidden="true">
              ${
                offersRemix(game.slug)
                  ? `<a class="more-item" role="menuitem" href="${escapeHtml(game.remixUrl)}" target="_blank" rel="noopener" data-cl-track="clay_remix" data-cl-target="${escapeHtml(game.slug)}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 16 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>
                <span>Remix in Clay</span>
              </a>`
                  : ''
              }
              <a class="more-item" role="menuitem" href="${escapeHtml(game.pinUri)}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
                <span>Pin to app</span>
              </a>
              <a class="more-item" role="menuitem" href="${escapeHtml(game.dailySeedUrl)}" target="_blank" rel="noopener" data-cl-track="browser_play" data-cl-target="${escapeHtml(game.slug)}" data-cl-meta="new-tab">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
                <span>Open in new tab</span>
              </a>
              <div class="more-sep" role="separator"></div>
              <button type="button" class="more-item" role="menuitem" id="copy-portal-btn" data-copied="0" data-uri="${escapeHtml(canonicalUrl)}" data-cl-track="copy_link" data-cl-target="${escapeHtml(game.slug)}">
                <span class="more-ic-swap" aria-hidden="true">
                  <svg class="ic-base" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <svg class="ic-done" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                </span>
                <span class="more-item-label" id="copy-portal-label">Copy link</span>
              </button>
            </div>
          </div>
        </div>

        ${renderGameLinks(game.slug, links, escapeHtml)}
        ${goal ? renderGoal({ slug: game.slug, title: game.title, goal, by: maker?.name ?? `@${game.authorHandle}`, today, pageUrl: canonicalUrl }, escapeHtml) : ''}
        ${ghostSectionHtml}
        ${canPost ? renderDailyBoard(game.slug, opts.board ?? [], !challenge || challenge.seed === today, escapeHtml) : ''}
      </div>
    </article>
    ${guide ? renderGuide(guide, game.title, maker && { name: maker.name, path: creatorPath(maker) }, escapeHtml) : ''}
    ${relatedHtml}
  </main>

  ${renderInstallDrawer(game, escapeHtml)}
  ${canPost ? renderChallengeDialog(game, challenge, escapeHtml) : ''}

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

    // Record visit into Continue Playing shelf (localStorage)
    const PLAY_GAME_META = {
      slug: ${safeJsonLd(game.slug)},
      title: ${safeJsonLd(game.title)},
      thumb: ${safeJsonLd(game.thumbnailUrl || '')},
      url: ${safeJsonLd(`/play/${encodeURIComponent(game.slug)}`)},
    };
    ${RENAMED_GAMES_JS}
    const RECENT_KEY = 'capslock.recentGames.v1';
    const SAVED_KEY = 'capslock.savedGames.v1';
    try {
      const recents = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((x) => (typeof x === 'string' ? x : x.slug) !== PLAY_GAME_META.slug);
      recents.unshift(PLAY_GAME_META);
      localStorage.setItem(RECENT_KEY, JSON.stringify(recents.slice(0, 16)));
    } catch {}

    const saveBtn = document.getElementById('play-save-btn');
    const saveTip = document.getElementById('save-tip');
    function syncPlaySave() {
      if (!saveBtn) return;
      let isSaved = false;
      try {
        const list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
        isSaved = Array.isArray(list) && list.some((x) => (typeof x === 'string' ? x : x.slug) === PLAY_GAME_META.slug);
      } catch {}
      saveBtn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
      saveBtn.setAttribute('aria-label', isSaved ? 'Saved' : 'Save game');
      if (saveTip) saveTip.textContent = isSaved ? 'Saved' : 'Save';
    }
    if (saveBtn) {
      syncPlaySave();
      saveBtn.addEventListener('click', () => {
        try {
          const list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
          const arr = Array.isArray(list) ? list : [];
          const idx = arr.findIndex((x) => (typeof x === 'string' ? x : x.slug) === PLAY_GAME_META.slug);
          if (idx >= 0) arr.splice(idx, 1);
          else arr.unshift(PLAY_GAME_META);
          localStorage.setItem(SAVED_KEY, JSON.stringify(arr.slice(0, 40)));
        } catch {}
        syncPlaySave();
      });
    }

    // Skip tooltip delay on adjacent utility buttons once one is hovered (Emil principle)
    const actionsUtils = document.getElementById('actions-utils');
    if (actionsUtils) {
      let instantTimer = 0;
      actionsUtils.addEventListener('pointerenter', () => {
        window.clearTimeout(instantTimer);
        instantTimer = window.setTimeout(() => actionsUtils.setAttribute('data-instant', '1'), 280);
      });
      actionsUtils.addEventListener('pointerleave', () => {
        window.clearTimeout(instantTimer);
        actionsUtils.setAttribute('data-instant', '0');
      });
    }

    // Inline Play Now + Cover click + Fullscreen
    const modalWrap = document.getElementById('modal-wrap');
    const playNowBtn = document.getElementById('play-now-btn');
    const heroWrap = document.getElementById('hero-cover-wrap');
    const theaterExit = document.getElementById('theater-exit-btn');
    const theaterFs = document.getElementById('theater-fs-btn');
    const embedLoader = document.getElementById('embed-loader');
    let activeFrame = null;
    let loadFallbackTimer = 0;
    // How long the game was on screen. Hidden-tab time does not count.
    let playedMs = 0;
    let playVisibleSince = 0;
    // One result per start: how long the game took to load, or that it never did.
    // Browsers report a page that refuses to be embedded as loaded, so those show up as quick exits.
    const LOAD_TIMEOUT_MS = 30000;
    let loadStartedAt = 0;
    let loadCheckTimer = 0;
    let gameLoaded = false;
    let loadReported = false;
    let endReported = false;

    function reportLoad(kind, reason) {
      if (loadReported) return;
      loadReported = true;
      window.clearTimeout(loadCheckTimer);
      if (window.__capslockTrack) {
        window.__capslockTrack(kind, PLAY_GAME_META.slug, reason, Date.now() - loadStartedAt);
      }
    }
    function checkLoadTimeout() {
      if (!activeFrame || loadReported) return;
      // Browsers slow down hidden tabs, so only judge while the player is watching.
      if (document.hidden) loadCheckTimer = window.setTimeout(checkLoadTimeout, 5000);
      else reportLoad('play_fail', 'timeout');
    }

    function startInlinePlay() {
      if (!heroWrap || activeFrame) return;
      const src = (playNowBtn && playNowBtn.getAttribute('data-src')) || heroWrap.getAttribute('data-src');
      if (!src) return;
      if (embedLoader) embedLoader.setAttribute('data-loading', '1');
      const frame = document.createElement('iframe');
      frame.className = 'inline-embed';
      frame.src = src;
      frame.title = PLAY_GAME_META.title + ' live game';
      frame.allow = 'fullscreen; autoplay; gamepad; pointer-lock; microphone';
      frame.setAttribute('allowfullscreen', '');
      const markReady = () => {
        window.clearTimeout(loadFallbackTimer);
        frame.setAttribute('data-ready', '1');
        if (embedLoader) embedLoader.setAttribute('data-loading', '0');
      };
      frame.addEventListener('load', () => {
        markReady();
        if (activeFrame !== frame) return;
        gameLoaded = true;
        reportLoad('play_load', 'inline');
        // Without this, Space presses the page's own button instead of reaching the game.
        if (!document.querySelector('dialog[open]')) frame.focus();
      }, { once: true });
      loadFallbackTimer = window.setTimeout(markReady, 2600);
      loadStartedAt = Date.now();
      gameLoaded = false;
      loadReported = false;
      endReported = false;
      activeFrame = frame;
      heroWrap.appendChild(frame);
      loadCheckTimer = window.setTimeout(checkLoadTimeout, LOAD_TIMEOUT_MS);
      if (modalWrap) modalWrap.setAttribute('data-theater', '1');
      if (window.__capslockTrack) window.__capslockTrack('browser_play', PLAY_GAME_META.slug, 'inline');
      playedMs = 0;
      playVisibleSince = document.hidden ? 0 : Date.now();
    }

    function pausePlayClock() {
      if (playVisibleSince) playedMs += Date.now() - playVisibleSince;
      playVisibleSince = 0;
    }
    function reportPlayLength() {
      pausePlayClock();
      const seconds = Math.round(playedMs / 1000);
      playedMs = 0;
      // Waited at least 3 seconds and left before the game appeared.
      if (!gameLoaded && Date.now() - loadStartedAt >= 3000) reportLoad('play_fail', 'left');
      loadReported = true;
      window.clearTimeout(loadCheckTimer);
      if ((!endReported || seconds >= 3) && window.__capslockTrack) {
        window.__capslockTrack('play_end', PLAY_GAME_META.slug, gameLoaded ? 'inline' : 'unloaded', seconds);
      }
      endReported = true;
    }
    document.addEventListener('visibilitychange', () => {
      if (!activeFrame) return;
      if (document.hidden) pausePlayClock();
      else if (!playVisibleSince) playVisibleSince = Date.now();
    });
    window.addEventListener('pagehide', () => { if (activeFrame) reportPlayLength(); });

    function stopInlinePlay() {
      if (activeFrame) reportPlayLength();
      window.clearTimeout(loadFallbackTimer);
      if (embedLoader) embedLoader.setAttribute('data-loading', '0');
      if (activeFrame) {
        activeFrame.remove();
        activeFrame = null;
      }
      if (modalWrap) modalWrap.setAttribute('data-theater', '0');
    }
    if (playNowBtn) playNowBtn.addEventListener('click', startInlinePlay);
    if (heroWrap && heroWrap.getAttribute('data-embeddable') === '1') {
      heroWrap.addEventListener('click', startInlinePlay);
      heroWrap.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startInlinePlay();
        }
      });
    }
    if (theaterExit) theaterExit.addEventListener('click', stopInlinePlay);
    if (theaterFs && heroWrap) {
      theaterFs.addEventListener('click', () => {
        if (heroWrap.requestFullscreen) heroWrap.requestFullscreen().catch(() => {});
      });
    }

    // Squad Room Invite (?squad=<ROOM>)
    const squadBanner = document.getElementById('squad-banner');
    const squadBannerCode = document.getElementById('squad-banner-code');
    const squadJoinApp = document.getElementById('squad-join-app');
    const squadJoinWeb = document.getElementById('squad-join-web');
    const squadBtn = document.getElementById('squad-invite-btn');
    const squadTip = document.getElementById('squad-tip');
    const squadCloseBtn = document.getElementById('squad-close-btn');

    if (squadCloseBtn && squadBanner) {
      squadCloseBtn.addEventListener('click', () => {
        squadBanner.hidden = true;
        try {
          const u = new URL(window.location.href);
          u.searchParams.delete('squad');
          window.history.replaceState({}, '', u.pathname + u.search + u.hash);
        } catch {}
      });
    }

    function showSquadBanner(code) {
      if (!squadBanner || !squadBannerCode) return;
      const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      if (!clean) return;
      squadBannerCode.textContent = 'SQUAD ROOM #' + clean;
      if (squadJoinApp) squadJoinApp.href = 'capslock://join/' + encodeURIComponent(PLAY_GAME_META.slug) + '/' + encodeURIComponent(clean);
      if (squadJoinWeb) {
        try {
          const u = new URL(squadJoinWeb.href);
          u.searchParams.set('room', clean);
          squadJoinWeb.href = u.toString();
        } catch {}
      }
      squadBanner.hidden = false;
    }

    const urlSquad = new URLSearchParams(window.location.search).get('squad');
    if (urlSquad) showSquadBanner(urlSquad);

    function writeClipboardText(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(() => {});
        return;
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      } catch {}
    }

    if (squadBtn) {
      let squadTimer = 0;
      squadBtn.addEventListener('click', () => {
        const existing = new URLSearchParams(window.location.search).get('squad');
        const code = (existing || Math.random().toString(36).slice(2, 8)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        const inviteUrl = window.location.origin + window.location.pathname + '?squad=' + encodeURIComponent(code);
        window.history.replaceState({}, '', window.location.pathname + '?squad=' + encodeURIComponent(code));
        showSquadBanner(code);
        writeClipboardText(inviteUrl);
        squadBtn.setAttribute('data-active', '1');
        if (squadTip) squadTip.textContent = 'Room link copied';
        window.clearTimeout(squadTimer);
        squadTimer = window.setTimeout(() => {
          squadBtn.setAttribute('data-active', '0');
          if (squadTip) squadTip.textContent = 'Squad invite';
        }, 2000);
      });
    }

    // Origin-aware More menu popover + blur-masked Copy link swap
    const moreBtn = document.getElementById('more-menu-btn');
    const morePopover = document.getElementById('more-popover');
    function setMoreOpen(open) {
      if (!moreBtn || !morePopover) return;
      morePopover.setAttribute('data-open', open ? '1' : '0');
      morePopover.setAttribute('aria-hidden', open ? 'false' : 'true');
      moreBtn.setAttribute('aria-expanded', String(open));
    }
    if (moreBtn && morePopover) {
      const menuItems = () => Array.from(morePopover.querySelectorAll('[role="menuitem"]'));
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setMoreOpen(morePopover.getAttribute('data-open') !== '1');
      });
      morePopover.addEventListener('keydown', (e) => {
        const items = menuItems();
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          items[(idx + 1 + items.length) % items.length].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          items[(idx - 1 + items.length) % items.length].focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          items[0].focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          items[items.length - 1].focus();
        }
      });
      document.addEventListener('click', (e) => {
        if (!morePopover.contains(e.target) && !moreBtn.contains(e.target)) setMoreOpen(false);
      });
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const wasOpen = morePopover.getAttribute('data-open') === '1';
          setMoreOpen(false);
          if (wasOpen) moreBtn.focus();
          if (activeFrame) stopInlinePlay();
        }
      });
    }

    const copyBtn = document.getElementById('copy-portal-btn');
    const copyLabel = document.getElementById('copy-portal-label');
    if (copyBtn && copyLabel) {
      let resetTimer = 0;
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const uri = copyBtn.getAttribute('data-uri') || window.location.href;
        writeClipboardText(uri);
        copyLabel.textContent = 'Link copied';
        copyBtn.setAttribute('data-copied', '1');
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          copyBtn.setAttribute('data-copied', '0');
          copyLabel.textContent = 'Copy link';
        }, 1800);
      });
    }
    ${SHEET_JS}
    ${INSTALL_DRAWER_JS}
    ${CHALLENGE_JS}
    ${GAME_GOAL_JS}
  </script>
  <script src="/sdk/capslock-analytics.js" defer data-area="GamePage" data-game-slug="${escapeHtml(game.slug)}" data-game-platform="${escapeHtml(game.platform)}"></script>
</body>
</html>`;
}
