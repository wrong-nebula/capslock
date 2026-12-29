import { CLAY_API_ORIGIN } from './clayTaste';

export function renderAnalyticsDashboardHtml(originInput: string): string {
  const origin = originInput.replace(/\/+$/, '');
  const githubLoginUrl = `${CLAY_API_ORIGIN}/api/v1/auth/github/login?returnTo=${encodeURIComponent(`${origin}/analytics`)}`;
  const ssoCheckUrl = `${CLAY_API_ORIGIN}/api/v1/auth/sso/check?returnTo=${encodeURIComponent(`${origin}/analytics`)}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="#0c0d0c" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Analytics | CAPSLOCK</title>
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #0c0d0c;
      --surface: #141614;
      --surface-2: #1c1f1c;
      --border: rgba(255, 255, 255, 0.08);
      --border-strong: rgba(255, 255, 255, 0.16);
      --text: #f3f4f2;
      --muted: #a6aaa7;
      --accent: #59ff94;
      --accent-ink: #07190e;
      --danger: #fca5a5;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      --font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--text);
      font: 400 14px/1.5 var(--font-sans);
      font-variant-numeric: tabular-nums;
      -webkit-font-smoothing: antialiased;
    }
    ::selection { background: rgba(89, 255, 148, 0.25); color: #fff; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    [hidden] { display: none !important; }

    .clay-stats {
      width: min(1040px, 92%);
      margin: auto;
      padding: 30px 0 80px;
      color: var(--text);
    }
    .clay-stats :is(nav, header, .stats-time, .search-views) {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .clay-stats a { color: inherit; text-underline-offset: 4px; }
    .clay-stats nav {
      color: var(--muted);
      font: 12px var(--font-mono);
      border-bottom: 1px solid var(--border);
      padding-bottom: 20px;
      margin-bottom: 44px;
    }
    .stats-home {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      text-decoration: none;
      color: var(--text);
      font-family: var(--font-sans);
      font-weight: 700;
      font-size: 14px;
      letter-spacing: -0.02em;
    }
    @media (hover: hover) and (pointer: fine) { .stats-home:hover { opacity: 0.82; } }
    .stats-brand-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: var(--accent);
      display: inline-block;
    }
    .nav-right {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .nav-right a { text-decoration: none; }
    @media (pointer: coarse) { .stats-home, .nav-right a { padding: 12px 0; margin: -12px 0; } }
    @media (hover: hover) and (pointer: fine) { .nav-right a:hover { color: var(--text); } }

    .clay-stats :is(h1, h2, h3, dd) {
      margin: 0;
      font-weight: 600;
      letter-spacing: -0.035em;
    }
    .clay-stats h1 { font-size: clamp(32px, 5vw, 54px); line-height: 1.05; }
    .clay-stats h2 { font-size: 24px; line-height: 1.2; }
    .clay-stats h3 { font-size: 16px; margin-bottom: 10px; }
    .clay-stats :is(p, dt, .stats-time) { font-size: 13px; color: var(--muted); }
    .clay-stats p { margin: 8px 0 0; }

    .clay-stats button {
      font: inherit;
      padding: 8px 12px;
      border-radius: 9px;
      cursor: pointer;
      color: inherit;
      background: transparent;
      border: none;
      transition: transform 150ms var(--ease-out), opacity 150ms ease, background-color 150ms ease, color 140ms ease;
    }
    .clay-stats button:active:not(:focus-visible) { transform: scale(0.97); }
    .clay-stats button:disabled { opacity: 0.4; cursor: not-allowed; }
    .clay-stats .stats-share {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
    }
    @media (hover: hover) and (pointer: fine) { .clay-stats .stats-share:hover { background: var(--surface-2); border-color: var(--border-strong); } }

    .review-row {
      display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 0;
      border-top: 1px solid var(--border);
    }
    .review-row:first-child { border-top: 0; }
    .review-row > div:first-child { min-width: 0; }
    .review-row strong { display: block; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
    .review-row a { display: block; margin-top: 2px; font-size: 13px; color: var(--text); overflow-wrap: anywhere; text-underline-offset: 3px; }
    .review-actions { display: flex; gap: 8px; flex: 0 0 auto; }
    .report-new { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
    .report-new select, .report-new input {
      flex: 1 1 220px; min-width: 0; height: 36px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px;
      background: transparent; color: var(--text); font: inherit; font-size: 16px;
    }
    .report-new textarea {
      flex: 1 1 100%; min-height: 190px; padding: 10px; border: 1px solid var(--border); border-radius: 8px; resize: vertical;
      background: transparent; color: var(--text); font: inherit; font-size: 16px; line-height: 1.5;
    }
    #links-game:empty, #goals-game:empty { display: none; }
    .report-new option { color: #111; background: #fff; }
    @media (max-width: 560px) { .review-row { flex-direction: column; align-items: stretch; } }

    .stats-range {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      position: relative;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 3px;
    }
    .stats-range button {
      position: relative;
      font-weight: 500;
      font-size: 13px;
      color: var(--muted);
      padding: 7px 14px;
      border-radius: 9px;
    }
    .stats-range button[aria-pressed="true"] {
      background: var(--text);
      color: var(--bg);
    }

    .seg-pills {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg);
      flex-wrap: wrap;
    }
    .clay-stats .seg-pills button {
      padding: 5px 10px;
      border-radius: 7px;
      font-size: 12px;
      font-weight: 500;
      color: var(--muted);
    }
    .clay-stats .seg-pills button[aria-pressed="true"] {
      background: var(--surface-2);
      color: var(--text);
    }
    @media (hover: hover) and (pointer: fine) { .clay-stats .seg-pills button:hover { color: var(--text); } }

    .stats-meta-bar {
      margin-top: 14px;
      margin-bottom: 6px;
    }
    .stats-link {
      flex-basis: 100%;
      margin-top: 10px;
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 12px;
    }
    .stats-link code {
      font-family: var(--font-mono);
      color: var(--accent);
      word-break: break-all;
    }

    .clay-stats article {
      margin-top: 20px;
      padding: clamp(16px, 3vw, 32px);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 20px;
    }
    .clay-stats article header > span {
      font-size: 13px;
      color: var(--muted);
      display: inline-flex;
      align-items: center;
    }
    .clay-stats article header > span::before {
      content: "";
      display: inline-block;
      background: var(--accent);
      border-radius: 100%;
      width: 9px;
      height: 9px;
      margin-right: 7px;
    }

    .clay-stats dl {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(42%, 165px), 1fr));
      gap: 18px;
      margin: 24px 0;
    }
    .clay-stats dd { font-size: clamp(20px, 3vw, 32px); margin-top: 2px; }
    .clay-stats .stats-users {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      margin-bottom: 8px;
    }
    .clay-stats :is(#kpi-plays, .stats-people) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    :is(#kpi-plays, .stats-people) dd small { display: block; margin-top: 2px; color: var(--muted); font-size: 12px; font-weight: 400; letter-spacing: 0; }
    :is(#plays-note, .stats-note) { margin-top: 16px; color: var(--muted); font-size: 13px; line-height: 1.5; max-width: 72ch; }
    .stats-users > div {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow-wrap: anywhere;
    }
    .stats-users > div:nth-child(2) dd { color: var(--accent); }
    .stats-users[data-accent="first"] > div:nth-child(2) dd { color: inherit; }
    .stats-users[data-accent="first"] > div:first-child dd { color: var(--accent); }

    .stats-chart { margin: 24px 0; }
    .stats-chart figcaption {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px 18px;
      flex-wrap: wrap;
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 10px;
    }
    .stats-plot {
      position: relative;
      height: clamp(190px, 24vw, 250px);
      cursor: crosshair;
      touch-action: pan-y;
    }
    .stats-plot svg {
      width: 100%;
      height: 100%;
      display: block;
      overflow: visible;
    }
    .plot-readout {
      position: absolute;
      right: 0;
      top: 0;
      padding: 4px 8px;
      border-radius: 6px;
      font: 12px var(--font-mono);
      color: var(--text);
      background: rgba(20, 22, 20, 0.92);
      border: 1px solid var(--border);
      pointer-events: none;
    }
    .stats-chart details {
      color: var(--muted);
      font-size: 12px;
      margin-top: 10px;
    }
    .stats-chart summary { cursor: pointer; width: fit-content; }
    .stats-chart table {
      width: 100%;
      border-collapse: collapse;
      margin-block: 8px;
    }
    .stats-chart th, .stats-chart td {
      text-align: left;
      padding-block: 5px;
      border-bottom: 1px solid var(--border);
    }
    .stats-chart td { text-align: right; }

    .stats-breakdowns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
      gap: 32px;
      margin-top: 30px;
    }
    .stats-ranking > div {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      position: relative;
      padding: 8px;
      isolation: isolate;
      font-size: 13px;
    }
    .stats-ranking span { overflow-wrap: anywhere; }
    .stats-ranking strong { font-weight: 600; flex-shrink: 0; }
    .stats-ranking i {
      position: absolute;
      inset: 2px auto 2px 0;
      border-radius: 5px;
      background: var(--accent);
      opacity: 0.17;
      z-index: -1;
    }

    .stats-counts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
      align-items: start;
      gap: 24px 4%;
      margin-top: 24px;
    }
    .stats-counts table {
      width: 100%;
      border-collapse: collapse;
      text-align: right;
    }
    .stats-counts :is(th, td) {
      padding: 8px 0 8px 10px;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
    }
    .stats-counts th { font-weight: 400; }
    .stats-counts th:first-child { text-align: left; padding-left: 0; }
    .stats-counts thead th:first-child { font-size: 16px; font-weight: 600; letter-spacing: -0.025em; }
    .stats-counts thead th:not(:first-child) { color: var(--muted); font-size: 12px; }
    .stats-counts td { font-weight: 500; }
    .stats-counts td:last-child:not([colspan]) { color: var(--accent); }
    .stats-counts a { text-decoration: none; }
    @media (hover: hover) and (pointer: fine) { .stats-counts a:hover { color: var(--accent); text-decoration: underline; } }

    /* Search Console Panel (matches clay.now/analytics SearchPanel.tsx + dashboard.css) */
    .search-delta {
      display: block;
      font: 400 12px/1.4 var(--font-mono);
      color: var(--muted);
      letter-spacing: normal;
      margin-top: 2px;
    }
    .search-trend .search-impressions { color: var(--accent); font-size: 12px; font-weight: 500; }
    .search-trend .search-clicks { color: var(--text); font-size: 12px; font-weight: 500; }
    .search-trend .legend-line::before {
      content: "";
      display: inline-block;
      width: 18px;
      margin-right: 6px;
      vertical-align: middle;
      border-top: 2px solid;
    }
    .search-trend .search-clicks::before { border-top-style: dashed; }
    .search-dates, .search-target {
      justify-content: flex-start;
      align-items: end;
      gap: 12px;
      margin-block: 14px;
    }
    .search-dates label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--muted);
    }
    .text-input {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 7px 10px;
      font: 13px var(--font-sans);
      min-width: 140px;
    }
    .text-input:focus { outline: none; border-color: var(--border-strong); }
    .search-views { gap: 12px; margin-block: 16px; }
    .stats-search { display: block; overflow-x: auto; margin-top: 10px; }
    .stats-search th:first-child { overflow-wrap: anywhere; }
    .stats-search td, .stats-search th:not(:first-child) { white-space: nowrap; }
    .clay-stats .stats-search th button { padding: 0; font-size: 12px; color: var(--muted); }
    @media (hover: hover) and (pointer: fine) { .clay-stats .stats-search th button:hover { color: var(--text); } }
    .clay-stats .stats-search .search-drill {
      padding: 0;
      text-align: left;
      overflow-wrap: anywhere;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    @media (hover: hover) and (pointer: fine) { .clay-stats .search-drill:hover { color: var(--accent); } }
    .search-index {
      margin-top: 20px;
      border-top: 1px solid var(--border);
      padding-top: 16px;
    }
    .search-index summary { cursor: pointer; font-weight: 600; font-size: 14px; }
    .search-index .stats-search td { white-space: normal; }
    .search-index .stats-search td:last-child { color: var(--muted); }
    .search-setup-hint {
      margin-top: 10px;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--bg);
      border: 1px solid var(--border);
      font: 12px/1.6 var(--font-mono);
      color: var(--muted);
    }
    .search-setup-hint code { color: var(--text); }

    /* Auth Gate (matches clay.now/analytics .stats-gate + .stats-access) */
    .stats-gate {
      display: flex;
      flex-direction: column;
      min-height: calc(100svh - 140px);
    }
    .stats-access {
      margin: auto;
      text-align: center;
      max-width: 440px;
      padding: 24px 0;
    }
    .stats-access h1 {
      font-size: clamp(30px, 4.5vw, 44px);
      margin-bottom: 12px;
    }
    .stats-access p {
      font-size: 14px;
      line-height: 1.55;
      color: var(--muted);
      margin: 0 0 22px;
    }
    .gate-error {
      margin: 0 0 18px;
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(248, 113, 113, 0.10);
      border: 1px solid rgba(248, 113, 113, 0.28);
      color: var(--danger);
      font-size: 13px;
    }
    .clay-stats a.stats-login {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 20px;
      border-radius: 12px;
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
      font-size: 14px;
      text-decoration: none;
      border: none;
      cursor: pointer;
    }
    @media (hover: hover) and (pointer: fine) { .clay-stats a.stats-login:hover { background: #7dffaa; color: var(--accent-ink); } }
    .gate-secondary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-top: 14px;
      flex-wrap: wrap;
    }

    @media (max-width: 760px) {
      .stats-counts { grid-template-columns: 1fr; }
      .clay-stats :is(.stats-users, .stats-people, #kpi-plays) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 580px) {
      .clay-stats .stats-time { font-size: 12px; }
      .stats-range button { font-size: 12px; padding: 7px 10px; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition-duration: 0.01ms !important; }
    }
  </style>
</head>
<body>
  <div class="clay-stats">
    <nav>
      <a class="stats-home" href="/">
        <span class="stats-brand-dot" aria-hidden="true"></span>
        <span>CAPSLOCK</span>
      </a>
      <div class="nav-right">
        <a href="/games">Games</a>
        <span id="viewer-chip" hidden></span>
        <button type="button" class="stats-share" id="signout-btn" hidden>Sign out</button>
      </div>
    </nav>

    <section class="stats-gate" id="gate-view">
      <div class="stats-access">
        <h1 id="gate-title">Analytics</h1>
        <p id="gate-desc">Private traffic, game telemetry, and Search Console performance for capslock.run.</p>
        <div class="gate-error" id="gate-error" hidden></div>
        <a class="stats-login" id="github-connect-btn" href="${githubLoginUrl}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>
          <span>Using Github</span>
        </a>
        <div class="gate-secondary">
          <button type="button" class="stats-share" id="gate-switch-btn" hidden>Switch GitHub account</button>
          <a href="/games" style="font-size:13px;color:var(--muted)">Back to Games</a>
        </div>
      </div>
    </section>

    <main id="dash-view" hidden>
      <header>
        <h1>Analytics</h1>
        <div class="stats-range" role="group" aria-label="Date range">
          <button type="button" data-range="today" aria-pressed="false">Today</button>
          <button type="button" data-range="7d" aria-pressed="true">7 days</button>
          <button type="button" data-range="30d" aria-pressed="false">30 days</button>
        </div>
      </header>

      <div class="stats-time stats-meta-bar">
        <span id="range-window"></span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span id="updated-at"></span>
          <button type="button" class="stats-share" id="refresh-btn">Refresh</button>
          <button type="button" class="stats-share" id="share-btn" hidden>Share for 1 hour</button>
        </div>
        <div class="stats-link" id="share-banner" hidden>
          <span>1-hour read-only link copied:</span>
          <code id="share-banner-url"></code>
        </div>
      </div>

      <article id="review-panel" hidden>
        <header>
          <h2>Games waiting for review</h2>
          <span id="review-count"></span>
        </header>
        <div id="review-list"></div>
        <p id="review-status" role="status" aria-live="polite"></p>
      </article>

      <article id="play-links" hidden>
        <header>
          <h2>Play links</h2>
          <span id="links-game"></span>
        </header>
        <p>Other places to play a game. The game page shows them as buttons under “Also play on”.</p>
        <form class="report-new" id="links-find">
          <input id="links-slug" aria-label="Game page link or short name" placeholder="Game page link or short name" autocomplete="off" autocapitalize="off" spellcheck="false" required />
          <button type="submit" class="stats-share">Open</button>
        </form>
        <form class="report-new" id="links-form" hidden>
          <textarea id="links-text" aria-label="Play links, one on each line" placeholder="One link on each line. Save it empty to remove the links." autocapitalize="off" spellcheck="false"></textarea>
          <button type="submit" class="stats-share">Save links</button>
        </form>
        <p id="links-status" role="status" aria-live="polite"></p>
        <p id="links-saved" hidden></p>
      </article>

      <article id="daily-goals" hidden>
        <header>
          <h2>Daily goals</h2>
          <span id="goals-game"></span>
        </header>
        <p>Seven goals written by the game's creator. The game page shows one a day, with the creator's name.</p>
        <form class="report-new" id="goals-find">
          <input id="goals-slug" aria-label="Game page link or short name" placeholder="Game page link or short name" autocomplete="off" autocapitalize="off" spellcheck="false" required />
          <button type="submit" class="stats-share">Open</button>
        </form>
        <form class="report-new" id="goals-form" hidden>
          <textarea id="goals-text" aria-label="Seven goals, one on each line" placeholder="One goal on each line. Save it empty to remove the goals."></textarea>
          <button type="submit" class="stats-share">Save goals</button>
        </form>
        <p id="goals-status" role="status" aria-live="polite"></p>
      </article>

      <article id="creator-reports" hidden>
        <header>
          <h2>Creator reports</h2>
          <span id="report-count"></span>
        </header>
        <p>A private page with visits, plays and clicks for one creator's games. Anyone who has the link can open it.</p>
        <form class="report-new" id="report-form">
          <select id="report-creator" aria-label="Creator" required></select>
          <button type="submit" class="stats-share">Create link</button>
        </form>
        <div class="report-new" id="report-link" hidden>
          <input id="report-url" readonly aria-label="Private report link" />
          <button type="button" class="stats-share" id="report-copy">Copy</button>
        </div>
        <p id="report-status" role="status" aria-live="polite"></p>
        <div id="report-list"></div>
      </article>

      <!-- Article 1: Audience & Traffic (matches clay.now/analytics Panel) -->
      <article data-source="capslock">
        <header>
          <h2>Audience</h2>
          <span>CAPSLOCK</span>
        </header>
        <dl class="stats-users" id="kpi-primary"></dl>
        <dl id="kpi-secondary"></dl>
        <figure class="stats-chart">
          <figcaption>
            <span>Unique visitors · UTC</span>
            <span id="chart-peak-note" style="font-weight:400;font-size:12px;color:var(--muted)"></span>
          </figcaption>
          <div class="stats-plot" id="main-plot">
            <svg id="main-chart" viewBox="0 0 960 220" preserveAspectRatio="none" aria-label="Unique visitors chart"></svg>
            <span class="plot-readout" id="chart-tip" hidden></span>
          </div>
          <details>
            <summary id="chart-table-summary">View UTC breakdown</summary>
            <table>
              <tbody id="chart-table-body"></tbody>
            </table>
          </details>
        </figure>
        <p id="traffic-note"></p>
        <div class="stats-breakdowns">
          <section class="stats-ranking" id="countries-list"></section>
          <section class="stats-ranking" id="devices-list"></section>
          <section class="stats-ranking" id="sources-list"></section>
        </div>
      </article>

      <!-- Downloads and X shares -->
      <article data-source="growth">
        <header>
          <h2>Downloads &amp; X shares</h2>
          <span>CAPSLOCK</span>
        </header>
        <dl class="stats-people" id="kpi-growth"></dl>
        <p class="stats-note">A posted share is one we checked when someone pasted their post to unlock CAPSLOCK. Opening X only means they pressed a share button, so they may not have posted. Terminal installs and rows from before people were counted each count as one person.</p>
      </article>

      <!-- Article 2: Google Search Console (mirrors clay.now/analytics SearchPanel.tsx) -->
      <article data-source="google" id="search-console-article">
        <header>
          <h2>Search Console</h2>
          <span>Google</span>
        </header>
        <div id="sc-body">
          <p role="status">Loading Search Console...</p>
        </div>
      </article>

      <!-- Article 3: Product, Games & Catalog -->
      <article data-source="product">
        <header>
          <h2>Games &amp; product</h2>
          <span id="catalog-meta">CAPSLOCK</span>
        </header>

        <dl id="kpi-plays"></dl>

        <div class="stats-time" style="margin-top:16px">
          <div class="seg-pills" role="group" aria-label="Game metric">
            <button type="button" data-gmetric="topPlays" aria-pressed="true">Plays</button>
            <button type="button" data-gmetric="topViewed" aria-pressed="false">Views</button>
            <button type="button" data-gmetric="topPortalLaunches" aria-pressed="false">App links</button>
            <button type="button" data-gmetric="topRemixes" aria-pressed="false">Remix</button>
          </div>
          <span id="search-total-meta"></span>
        </div>

        <div class="stats-counts">
          <table>
            <thead>
              <tr>
                <th scope="col">Top games</th>
                <th scope="col" id="games-col-head">Plays</th>
              </tr>
            </thead>
            <tbody id="games-table-body"></tbody>
          </table>
          <table>
            <thead>
              <tr>
                <th scope="col">Top searches</th>
                <th scope="col">Queries · picked a game</th>
              </tr>
            </thead>
            <tbody id="searches-table-body"></tbody>
          </table>
          <table>
            <thead>
              <tr>
                <th scope="col">Searched, not in catalog</th>
                <th scope="col">Queries</th>
              </tr>
            </thead>
            <tbody id="missed-table-body"></tbody>
          </table>
          <table>
            <thead>
              <tr>
                <th scope="col">Loading problems</th>
                <th scope="col">Failed · left in 10s · load</th>
              </tr>
            </thead>
            <tbody id="loading-table-body"></tbody>
          </table>
        </div>

        <p id="plays-note">Load times and failed starts cover games that open inside the page. A failed start is a game that did not load in 30 seconds, or that someone left while waiting. Next-day return leaves out anyone who first played today or yesterday.</p>

        <div class="stats-breakdowns">
          <section class="stats-ranking" id="areas-list"></section>
          <section class="stats-ranking" id="downloads-list"></section>
          <section class="stats-ranking" id="catalog-list"></section>
        </div>
      </article>
    </main>
  </div>

  <script>
    (function () {
      const CLAY_STORAGE_KEY = 'capslock.clayAccount.v1';
      const SSO_CHECKED_KEY = 'capslock.analyticsSsoChecked.v1';
      const SIGNOUT_KEY = 'capslock.analyticsSignedOut.v1';
      const SSO_URL = '${CLAY_API_ORIGIN}/api/v1/auth/sso';
      const SSO_CHECK_URL = '${ssoCheckUrl}';
      const GITHUB_LOGIN_URL = '${githubLoginUrl}';
      const SC_EXTERNAL_URL = 'https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Acapslock.run';

      const gateView = document.getElementById('gate-view');
      const gateTitle = document.getElementById('gate-title');
      const gateDesc = document.getElementById('gate-desc');
      const gateError = document.getElementById('gate-error');
      const gateSwitchBtn = document.getElementById('gate-switch-btn');
      const githubConnectBtn = document.getElementById('github-connect-btn');

      const dashView = document.getElementById('dash-view');
      const viewerChip = document.getElementById('viewer-chip');
      const shareBtn = document.getElementById('share-btn');
      const signoutBtn = document.getElementById('signout-btn');
      const refreshBtn = document.getElementById('refresh-btn');
      const shareBanner = document.getElementById('share-banner');
      const shareBannerUrl = document.getElementById('share-banner-url');

      let currentRange = '7d';
      let currentGameMetric = 'topPlays';
      let lastReport = null;
      let shareToken = '';

      // Search Console state (mirrors SearchPanel.tsx)
      const scState = {
        preset: '28',
        start: '',
        end: '',
        dimension: 'query',
        insight: 'all',
        filter: '',
        sort: 'clicks',
        asc: false,
        offset: 0,
        target: null,
        detailRows: null,
        report: null,
        indexReport: null,
        indexLoading: false,
      };

      const regions = typeof Intl !== 'undefined' && Intl.DisplayNames
        ? new Intl.DisplayNames(['en'], { type: 'region' })
        : null;

      function fmtNum(n) { return Number(n || 0).toLocaleString('en-US'); }
      function fmtPct(v) { return (Number(v || 0) * 100).toFixed(1) + '%'; }
      function fmtPos(v) { return Number(v || 0).toFixed(1); }
      function fmtDur(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (s < 60) return s + 's';
        const m = Math.floor(s / 60);
        const r = s % 60;
        return m + 'm ' + (r < 10 ? '0' : '') + r + 's';
      }
      function fmtShare(part, whole) { return whole > 0 ? Math.round((part / whole) * 100) + '%' : 'n/a'; }
      function fmtShareOf(part, whole) { return whole > 0 ? fmtShare(part, whole) + '<small>' + fmtNum(part) + ' of ' + fmtNum(whole) + '</small>' : 'n/a'; }
      function fmtLoad(ms) { return ms === null || ms === undefined ? 'n/a' : (ms / 1000).toFixed(1) + 's'; }
      function esc(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }
      function stripOriginPath(urlStr) {
        try {
          const u = new URL(urlStr);
          return u.pathname + u.search;
        } catch {
          return urlStr;
        }
      }

      function readToken() {
        try {
          const raw = localStorage.getItem(CLAY_STORAGE_KEY);
          if (!raw) return '';
          const parsed = JSON.parse(raw);
          return typeof parsed?.token === 'string' ? parsed.token : '';
        } catch { return ''; }
      }
      function writeToken(token, handle) {
        try { localStorage.setItem(CLAY_STORAGE_KEY, JSON.stringify({ token, handle: handle || '' })); } catch {}
      }
      function clearToken() {
        try { localStorage.removeItem(CLAY_STORAGE_KEY); } catch {}
      }
      function authHeaders() {
        const h = {};
        const tok = readToken();
        if (shareToken) h['x-analytics-share'] = shareToken;
        else if (tok) h['authorization'] = 'Bearer ' + tok;
        return h;
      }

      function showGate(opts) {
        dashView.hidden = true;
        viewerChip.hidden = true;
        signoutBtn.hidden = true;
        gateView.hidden = false;
        if (opts && opts.title) gateTitle.textContent = opts.title;
        if (opts && opts.desc) gateDesc.textContent = opts.desc;
        if (opts && opts.error) {
          gateError.textContent = opts.error;
          gateError.hidden = false;
        } else {
          gateError.hidden = true;
        }
        gateSwitchBtn.hidden = !(opts && opts.showSwitch);
      }

      function renderClayRanking(el, title, rows, total, labelFn) {
        if (!el) return;
        const clean = Array.isArray(rows) ? rows.filter((r) => r && Number(r.value) > 0) : [];
        const denom = Math.max(1, total || Math.max(1, ...clean.map((r) => Number(r.value) || 0)));
        if (clean.length === 0) {
          el.innerHTML = '<h3>' + esc(title) + '</h3><p>No data yet</p>';
          return;
        }
        el.innerHTML =
          '<h3>' + esc(title) + '</h3>' +
          clean
            .map((r) => {
              const w = Math.min(100, Math.max(2, (Number(r.value) * 100) / denom));
              const lbl = labelFn ? labelFn(r.label) : r.label;
              return (
                '<div>' +
                  '<span>' + esc(lbl) + '</span>' +
                  '<strong>' + fmtNum(r.value) + '</strong>' +
                  '<i style="width:' + w.toFixed(1) + '%"></i>' +
                '</div>'
              );
            })
            .join('');
      }

      function renderMainChart(report) {
        const svg = document.getElementById('main-chart');
        const tip = document.getElementById('chart-tip');
        const tbody = document.getElementById('chart-table-body');
        const summary = document.getElementById('chart-table-summary');
        const pts = Array.isArray(report.series) ? report.series : [];
        if (!svg || pts.length === 0) return;

        const W = 960, H = 220, padL = 6, padR = 6, padT = 18, padB = 26;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const maxV = Math.max(1, ...pts.map((p) => p.visitors || 0));

        function xAt(i) { return pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW; }
        function yAt(v) { return padT + plotH - (v / maxV) * plotH; }

        const line = pts.map((p, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yAt(p.visitors || 0).toFixed(1)).join(' ');
        const area = line + ' L' + xAt(pts.length - 1).toFixed(1) + ',' + (padT + plotH) + ' L' + xAt(0).toFixed(1) + ',' + (padT + plotH) + ' Z';

        let grid = '';
        for (let g = 0; g <= 3; g++) {
          const gy = padT + (g / 3) * plotH;
          grid += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1" />';
        }

        const labelStep = Math.max(1, Math.ceil(pts.length / 7));
        let xLabels = '';
        for (let i = 0; i < pts.length; i += labelStep) {
          const d = new Date(pts[i].ts);
          const lbl = report.hourly
            ? String(d.getUTCHours()).padStart(2, '0') + ':00'
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
          xLabels += '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 6) + '" fill="#a6aaa7" font-size="11" font-family="IBM Plex Mono, monospace" text-anchor="middle">' + lbl + '</text>';
        }

        let hits = '';
        const colW = plotW / Math.max(1, pts.length);
        pts.forEach((p, i) => {
          const hx = Math.max(0, xAt(i) - colW / 2);
          hits += '<rect data-idx="' + i + '" x="' + hx.toFixed(1) + '" y="0" width="' + colW.toFixed(1) + '" height="' + H + '" fill="transparent" />';
        });

        svg.innerHTML =
          '<defs><linearGradient id="clayMintGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#59ff94" stop-opacity="0.22" />' +
          '<stop offset="100%" stop-color="#59ff94" stop-opacity="0.01" />' +
          '</linearGradient></defs>' +
          grid +
          '<path d="' + area + '" fill="url(#clayMintGrad)" />' +
          '<path d="' + line + '" fill="none" stroke="#59ff94" stroke-width="2.2" stroke-linejoin="round" />' +
          xLabels +
          hits;

        const fmtStamp = (ts) => {
          const d = new Date(ts);
          return report.hourly
            ? String(d.getUTCHours()).padStart(2, '0') + ':00 UTC'
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
        };

        svg.onmousemove = function (ev) {
          const idx = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-idx') : null;
          if (idx === null) return;
          const p = pts[Number(idx)];
          if (!p) return;
          tip.textContent = fmtStamp(p.ts) + ' · ' + fmtNum(p.visitors) + ' visitors · ' + fmtNum(p.pageviews) + ' views';
          tip.hidden = false;
        };
        svg.onmouseleave = function () { tip.hidden = true; };

        if (summary) summary.textContent = 'Unique visitors · ' + fmtStamp(pts[0].ts) + ' to ' + fmtStamp(pts[pts.length - 1].ts);
        if (tbody) {
          tbody.innerHTML = pts
            .slice()
            .reverse()
            .map((p) => '<tr><th scope="row">' + esc(fmtStamp(p.ts)) + '</th><td>' + fmtNum(p.visitors) + '</td></tr>')
            .join('');
        }
      }

      function renderGamesTable() {
        if (!lastReport) return;
        const tbody = document.getElementById('games-table-body');
        const colHead = document.getElementById('games-col-head');
        const labels = {
          topViewed: 'Views · visits that played',
          topPortalLaunches: 'Clicks',
          topPlays: 'Plays · avg. time',
          topRemixes: 'Remixes',
        };
        if (colHead) colHead.textContent = labels[currentGameMetric] || 'Count';
        const rows = (lastReport.games && lastReport.games[currentGameMetric]) || [];
        if (!tbody) return;
        if (rows.length === 0) {
          tbody.innerHTML = '<tr><td colspan="2" style="text-align:left;color:var(--muted)">No data yet</td></tr>';
          return;
        }
        tbody.innerHTML = rows
          .map(
            (r) =>
              '<tr><th scope="row"><a href="/play/' + encodeURIComponent(r.label) + '" target="_blank" rel="noopener">' +
              esc(r.label) + '</a></th><td>' + fmtNum(r.value) +
              (currentGameMetric === 'topPlays' ? ' · ' + (r.avgSeconds ? fmtDur(r.avgSeconds) : 'n/a') : '') +
              (currentGameMetric === 'topViewed' ? ' · ' + fmtShare(r.visitsPlayed, r.visits) : '') + '</td></tr>'
          )
          .join('');
      }

      // === Game review queue (catalog owner only; the server enforces this) ===
      const reviewPanel = document.getElementById('review-panel');
      const reviewList = document.getElementById('review-list');
      const reviewStatus = document.getElementById('review-status');
      let reviewItems = [];

      function renderReviewQueue() {
        reviewPanel.hidden = false;
        document.getElementById('review-count').textContent = reviewItems.length ? fmtNum(reviewItems.length) : '';
        reviewList.innerHTML = reviewItems.length === 0
          ? '<p>No games waiting.</p>'
          : reviewItems.map((g, i) =>
              '<div class="review-row"><div><strong>' + esc(g.title) + '</strong>' +
              '<a href="' + esc(g.playUrl) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(g.playUrl) + '</a>' +
              '<p>@' + esc(g.author) + ' · ' + esc(new Date(g.createdAt).toLocaleDateString()) + (g.tagline ? ' · ' + esc(g.tagline) : '') + '</p></div>' +
              '<div class="review-actions"><button type="button" class="stats-share" data-review="reject" data-index="' + i + '">Reject</button>' +
              '<button type="button" class="stats-share" data-review="approve" data-index="' + i + '">Approve</button></div></div>'
            ).join('');
      }

      async function loadReviewQueue() {
        try {
          const res = await fetch('/api/v1/submissions', { headers: authHeaders(), cache: 'no-store' });
          const data = await res.json();
          if (!data.ok) throw new Error(data.error);
          reviewItems = data.submissions;
          renderReviewQueue();
        } catch {
          reviewPanel.hidden = false;
          reviewStatus.textContent = 'Could not load the review queue. Refresh to try again.';
        }
      }

      reviewList.addEventListener('click', async (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-review]') : null;
        const game = btn && reviewItems[Number(btn.dataset.index)];
        if (!game) return;
        const action = btn.dataset.review;
        if (action === 'reject' && !window.confirm('Reject and delete "' + game.title + '"?')) return;
        reviewList.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try {
          const res = await fetch('/api/v1/submissions', {
            method: 'POST',
            headers: { ...authHeaders(), 'content-type': 'application/json' },
            body: JSON.stringify({ action: action, slug: game.slug, playUrl: game.playUrl }),
          });
          const data = await res.json();
          if (!data.ok) throw new Error(data.error);
          reviewItems = reviewItems.filter((g) => g !== game);
          reviewStatus.textContent = action === 'approve' ? game.title + ' is now live.' : game.title + ' was rejected.';
        } catch (err) {
          reviewStatus.textContent = (err && err.message) || 'Could not save that. Try again.';
        }
        renderReviewQueue();
      });

      // === Private creator reports (catalog owner only; the server enforces this) ===
      const reportPanel = document.getElementById('creator-reports');
      const reportList = document.getElementById('report-list');
      const reportStatus = document.getElementById('report-status');
      const reportSelect = document.getElementById('report-creator');
      const reportLinkRow = document.getElementById('report-link');
      const reportUrl = document.getElementById('report-url');

      async function callCreatorReports(body) {
        const res = await fetch('/api/v1/creator-reports', body
          ? { method: 'POST', headers: { ...authHeaders(), 'content-type': 'application/json' }, body: JSON.stringify(body) }
          : { headers: authHeaders(), cache: 'no-store' });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        return data;
      }

      async function loadCreatorReports() {
        reportPanel.hidden = false;
        try {
          const creators = (await callCreatorReports()).creators;
          const label = (c) => '@' + c.x + (c.name === '@' + c.x ? '' : ' (' + c.name + ')');
          const withLink = creators.filter((c) => c.linkMadeAt);
          document.getElementById('report-count').textContent = withLink.length ? fmtNum(withLink.length) : '';
          reportSelect.innerHTML = '<option value="">Choose a creator…</option>' + creators.filter((c) => !c.linkMadeAt)
            .map((c) => '<option value="' + esc(c.x) + '">' + esc(label(c)) + '</option>').join('');
          reportList.innerHTML = withLink.map((c) =>
            '<div class="review-row"><div><strong>' + esc(label(c)) + '</strong><p>Link created ' + esc(new Date(c.linkMadeAt).toLocaleDateString()) + '</p></div>' +
            '<div class="review-actions"><button type="button" class="stats-share" data-report="turn-off" data-creator="' + esc(c.x) + '">Turn off</button>' +
            '<button type="button" class="stats-share" data-report="create" data-creator="' + esc(c.x) + '">New link</button></div></div>'
          ).join('');
        } catch {
          reportStatus.textContent = 'Could not load creator reports. Refresh to try again.';
        }
      }

      async function changeReport(action, creator) {
        reportPanel.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try {
          const data = await callCreatorReports({ action: action, creator: creator });
          reportLinkRow.hidden = !data.url;
          reportUrl.value = data.url || '';
          reportStatus.textContent = data.url
            ? 'Copy the link for @' + creator + ' now. It is not shown again.'
            : 'The link for @' + creator + ' no longer works.';
          await loadCreatorReports();
        } catch (err) {
          reportStatus.textContent = (err && err.message) || 'Could not save that. Try again.';
        }
        reportPanel.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      }

      document.getElementById('report-form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (reportSelect.value) changeReport('create', reportSelect.value);
      });
      reportList.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-report]') : null;
        if (!btn) return;
        if (!window.confirm('The current link for @' + btn.dataset.creator + ' will stop working. Continue?')) return;
        changeReport(btn.dataset.report, btn.dataset.creator);
      });
      document.getElementById('report-copy').addEventListener('click', async () => {
        reportUrl.select();
        try {
          await navigator.clipboard.writeText(reportUrl.value);
          reportStatus.textContent = 'Link copied.';
        } catch {
          reportStatus.textContent = 'The link is selected. Copy it with your keyboard.';
        }
      });

      // === Play links and daily goals (catalog owner only; the server enforces this) ===
      // Opens one game, shows its list with one item on each line, and saves the whole list.
      function setUpGameList(name, api, lines, onShow) {
        const get = (part) => document.getElementById(name + '-' + part);
        const form = get('form');
        const text = get('text');
        const status = get('status');
        let slug = '';

        async function call(query, options) {
          const res = await fetch(api + query, { cache: 'no-store', ...options });
          const data = await res.json();
          if (!data.ok) throw new Error(data.error);
          return data;
        }
        function show(data, saved) {
          slug = data.slug;
          get('game').textContent = data.title;
          text.value = lines(data).join('\\n');
          form.hidden = false;
          status.textContent = onShow(data, saved);
        }
        get('find').addEventListener('submit', async (e) => {
          e.preventDefault();
          const wanted = get('slug').value.trim().split('/play/').pop().split(/[/?#]/)[0].toLowerCase();
          form.hidden = true;
          get('game').textContent = '';
          onShow(null);
          try {
            show(await call('?slug=' + encodeURIComponent(wanted), { headers: authHeaders() }), false);
          } catch (err) {
            status.textContent = (err && err.message) || 'Could not open that game. Try again.';
          }
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const button = form.querySelector('button');
          button.disabled = true;
          try {
            const list = text.value.split('\\n').map((line) => line.trim()).filter(Boolean);
            const headers = { ...authHeaders(), 'content-type': 'application/json' };
            show(await call('', { method: 'POST', headers: headers, body: JSON.stringify({ slug: slug, [name]: list }) }), true);
          } catch (err) {
            status.textContent = (err && err.message) || 'Could not save that. Try again.';
          }
          button.disabled = false;
        });
      }

      setUpGameList('links', '/api/v1/game-links', (data) => data.links.map((link) => link.url), (data, saved) => {
        // The server checks how a link is written, not whether the page exists, so offer each one to open.
        const list = document.getElementById('links-saved');
        const links = data ? data.links : [];
        list.hidden = links.length === 0;
        list.replaceChildren('Open each one to check it: ');
        links.forEach((link, i) => {
          const a = document.createElement('a');
          a.href = link.url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = link.label;
          list.append(i ? ', ' : '', a);
        });
        if (!data) return '';
        if (saved) return links.length ? 'Saved. The page shows them within a minute.' : 'The links were removed.';
        return links.length ? 'These links are on the page now.' : data.title + ' has no other links yet.';
      });
      setUpGameList('goals', '/api/v1/game-goals', (data) => data.goals, (data, saved) => {
        if (!data) return '';
        if (saved) return data.goals.length ? 'Saved. The page shows today’s goal within a minute.' : 'The goals were removed.';
        return data.goals.length ? 'These goals are on the page now.' : data.title + ' has no goals yet.';
      });

      function renderReport(report) {
        lastReport = report;
        gateView.hidden = true;
        dashView.hidden = false;

        if (report.viewer?.mode === 'admin') {
          viewerChip.textContent = '@' + report.viewer.githubLogin;
          viewerChip.hidden = false;
          shareBtn.hidden = false;
          signoutBtn.hidden = false;
          if (report.viewer.ownsCatalog) {
            loadReviewQueue();
            loadCreatorReports();
            document.getElementById('play-links').hidden = false;
            document.getElementById('daily-goals').hidden = false;
          }
        } else if (report.viewer?.mode === 'share') {
          const exp = new Date(report.viewer.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          viewerChip.textContent = 'shared · expires ' + exp;
          viewerChip.hidden = false;
          shareBtn.hidden = true;
          signoutBtn.hidden = true;
        }

        const startDay = (report.start || '').slice(0, 10);
        const endDay = (report.updated || '').slice(0, 10);
        document.getElementById('range-window').textContent =
          report.hourly ? 'Today · ' + endDay + ' UTC' : startDay + ' to ' + endDay + ' UTC';
        document.getElementById('updated-at').textContent =
          'Updated ' + new Date(report.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const a = report.audience || {};
        const t = report.traffic || {};
        const acq = report.acquisition?.totals || {};

        document.getElementById('kpi-primary').innerHTML = [
          ['Unique visitors', fmtNum(a.visitors)],
          ['Sessions', fmtNum(a.sessions)],
          ['Pageviews', fmtNum(a.pageviews)],
          ['Avg. active time', fmtDur(a.avgSeconds)],
        ]
          .map(([dt, dd]) => '<div><dt>' + dt + '</dt><dd>' + dd + '</dd></div>')
          .join('');

        document.getElementById('kpi-secondary').innerHTML = [
          ['Likely human requests', fmtNum(t.humanRequests)],
          ['Automated requests', fmtNum(t.automatedRequests)],
          ['Conversions', fmtNum(a.conversions) + ' (' + (a.conversionRate || 0) + '%)'],
          ['Client errors', fmtNum(a.errorSessions)],
        ]
          .map(([dt, dd]) => '<div><dt>' + dt + '</dt><dd>' + dd + '</dd></div>')
          .join('');

        document.getElementById('traffic-note').textContent =
          'Edge requests include page hits and automated crawlers. Browsers with DNT or GPC enabled are excluded from session counts.';

        renderMainChart(report);

        const totalVis = Math.max(1, a.visitors || 0);
        renderClayRanking(
          document.getElementById('countries-list'),
          'Countries',
          report.countries,
          totalVis,
          (code) => (/^[A-Z]{2}$/.test(code) && regions ? regions.of(code) || code : code)
        );
        const devNames = { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet', other: 'Other' };
        renderClayRanking(
          document.getElementById('devices-list'),
          'Devices',
          report.devices,
          totalVis,
          (d) => devNames[d] || d
        );
        renderClayRanking(document.getElementById('sources-list'), 'Sources', report.sources, Math.max(1, a.sessions || 0));

        const gr = report.growth || {};
        document.getElementById('kpi-growth').innerHTML = [
          ['People who downloaded', gr.downloads, 'download'],
          ['People who posted on X', gr.xPosts, 'post'],
          ['People who opened X to share', gr.xShares, 'click'],
          ['Unlocked with an invite', gr.invites, 'unlock'],
        ]
          .map(([dt, g, unit]) => {
            const n = g || { people: 0, times: 0, peopleEver: 0 };
            return '<div><dt>' + dt + '</dt><dd>' + fmtNum(n.people) + '<small>' + fmtNum(n.times) + ' ' + unit + (n.times === 1 ? '' : 's') +
              ' · ' + fmtNum(n.peopleEver) + ' ' + (n.peopleEver === 1 ? 'person' : 'people') + ' all time</small></dd></div>';
          })
          .join('');

        const pl = report.plays || {};
        document.getElementById('kpi-plays').innerHTML = [
          ['Plays (site / app)', fmtNum(pl.web) + ' / ' + fmtNum(pl.app)],
          ['Visits that became plays', fmtShareOf(pl.visitsPlayed, pl.visits)],
          ['New players back next day', fmtShareOf(pl.cameBackNextDay, pl.newPlayers)],
          ['Site players back on 2+ days', fmtNum(pl.repeatPlayers) + ' of ' + fmtNum(pl.players)],
          ['Avg. play, where measured', pl.measured ? fmtDur(pl.avgSeconds) : 'n/a'],
          ['Typical load time', fmtLoad(pl.medianLoadMs)],
          ['Failed starts', fmtShareOf(pl.failedStarts, (pl.loads || 0) + (pl.failedStarts || 0))],
          ['App opens', fmtNum(pl.appOpens)],
        ]
          .map(([dt, dd]) => '<div><dt>' + dt + '</dt><dd>' + dd + '</dd></div>')
          .join('');

        renderGamesTable();

        document.getElementById('search-total-meta').textContent = fmtNum(acq.searches) + ' searches';
        const sBody = document.getElementById('searches-table-body');
        if (sBody) {
          const sRows = Array.isArray(report.searches) ? report.searches : [];
          sBody.innerHTML =
            sRows.length === 0
              ? '<tr><td colspan="2" style="text-align:left;color:var(--muted)">No searches yet</td></tr>'
              : sRows.map((r) => '<tr><th scope="row">' + esc(r.label) + '</th><td>' + fmtNum(r.value) + ' · ' + fmtNum(r.picks) + '</td></tr>').join('');
        }
        const mBody = document.getElementById('missed-table-body');
        if (mBody) {
          const mRows = Array.isArray(report.missedSearches) ? report.missedSearches : [];
          mBody.innerHTML =
            mRows.length === 0
              ? '<tr><td colspan="2" style="text-align:left;color:var(--muted)">None yet</td></tr>'
              : mRows.map((r) => '<tr><th scope="row">' + esc(r.label) + '</th><td>' + fmtNum(r.value) + '</td></tr>').join('');
        }

        const lBody = document.getElementById('loading-table-body');
        if (lBody) {
          const lRows = (report.games && report.games.loading) || [];
          lBody.innerHTML =
            lRows.length === 0
              ? '<tr><td colspan="2" style="text-align:left;color:var(--muted)">No data yet</td></tr>'
              : lRows.map((r) => '<tr><th scope="row">' + esc(r.label) + '</th><td>' + fmtNum(r.fails) + ' · ' + fmtNum(r.quickExits) + ' · ' + fmtLoad(r.medianMs) + '</td></tr>').join('');
        }

        renderClayRanking(document.getElementById('areas-list'), 'Areas used', report.areas, Math.max(1, a.sessions || 0));

        const combinedAcq = [
          ...(report.acquisition?.downloads || []).map((r) => ({ label: 'Download · ' + r.label, value: r.value })),
          ...(report.acquisition?.unlocks || []).map((r) => ({ label: 'Early access · ' + r.label, value: r.value })),
          ...(acq.claySignins > 0 ? [{ label: 'Clay sign-ins', value: acq.claySignins }] : []),
          ...(acq.publishes > 0 ? [{ label: 'Game publishes', value: acq.publishes }] : []),
          ...(acq.challengePosts > 0 ? [{ label: 'Challenges posted', value: acq.challengePosts }] : []),
          ...(acq.challengeOpens > 0 ? [{ label: 'Challenge links opened', value: acq.challengeOpens }] : []),
          ...(acq.waitlist > 0 ? [{ label: 'Waitlist', value: acq.waitlist }] : []),
        ].sort((x, y) => y.value - x.value);
        renderClayRanking(document.getElementById('downloads-list'), 'Downloads & unlocks', combinedAcq, 0);

        const cat = report.catalog || {};
        document.getElementById('catalog-meta').textContent =
          fmtNum(cat.publicGames) + ' games · ' + fmtNum(cat.embeddedVectors) + ' vectors';
        const catRows = [
          ...(cat.byPlatform || []),
          { label: 'Verified ghosts', value: cat.ghostRuns || 0 },
        ];
        renderClayRanking(document.getElementById('catalog-list'), 'Catalog', catRows, cat.publicGames || 1);
      }

      // === Google Search Console Panel (exact clay.now/analytics SearchPanel behavior) ===
      function fmtDelta(cur, prev, kind) {
        if (prev === null || prev === undefined) return '';
        const diff = cur - prev;
        if (kind === 'position') {
          if (Math.abs(diff) < 0.05) return 'no change';
          const sign = diff < 0 ? '+' : '-';
          return sign + Math.abs(diff).toFixed(1) + ' vs prior';
        }
        if (kind === 'ctr') {
          const pts = (diff * 100).toFixed(1);
          return (diff >= 0 ? '+' : '') + pts + ' pp vs prior';
        }
        if (prev === 0) return cur > 0 ? '+100% vs prior' : '';
        const pct = Math.round((diff / prev) * 100);
        return (pct >= 0 ? '+' : '') + pct + '% vs prior';
      }

      function renderSearchTrendSvg(rows) {
        if (!rows || rows.length === 0) return '<p>No daily trend data yet.</p>';
        const sorted = rows.slice().sort((a, b) => a.label.localeCompare(b.label));
        const W = 960, H = 200, padL = 6, padR = 6, padT = 16, padB = 24;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const maxImp = Math.max(1, ...sorted.map((r) => r.impressions || 0));
        const maxClk = Math.max(1, ...sorted.map((r) => r.clicks || 0));
        const xAt = (i) => (sorted.length === 1 ? padL + plotW / 2 : padL + (i / (sorted.length - 1)) * plotW);
        const yImp = (v) => padT + plotH - (v / maxImp) * plotH;
        const yClk = (v) => padT + plotH - (v / maxClk) * plotH;
        const impLine = sorted.map((r, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yImp(r.impressions).toFixed(1)).join(' ');
        const clkLine = sorted.map((r, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yClk(r.clicks).toFixed(1)).join(' ');
        const step = Math.max(1, Math.ceil(sorted.length / 7));
        let labels = '';
        for (let i = 0; i < sorted.length; i += step) {
          labels += '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 4) + '" fill="#a6aaa7" font-size="11" font-family="IBM Plex Mono, monospace" text-anchor="middle">' + esc(sorted[i].label.slice(5)) + '</text>';
        }
        const colW = plotW / Math.max(1, sorted.length);
        let hits = '';
        sorted.forEach((r, i) => {
          const hx = Math.max(0, xAt(i) - colW / 2);
          hits += '<rect data-sc-idx="' + i + '" x="' + hx.toFixed(1) + '" y="0" width="' + colW.toFixed(1) + '" height="' + H + '" fill="transparent" />';
        });
        return (
          '<figure class="stats-chart search-trend">' +
            '<figcaption>' +
              '<strong>Search performance</strong>' +
              '<strong class="search-impressions legend-line">Impressions</strong>' +
              '<strong class="search-clicks legend-line">Clicks</strong>' +
            '</figcaption>' +
            '<div class="stats-plot">' +
              '<svg id="sc-trend-svg" viewBox="0 0 960 200" preserveAspectRatio="none">' +
                '<path d="' + impLine + '" fill="none" stroke="#59ff94" stroke-width="2" stroke-linejoin="round" />' +
                '<path d="' + clkLine + '" fill="none" stroke="#f3f4f2" stroke-width="1.8" stroke-dasharray="5 4" stroke-linejoin="round" />' +
                labels + hits +
              '</svg>' +
              '<span class="plot-readout" id="sc-trend-tip" hidden></span>' +
            '</div>' +
          '</figure>'
        );
      }

      function renderSearchConsolePanel() {
        const container = document.getElementById('sc-body');
        if (!container) return;
        const data = scState.report;
        if (!data) {
          container.innerHTML = '<p role="status">Loading Search Console...</p>';
          return;
        }
        if (data.configured === false) {
          container.innerHTML =
            '<p>Search Console is not connected.</p>' +
            '<div class="search-setup-hint">Add your Google service-account JSON secret to <code>capslock-web</code> (same format as <code>CLAY_SEARCH_CONSOLE</code>):<br/><code>npx wrangler secret put CAPSLOCK_SEARCH_CONSOLE</code></div>';
          return;
        }
        if (!data.ok) {
          container.innerHTML = '<p>' + esc(data.error || 'Search Console data unavailable.') + '</p>';
          return;
        }

        const totals = data.totals;
        const prev = data.previous?.totals;
        const dims = [
          ['query', 'Search terms'],
          ['page', 'Pages'],
          ['country', 'Countries'],
          ['device', 'Devices'],
          ['date', 'Dates'],
        ];
        const insights = [
          ['all', 'All'],
          ['easy', 'Easy wins'],
          ['low', 'Low CTR'],
          ['new', 'New search terms'],
        ];

        let viewDim = scState.target ? (scState.target.dimension === 'query' ? 'page' : 'query') : scState.dimension;
        let rows = scState.target ? scState.detailRows : (data.rows && data.rows[viewDim]);
        const newSet = new Set(data.newTerms || []);
        if (!scState.target && Array.isArray(rows)) {
          if (scState.insight === 'easy') rows = rows.filter((r) => r.position >= 4 && r.position <= 20);
          else if (scState.insight === 'low') rows = rows.filter((r) => r.impressions >= 20 && r.ctr < 0.02);
          else if (scState.insight === 'new') rows = data.newTerms ? rows.filter((r) => newSet.has(r.label)) : null;
        }

        const fmtRowLabel = (val) => {
          if (viewDim === 'page') return stripOriginPath(val);
          if (viewDim === 'country') {
            const up = String(val).toUpperCase();
            return up.length === 2 && regions ? regions.of(up) || up : up;
          }
          if (viewDim === 'device') return val.slice(0, 1).toUpperCase() + val.slice(1).toLowerCase();
          return val;
        };

        const qFilter = scState.filter.trim().toLowerCase();
        const sortedRows = Array.isArray(rows)
          ? rows
              .filter((r) => !qFilter || fmtRowLabel(r.label).toLowerCase().includes(qFilter))
              .sort((a, b) => {
                const diff = scState.sort === 'date' ? a.label.localeCompare(b.label) : (a[scState.sort] || 0) - (b[scState.sort] || 0);
                return (scState.asc ? diff : -diff) || (b.impressions || 0) - (a.impressions || 0);
              })
          : null;

        const pageSize = 10;
        const start = sortedRows && scState.offset < sortedRows.length ? scState.offset : 0;
        const slice = sortedRows ? sortedRows.slice(start, start + pageSize) : [];
        const sortCols = [
          ['clicks', 'Clicks'],
          ['impressions', 'Impressions'],
          ['ctr', 'CTR'],
          ['position', 'Avg. position'],
        ];

        const indexHtml = scState.indexReport
          ? '<div class="stats-counts stats-search"><table><thead><tr><th scope="col">Page</th><th scope="col">Indexed</th><th scope="col">Coverage</th></tr></thead><tbody>' +
            (scState.indexReport.pages || [])
              .map(
                (p) =>
                  '<tr><th scope="row">' + esc(p.path) + '</th><td>' +
                  (p.indexed === true ? 'Indexed' : p.indexed === false ? 'Not indexed' : 'Unknown') +
                  '</td><td>' + esc(p.reason || 'Unavailable') + '</td></tr>'
              )
              .join('') +
            '</tbody></table></div>'
          : scState.indexLoading
            ? '<p role="status">Checking index status...</p>'
            : '<p>Open to inspect key capslock.run URLs in Google Search Console.</p>';

        container.innerHTML =
          '<div class="stats-time search-dates">' +
            '<div class="seg-pills" role="group" aria-label="Search Console range">' +
              ['7', '28', '90']
                .map(
                  (d) =>
                    '<button type="button" data-sc-preset="' + d + '" aria-pressed="' + (scState.preset === d ? 'true' : 'false') + '">' +
                    d + ' days</button>'
                )
                .join('') +
            '</div>' +
            '<label>Start<input type="date" class="text-input" id="sc-start" value="' + esc(scState.start || data.startDate || '') + '" /></label>' +
            '<label>End<input type="date" class="text-input" id="sc-end" value="' + esc(scState.end || data.endDate || '') + '" /></label>' +
            '<button type="button" class="stats-share" id="sc-apply-dates">Apply</button>' +
            '<a href="' + SC_EXTERNAL_URL + '" target="_blank" rel="noopener" style="margin-left:auto;font-size:12px;color:var(--muted)">Open Search Console ↗</a>' +
          '</div>' +
          (totals
            ? '<dl class="stats-users" data-accent="first">' +
                '<div><dt>Clicks</dt><dd>' + fmtNum(totals.clicks) + '<span class="search-delta">' + esc(fmtDelta(totals.clicks, prev?.clicks, 'num')) + '</span></dd></div>' +
                '<div><dt>Impressions</dt><dd>' + fmtNum(totals.impressions) + '<span class="search-delta">' + esc(fmtDelta(totals.impressions, prev?.impressions, 'num')) + '</span></dd></div>' +
                '<div><dt>CTR</dt><dd>' + fmtPct(totals.ctr) + '<span class="search-delta">' + esc(fmtDelta(totals.ctr, prev?.ctr, 'ctr')) + '</span></dd></div>' +
                '<div><dt>Avg. position</dt><dd>' + fmtPos(totals.position) + '<span class="search-delta">' + esc(fmtDelta(totals.position, prev?.position, 'position')) + '</span></dd></div>' +
              '</dl>'
            : '<p>No Search Console clicks or impressions recorded for this range yet.</p>') +
          renderSearchTrendSvg(data.rows?.date) +
          '<div class="search-views">' +
            '<div class="seg-pills" role="group" aria-label="Dimension">' +
              dims
                .map(
                  ([id, lbl]) =>
                    '<button type="button" data-sc-dim="' + id + '" aria-pressed="' + (!scState.target && scState.dimension === id ? 'true' : 'false') + '">' +
                    lbl + '</button>'
                )
                .join('') +
            '</div>' +
            '<div class="seg-pills" role="group" aria-label="Opportunities">' +
              insights
                .map(
                  ([id, lbl]) =>
                    '<button type="button" data-sc-ins="' + id + '" aria-pressed="' + (!scState.target && scState.insight === id ? 'true' : 'false') + '">' +
                    lbl + '</button>'
                )
                .join('') +
            '</div>' +
          '</div>' +
          (scState.target
            ? '<div class="stats-time search-target">' +
                '<button type="button" class="stats-share" id="sc-back">← Back</button>' +
                '<strong>' + (scState.target.dimension === 'query' ? 'Search term' : 'Page') + ' · ' + esc(scState.target.dimension === 'page' ? stripOriginPath(scState.target.expression) : scState.target.expression) + '</strong>' +
              '</div>'
            : scState.insight === 'easy'
              ? '<p>Avg. position 4 to 20</p>'
              : scState.insight === 'low'
                ? '<p>Impressions &ge; 20 and CTR &lt; 2%</p>'
                : scState.insight === 'new'
                  ? '<p>Terms Google reported this period that were not in the previous one.</p>'
                  : '') +
          (viewDim === 'query' || viewDim === 'page'
            ? '<div class="stats-time" style="margin-top:10px"><input type="search" class="text-input" id="sc-filter" placeholder="Filter rows" value="' + esc(scState.filter) + '" /></div>'
            : '') +
          (scState.target && !scState.detailRows
            ? '<p role="status">Loading drill-down...</p>'
            : !sortedRows || sortedRows.length === 0
              ? '<p>No matching Search Console rows.</p>'
              : '<div class="stats-counts stats-search"><table><thead><tr>' +
                  '<th scope="col">' + esc((dims.find((d) => d[0] === viewDim) || ['', 'Row'])[1]) + '</th>' +
                  sortCols
                    .map(([k, lbl]) => {
                      const active = scState.sort === k;
                      return '<th scope="col"><button type="button" data-sc-sort="' + k + '">' + lbl + (active ? (scState.asc ? ' ↑' : ' ↓') : '') + '</button></th>';
                    })
                    .join('') +
                '</tr></thead><tbody>' +
                  slice
                    .map((r) => {
                      const canDrill = !scState.target && (viewDim === 'query' || viewDim === 'page');
                      const headCell = canDrill
                        ? '<button type="button" class="search-drill" data-sc-drill-dim="' + viewDim + '" data-sc-drill-expr="' + esc(r.label) + '">' + esc(fmtRowLabel(r.label)) + '</button>'
                        : esc(fmtRowLabel(r.label));
                      return (
                        '<tr>' +
                          '<th scope="row">' + headCell + '</th>' +
                          '<td>' + fmtNum(r.clicks) + '</td>' +
                          '<td>' + fmtNum(r.impressions) + '</td>' +
                          '<td>' + fmtPct(r.ctr) + '</td>' +
                          '<td>' + fmtPos(r.position) + '</td>' +
                        '</tr>'
                      );
                    })
                    .join('') +
                '</tbody></table></div>' +
                (sortedRows.length > pageSize
                  ? '<div class="stats-time" style="margin-top:12px">' +
                      '<button type="button" class="stats-share" id="sc-prev" ' + (start === 0 ? 'disabled' : '') + '>Previous</button>' +
                      '<span>' + (start + 1) + ' to ' + Math.min(start + pageSize, sortedRows.length) + ' / ' + sortedRows.length + '</span>' +
                      '<button type="button" class="stats-share" id="sc-next" ' + (start + pageSize >= sortedRows.length ? 'disabled' : '') + '>Next</button>' +
                    '</div>'
                  : '')) +
          '<details class="search-index" id="sc-index-details"' + (scState.indexReport || scState.indexLoading ? ' open' : '') + '>' +
            '<summary>Indexing</summary>' +
            indexHtml +
          '</details>';

        // Wire Search Console interactive events
        const scSvg = document.getElementById('sc-trend-svg');
        const scTip = document.getElementById('sc-trend-tip');
        if (scSvg && scTip && data.rows?.date) {
          const sortedDates = data.rows.date.slice().sort((a, b) => a.label.localeCompare(b.label));
          scSvg.onmousemove = (ev) => {
            const idx = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-sc-idx') : null;
            if (idx === null) return;
            const r = sortedDates[Number(idx)];
            if (!r) return;
            scTip.textContent = r.label + ' · ' + fmtNum(r.impressions) + ' imp · ' + fmtNum(r.clicks) + ' clicks';
            scTip.hidden = false;
          };
          scSvg.onmouseleave = () => { scTip.hidden = true; };
        }

        container.querySelectorAll('[data-sc-preset]').forEach((b) => {
          b.addEventListener('click', () => {
            scState.preset = b.getAttribute('data-sc-preset') || '28';
            scState.start = '';
            scState.end = '';
            scState.target = null;
            scState.offset = 0;
            loadSearchConsole();
          });
        });

        const applyDates = document.getElementById('sc-apply-dates');
        if (applyDates) {
          applyDates.addEventListener('click', () => {
            const s = document.getElementById('sc-start')?.value || '';
            const e = document.getElementById('sc-end')?.value || '';
            if (s && e) {
              scState.preset = 'custom';
              scState.start = s;
              scState.end = e;
              scState.target = null;
              scState.offset = 0;
              loadSearchConsole();
            }
          });
        }

        container.querySelectorAll('[data-sc-dim]').forEach((b) => {
          b.addEventListener('click', () => {
            scState.dimension = b.getAttribute('data-sc-dim') || 'query';
            scState.target = null;
            scState.insight = 'all';
            scState.offset = 0;
            scState.sort = scState.dimension === 'date' ? 'date' : 'clicks';
            scState.asc = false;
            renderSearchConsolePanel();
          });
        });

        container.querySelectorAll('[data-sc-ins]').forEach((b) => {
          b.addEventListener('click', () => {
            scState.insight = b.getAttribute('data-sc-ins') || 'all';
            scState.target = null;
            scState.dimension = scState.insight === 'low' ? 'page' : 'query';
            scState.sort = scState.insight === 'all' ? 'clicks' : 'impressions';
            scState.asc = false;
            scState.offset = 0;
            renderSearchConsolePanel();
          });
        });

        container.querySelectorAll('[data-sc-sort]').forEach((b) => {
          b.addEventListener('click', () => {
            const key = b.getAttribute('data-sc-sort') || 'clicks';
            scState.asc = scState.sort === key ? !scState.asc : key === 'position';
            scState.sort = key;
            scState.offset = 0;
            renderSearchConsolePanel();
          });
        });

        container.querySelectorAll('[data-sc-drill-dim]').forEach((b) => {
          b.addEventListener('click', () => {
            const dimension = b.getAttribute('data-sc-drill-dim');
            const expression = b.getAttribute('data-sc-drill-expr');
            if (!dimension || !expression) return;
            scState.target = { dimension, expression };
            scState.detailRows = null;
            scState.offset = 0;
            renderSearchConsolePanel();
            loadSearchConsoleDrill(dimension, expression);
          });
        });

        const backBtn = document.getElementById('sc-back');
        if (backBtn) {
          backBtn.addEventListener('click', () => {
            scState.target = null;
            scState.detailRows = null;
            scState.offset = 0;
            renderSearchConsolePanel();
          });
        }

        const filterInput = document.getElementById('sc-filter');
        if (filterInput) {
          filterInput.addEventListener('input', (ev) => {
            scState.filter = ev.target.value || '';
            scState.offset = 0;
            renderSearchConsolePanel();
            const restored = document.getElementById('sc-filter');
            if (restored) {
              restored.focus();
              restored.setSelectionRange(restored.value.length, restored.value.length);
            }
          });
        }

        const prevBtn = document.getElementById('sc-prev');
        if (prevBtn) prevBtn.addEventListener('click', () => { scState.offset = Math.max(0, scState.offset - 10); renderSearchConsolePanel(); });
        const nextBtn = document.getElementById('sc-next');
        if (nextBtn) nextBtn.addEventListener('click', () => { scState.offset += 10; renderSearchConsolePanel(); });

        const idxDetails = document.getElementById('sc-index-details');
        if (idxDetails) {
          idxDetails.addEventListener('toggle', () => {
            if (idxDetails.open && !scState.indexReport && !scState.indexLoading) {
              loadSearchConsoleIndex();
            }
          });
        }
      }

      async function loadSearchConsole() {
        const qs = scState.preset === 'custom' && scState.start && scState.end
          ? 'start=' + encodeURIComponent(scState.start) + '&end=' + encodeURIComponent(scState.end)
          : 'days=' + encodeURIComponent(scState.preset);
        try {
          const r = await fetch('/api/v1/analytics/search?' + qs, { headers: authHeaders(), cache: 'no-store' });
          scState.report = await r.json();
        } catch {
          scState.report = { ok: false, configured: true, error: 'Could not reach Search Console.' };
        }
        renderSearchConsolePanel();
      }

      async function loadSearchConsoleDrill(dimension, expression) {
        const qs = scState.preset === 'custom' && scState.start && scState.end
          ? 'start=' + encodeURIComponent(scState.start) + '&end=' + encodeURIComponent(scState.end)
          : 'days=' + encodeURIComponent(scState.preset);
        try {
          const r = await fetch('/api/v1/analytics/search?' + qs, {
            method: 'POST',
            headers: { ...authHeaders(), 'content-type': 'application/json' },
            body: JSON.stringify({ dimension, expression }),
          });
          const d = await r.json();
          scState.detailRows = Array.isArray(d.rows) ? d.rows : [];
        } catch {
          scState.detailRows = [];
        }
        renderSearchConsolePanel();
      }

      async function loadSearchConsoleIndex() {
        scState.indexLoading = true;
        renderSearchConsolePanel();
        try {
          const r = await fetch('/api/v1/analytics/search?index=1', { headers: authHeaders(), cache: 'no-store' });
          const d = await r.json();
          scState.indexReport = d.ok ? d : { pages: [] };
        } catch {
          scState.indexReport = { pages: [] };
        } finally {
          scState.indexLoading = false;
        }
        renderSearchConsolePanel();
      }

      async function fetchReport(range) {
        currentRange = range || currentRange;
        document.querySelectorAll('[data-range]').forEach((btn) => {
          btn.setAttribute('aria-pressed', btn.getAttribute('data-range') === currentRange ? 'true' : 'false');
        });
        const res = await fetch('/api/v1/analytics/report?range=' + encodeURIComponent(currentRange), {
          headers: authHeaders(),
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
        if (res.ok && data.ok) {
          renderReport(data);
          if (!scState.report) loadSearchConsole();
          return 'ok';
        }
        if (res.status === 403) {
          showGate({
            title: 'Access restricted',
            desc: 'This analytics view is limited to authorized CAPSLOCK GitHub owners.',
            error: data.error || 'Your GitHub account does not have analytics access.',
            showSwitch: true,
          });
          return 'forbidden';
        }
        if (res.status === 401 && readToken() && !shareToken) clearToken();
        showGate({
          title: 'Analytics',
          desc: 'Private traffic, game telemetry, and Search Console performance for capslock.run.',
          error: shareToken ? data.error : '',
          showSwitch: false,
        });
        return 'unauth';
      }

      async function trySilentSso() {
        try {
          const r = await fetch(SSO_URL, { credentials: 'include' });
          if (!r.ok) return false;
          const d = await r.json();
          if (d && (d.authenticated || d.ok) && d.sessionToken) {
            writeToken(d.sessionToken, d.user?.handle || '');
            try { sessionStorage.removeItem(SIGNOUT_KEY); } catch {}
            return true;
          }
        } catch {}
        return false;
      }

      document.querySelectorAll('[data-range]').forEach((btn) => {
        btn.addEventListener('click', () => fetchReport(btn.getAttribute('data-range') || '7d'));
      });

      document.querySelectorAll('[data-gmetric]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentGameMetric = btn.getAttribute('data-gmetric') || 'topViewed';
          document.querySelectorAll('[data-gmetric]').forEach((b) => {
            b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          });
          renderGamesTable();
        });
      });

      refreshBtn.addEventListener('click', () => {
        fetchReport(currentRange);
        loadSearchConsole();
      });

      shareBtn.addEventListener('click', async () => {
        const token = readToken();
        if (!token) return;
        shareBtn.disabled = true;
        try {
          const r = await fetch('/api/v1/analytics/share', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + token },
          });
          const d = await r.json();
          if (r.ok && d.ok && d.token) {
            const url = location.origin + '/analytics#share=' + d.token;
            shareBannerUrl.textContent = url;
            shareBanner.hidden = false;
            try { await navigator.clipboard.writeText(url); } catch {}
          }
        } finally {
          shareBtn.disabled = false;
        }
      });

      signoutBtn.addEventListener('click', () => {
        clearToken();
        shareToken = '';
        scState.report = null;
        try {
          sessionStorage.setItem(SIGNOUT_KEY, '1');
          sessionStorage.setItem(SSO_CHECKED_KEY, '1');
        } catch {}
        history.replaceState({}, '', '/analytics');
        showGate({
          title: 'Analytics',
          desc: 'Signed out. Sign in with GitHub to reopen analytics.',
          showSwitch: false,
        });
      });

      githubConnectBtn.addEventListener('click', () => {
        try {
          sessionStorage.removeItem(SIGNOUT_KEY);
          sessionStorage.setItem('capslock.analyticsReturn', '1');
        } catch {}
      });

      gateSwitchBtn.addEventListener('click', () => {
        clearToken();
        try {
          sessionStorage.removeItem(SIGNOUT_KEY);
          sessionStorage.setItem('capslock.analyticsReturn', '1');
        } catch {}
        location.href = GITHUB_LOGIN_URL;
      });

      (async function boot() {
        const hash = location.hash || '';
        const shareMatch = /share=([^&]+)/.exec(hash);
        if (shareMatch) {
          shareToken = decodeURIComponent(shareMatch[1]);
          await fetchReport('7d');
          return;
        }

        const params = new URLSearchParams(location.search);
        const ssoParam = params.get('clay_sso');
        if (ssoParam) {
          params.delete('clay_sso');
          history.replaceState({}, '', '/analytics' + (params.toString() ? '?' + params.toString() : ''));
          try { sessionStorage.setItem(SSO_CHECKED_KEY, '1'); } catch {}
        }

        const authCode = params.get('auth_code');
        if (authCode) {
          params.delete('auth_code');
          history.replaceState({}, '', '/analytics' + (params.toString() ? '?' + params.toString() : ''));
          try {
            const ex = await fetch('/api/v1/clay/exchange', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ code: authCode }),
            });
            const exData = await ex.json();
            if (ex.ok && exData.ok && exData.sessionToken) {
              writeToken(exData.sessionToken, exData.user?.handle || '');
              try { sessionStorage.removeItem(SIGNOUT_KEY); } catch {}
            }
          } catch {}
        }

        if (readToken()) {
          const st = await fetchReport('7d');
          if (st === 'ok' || st === 'forbidden') return;
        }

        let signedOut = false;
        let ssoChecked = false;
        try {
          signedOut = sessionStorage.getItem(SIGNOUT_KEY) === '1';
          ssoChecked = sessionStorage.getItem(SSO_CHECKED_KEY) === '1';
        } catch {}

        if (!signedOut && (await trySilentSso())) {
          await fetchReport('7d');
          return;
        }

        showGate({});
      })();

      async function recheckOnFocus() {
        if (!gateView.hidden && !shareToken) {
          let signedOut = false;
          try { signedOut = sessionStorage.getItem(SIGNOUT_KEY) === '1'; } catch {}
          if (!signedOut && (await trySilentSso())) {
            await fetchReport('7d');
          }
        }
      }
      window.addEventListener('focus', recheckOnFocus);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) recheckOnFocus();
      });
    })();
  </script>
</body>
</html>`;
}
