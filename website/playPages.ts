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

/**
 * Deterministic architectural cover artwork when a game has no remote cover image.
 * Uses crisp geometric linework + subtle ambient radial light (never raw 2-letter placeholders).
 */
function buildGeometricCoverPalette(slug: string, sourceKind: string): {
  bg: string;
  accent: string;
  glow: string;
  angle: number;
  rings: number;
} {
  const h = hashSlug(slug);
  const palettes = [
    { bg: '#0c1512', accent: '#4ade80', glow: 'rgba(74, 222, 128, 0.24)' },
    { bg: '#0d141d', accent: '#38bdf8', glow: 'rgba(56, 189, 248, 0.24)' },
    { bg: '#16121f', accent: '#a78bfa', glow: 'rgba(167, 139, 250, 0.24)' },
    { bg: '#19140d', accent: '#f5a623', glow: 'rgba(245, 166, 35, 0.22)' },
    { bg: '#0e1718', accent: '#2dd4bf', glow: 'rgba(45, 212, 191, 0.22)' },
  ];
  const pick = sourceKind === 'bundle' ? palettes[0] : palettes[h % palettes.length];
  return {
    ...pick,
    angle: 118 + (h % 45),
    rings: 2 + (h % 3),
  };
}

function renderGeometricCoverSvg(slug: string, sourceKind: string): string {
  const p = buildGeometricCoverPalette(slug, sourceKind);
  const h = hashSlug(slug);
  const cx = 180 + (h % 120);
  const cy = 92 + ((h >> 4) % 56);
  const rings = Array.from({ length: p.rings }, (_, idx) => {
    const r = 46 + idx * 34;
    const opacity = (0.26 - idx * 0.06).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.accent}" stroke-opacity="${opacity}" stroke-width="1" />`;
  }).join('');
  const diagX = 40 + ((h >> 8) % 80);
  return `
    <svg viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" class="geo-art" aria-hidden="true">
      <defs>
        <radialGradient id="g-${escapeHtml(slug)}" cx="${Math.round((cx / 480) * 100)}%" cy="${Math.round((cy / 300) * 100)}%" r="72%">
          <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.28" />
          <stop offset="65%" stop-color="${p.bg}" stop-opacity="0.96" />
          <stop offset="100%" stop-color="#090b0e" stop-opacity="1" />
        </radialGradient>
      </defs>
      <rect width="480" height="300" fill="url(#g-${escapeHtml(slug)})" />
      <line x1="${diagX}" y1="0" x2="${diagX + 260}" y2="300" stroke="${p.accent}" stroke-opacity="0.14" stroke-width="1" />
      <line x1="${diagX + 80}" y1="0" x2="${diagX + 340}" y2="300" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1" />
      ${rings}
      <circle cx="${cx}" cy="${cy}" r="5" fill="${p.accent}" fill-opacity="0.92" />
    </svg>`;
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
  if (game.platform === 'swingverse') return 'WebGL';
  return 'Web';
}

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
  .geo-art { width: 100%; height: 100%; display: block; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export function renderGamesDirectoryHtml(games: FeedGameItem[], today: string): string {
  const readableDay = formatReadableDate(today);

  // Pick a real-artwork spotlight game (prefer Swingverse or first game with real cover)
  const featured =
    games.find((g) => g.slug === 'swingverse') ||
    games.find((g) => g.thumbnailUrl && g.sourceKind !== 'clay') ||
    games[0] ||
    null;

  const restGames = featured ? games.filter((g) => g.slug !== featured.slug) : games;

  const clayCount = games.filter((g) => g.sourceKind === 'clay').length;
  const liveCount = games.filter((g) => g.hasLiveControls).length;
  const hostedCount = games.filter((g) => g.sourceKind === 'bundle').length;

  const featuredHtml = featured
    ? `
    <section class="spotlight" data-source="${escapeHtml(featured.sourceKind)}" data-live="${featured.hasLiveControls ? '1' : '0'}">
      <a href="${escapeHtml(featured.playPageUrl)}" class="spotlight-media" aria-label="Open ${escapeHtml(featured.title)}">
        ${renderGeometricCoverSvg(featured.slug, featured.sourceKind)}
        ${
          featured.thumbnailUrl
            ? `<img src="${escapeHtml(featured.thumbnailUrl)}" alt="${escapeHtml(featured.title)} gameplay artwork" class="cover-img" fetchpriority="high" decoding="async" onerror="this.remove()" />`
            : ''
        }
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
      return `
      <article class="card" data-source="${escapeHtml(g.sourceKind)}" data-live="${g.hasLiveControls ? '1' : '0'}">
        <a href="${escapeHtml(g.playPageUrl)}" class="card-hit">
          <div class="card-media">
            ${renderGeometricCoverSvg(g.slug, g.sourceKind)}
            ${
              g.thumbnailUrl
                ? `<img src="${escapeHtml(g.thumbnailUrl)}" alt="${escapeHtml(g.title)}" class="cover-img" loading="lazy" decoding="async" onerror="this.remove()" />`
                : ''
            }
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

    /* Translucent sticky top navigation */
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
      color: var(--ink); text-decoration: none; font-weight: 800; font-size: 0.95rem; letter-spacing: -0.02em;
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

    /* Editorial Header */
    .hero { padding: 44px 0 28px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 20px; }
    .hero h1 {
      margin: 0 0 8px;
      font-size: clamp(2rem, 3.6vw, 2.75rem);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.03em;
      text-wrap: balance;
    }
    .hero-lead {
      margin: 0; max-width: 58ch; font-size: 0.98rem; line-height: 1.55; color: var(--ink-secondary);
    }

    /* Featured Spotlight Card */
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
    .cover-img {
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
      transition: transform 320ms var(--ease-out);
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
    .spotlight-title { margin: 0 0 8px; font-size: 1.65rem; font-weight: 800; letter-spacing: -0.025em; line-height: 1.15; }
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
      .spotlight:hover .cover-img { transform: scale(1.03); }
    }

    /* Filter Bar + Inline Add Game Form */
    .controls-row {
      margin-bottom: 20px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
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

    /* Clean Uniform Catalog Grid */
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; }
    .card {
      border-radius: 14px; overflow: hidden; background: var(--surface);
      border: 1px solid var(--border); display: flex; flex-direction: column;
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
      .card:hover .cover-img { transform: scale(1.03); }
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
        <button type="button" class="chip" data-filter="clay" data-active="0">Clay (${clayCount})</button>
        <button type="button" class="chip" data-filter="live" data-active="0">Live sliders (${liveCount})</button>
        <button type="button" class="chip" data-filter="bundle" data-active="0">Hosted (${hostedCount})</button>
      </div>
      <button type="button" class="submit-toggle" id="toggle-submit" aria-expanded="false" aria-controls="submit-panel">
        <span>+ Add a game</span>
      </button>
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
    const chips = Array.from(document.querySelectorAll('.chip'));
    const cards = Array.from(document.querySelectorAll('.card'));
    const spotlight = document.querySelector('.spotlight');
    const emptyState = document.getElementById('empty-state');

    function applyFilter(filter) {
      chips.forEach((c) => c.setAttribute('data-active', c.getAttribute('data-filter') === filter ? '1' : '0'));
      let visibleCount = 0;

      const matches = (el) => {
        if (!el) return false;
        const src = el.getAttribute('data-source');
        const live = el.getAttribute('data-live') === '1';
        if (filter === 'all') return true;
        if (filter === 'live') return live;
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

    const resetBtn = document.getElementById('reset-filter');
    if (resetBtn) resetBtn.addEventListener('click', () => applyFilter('all'));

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
  const palette = buildGeometricCoverPalette(game.slug, game.sourceKind);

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

    /* Fullscreen atmospheric parallax blurred backdrop behind the game modal */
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
      inset: -8%;
      width: 116%;
      height: 116%;
      will-change: transform;
      transform: translate3d(0, 0, 0) scale(1.06);
      background:
        radial-gradient(circle at 26% 24%, ${palette.glow} 0%, transparent 56%),
        radial-gradient(circle at 78% 72%, rgba(74, 222, 128, 0.14) 0%, transparent 52%),
        ${palette.bg};
    }
    .parallax-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      filter: blur(44px) saturate(145%) brightness(0.5);
      transform: scale(1.08);
    }
    .parallax-scrim {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 50% 32%, rgba(9, 11, 14, 0.24) 0%, rgba(9, 11, 14, 0.78) 78%),
        linear-gradient(180deg, rgba(9, 11, 14, 0.36) 0%, rgba(9, 11, 14, 0.84) 100%);
    }

    /* Elevated Translucent Game Modal */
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
      background: rgba(18, 21, 26, 0.78);
      backdrop-filter: blur(28px) saturate(165%);
      border: 1px solid rgba(255, 255, 255, 0.15);
      box-shadow:
        0 32px 90px rgba(0, 0, 0, 0.62),
        0 10px 28px rgba(0, 0, 0, 0.38),
        inset 0 1px 0 rgba(255, 255, 255, 0.12);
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
      max-height: 310px;
      width: 100%;
      overflow: hidden;
      background: #0a0c0f;
    }
    .cover-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .cover-melt {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(18, 21, 26, 0) 48%, rgba(18, 21, 26, 0.94) 100%);
      pointer-events: none;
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
      font-weight: 800;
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
      background: rgba(9, 11, 14, 0.48); border: 1px solid rgba(255, 255, 255, 0.08);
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
      .parallax-layer { transform: scale(1.06) !important; }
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
      ${
        game.thumbnailUrl
          ? `<img src="${escapeHtml(game.thumbnailUrl)}" alt="" class="parallax-img" decoding="async" onerror="this.remove()" />`
          : ''
      }
    </div>
    <div class="parallax-scrim"></div>
  </div>

  <main class="modal-wrap">
    <article class="modal-card">
      <a class="top-crumb" href="/games">← All games</a>
      <div class="cover-wrap">
        ${renderGeometricCoverSvg(game.slug, game.sourceKind)}
        ${
          game.thumbnailUrl
            ? `<img src="${escapeHtml(game.thumbnailUrl)}" alt="${escapeHtml(game.title)}" class="cover-img" fetchpriority="high" decoding="async" onerror="this.remove()" />`
            : ''
        }
        <div class="cover-melt" aria-hidden="true"></div>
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
    // Smooth 60fps compositor-only pointer + scroll parallax on the fullscreen blurred backdrop
    (function () {
      const layer = document.getElementById('parallax-layer');
      if (!layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      let targetX = 0, targetY = 0, currentX = 0, currentY = 0;
      let scrollY = window.scrollY || 0;
      let rafId = 0;

      function tick() {
        rafId = 0;
        const scrollShift = Math.max(-24, Math.min(24, -scrollY * 0.08));
        const goalY = targetY + scrollShift;
        currentX += (targetX - currentX) * 0.09;
        currentY += (goalY - currentY) * 0.09;
        layer.style.transform = 'translate3d(' + currentX.toFixed(2) + 'px, ' + currentY.toFixed(2) + 'px, 0) scale(1.06)';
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
        targetX = -nx * 18;
        targetY = -ny * 14;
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
