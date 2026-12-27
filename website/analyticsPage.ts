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
  <meta name="robots" content="noindex, nofollow" />
  <title>Analytics | CAPSLOCK</title>
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b0d10;
      --surface: #12151a;
      --surface-raised: #181c23;
      --border: rgba(255, 255, 255, 0.09);
      --border-strong: rgba(255, 255, 255, 0.17);
      --ink: #f4f6f8;
      --ink-secondary: #a4aebc;
      --ink-muted: #7b8696;
      --accent: #4ade80;
      --accent-ink: #04190c;
      --accent-soft: rgba(74, 222, 128, 0.14);
      --accent-border: rgba(74, 222, 128, 0.42);
      --sky: #38bdf8;
      --warn: #fbbf24;
      --danger: #f87171;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      --font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--ink); font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
    .tabular { font-variant-numeric: tabular-nums; }
    a { color: inherit; }
    button { font-family: inherit; cursor: pointer; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    .shell { max-width: 1180px; margin: 0 auto; padding: 24px 20px 64px; }
    .topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 14px; padding-bottom: 18px; border-bottom: 1px solid var(--border);
      margin-bottom: 24px;
    }
    .brand-group { display: flex; align-items: center; gap: 12px; }
    .brand {
      display: inline-flex; align-items: center; gap: 9px; text-decoration: none;
      font-weight: 700; letter-spacing: -0.02em; font-size: 0.96rem;
    }
    .brand-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
    .sep { color: var(--ink-muted); font-size: 0.85rem; }
    .page-label { font-family: var(--font-mono); font-size: 0.78rem; color: var(--ink-secondary); }

    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .seg {
      display: inline-flex; padding: 3px; border-radius: 10px;
      background: var(--surface); border: 1px solid var(--border);
    }
    .seg button {
      border: 0; background: transparent; color: var(--ink-secondary);
      padding: 6px 12px; border-radius: 7px; font-size: 0.8rem; font-weight: 600;
      transition: background-color 140ms ease, color 140ms ease;
    }
    .seg button[aria-pressed="true"] { background: var(--surface-raised); color: var(--ink); }
    .seg button:hover { color: var(--ink); }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      height: 34px; padding: 0 13px; border-radius: 9px; font-size: 0.8rem; font-weight: 600;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      text-decoration: none; transition: border-color 140ms ease, background-color 140ms ease, transform 140ms var(--ease-out);
    }
    .btn:hover { border-color: var(--border-strong); background: var(--surface-raised); }
    .btn:active { transform: scale(0.98); }
    .btn-primary { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
    .btn-primary:hover { background: #6ee79a; border-color: transparent; }
    .viewer-chip {
      height: 34px; padding: 0 11px; border-radius: 9px;
      display: inline-flex; align-items: center; gap: 7px;
      background: var(--surface); border: 1px solid var(--border);
      font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-secondary);
    }

    /* Auth Gate */
    .gate-wrap {
      min-height: calc(100vh - 180px); display: flex; align-items: center; justify-content: center;
    }
    .gate-card {
      width: 100%; max-width: 420px; padding: 28px; border-radius: 16px;
      background: var(--surface); border: 1px solid var(--border);
    }
    .gate-kicker {
      font-family: var(--font-mono); font-size: 0.74rem; color: var(--accent);
      text-transform: uppercase; letter-spacing: 0.06em; margin: 0 0 10px;
    }
    .gate-card h1 { margin: 0 0 8px; font-size: 1.35rem; letter-spacing: -0.025em; }
    .gate-card p { margin: 0 0 20px; font-size: 0.88rem; line-height: 1.55; color: var(--ink-secondary); }
    .gate-actions { display: flex; flex-direction: column; gap: 10px; }
    .gate-actions .btn { height: 42px; font-size: 0.86rem; width: 100%; }
    .gate-error {
      margin: 0 0 16px; padding: 10px 12px; border-radius: 10px;
      background: rgba(248, 113, 113, 0.10); border: 1px solid rgba(248, 113, 113, 0.28);
      color: #fca5a5; font-size: 0.82rem; line-height: 1.45;
    }

    /* Status / Share Banner */
    .status-strip {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 10px; margin-bottom: 18px; font-size: 0.78rem; color: var(--ink-muted);
      font-family: var(--font-mono);
    }
    .share-banner {
      margin-bottom: 18px; padding: 11px 14px; border-radius: 11px;
      background: var(--accent-soft); border: 1px solid var(--accent-border);
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 0.8rem; color: var(--ink);
    }
    .share-banner code {
      font-family: var(--font-mono); font-size: 0.74rem; color: var(--accent);
      word-break: break-all;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 12px; margin-bottom: 16px;
    }
    .kpi {
      padding: 15px 16px; border-radius: 13px; background: var(--surface); border: 1px solid var(--border);
    }
    .kpi dt { font-size: 0.76rem; color: var(--ink-muted); margin: 0 0 6px; font-weight: 500; }
    .kpi dd { margin: 0; font-size: 1.55rem; font-weight: 700; letter-spacing: -0.025em; }
    .kpi .sub { margin-top: 5px; font-family: var(--font-mono); font-size: 0.72rem; color: var(--ink-secondary); }

    /* Cards & Layout */
    .panel {
      padding: 18px 20px; border-radius: 14px; background: var(--surface);
      border: 1px solid var(--border); margin-bottom: 16px;
    }
    .panel-head {
      display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
      gap: 10px; margin-bottom: 14px;
    }
    .panel-head h2 { margin: 0; font-size: 0.98rem; font-weight: 700; letter-spacing: -0.015em; }
    .panel-head .meta { font-family: var(--font-mono); font-size: 0.74rem; color: var(--ink-muted); }

    .two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .three-col { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }

    /* Chart */
    .chart-wrap { position: relative; width: 100%; height: 220px; }
    .chart-svg { width: 100%; height: 100%; display: block; overflow: visible; }
    .chart-legend {
      display: flex; flex-wrap: wrap; gap: 16px; font-size: 0.76rem; color: var(--ink-secondary);
    }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .legend-swatch { width: 10px; height: 3px; border-radius: 2px; }
    .chart-tip {
      position: absolute; top: 8px; right: 8px; pointer-events: none;
      padding: 8px 10px; border-radius: 9px; background: rgba(11, 13, 16, 0.92);
      border: 1px solid var(--border-strong); font-family: var(--font-mono);
      font-size: 0.74rem; color: var(--ink); line-height: 1.5;
    }
    .chart-note { margin: 12px 0 0; font-size: 0.78rem; color: var(--ink-muted); line-height: 1.5; }

    /* Ranking Bars */
    .rank-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .rank-row { position: relative; border-radius: 8px; overflow: hidden; background: rgba(255, 255, 255, 0.025); }
    .rank-bar {
      position: absolute; inset: 0 auto 0 0; background: rgba(74, 222, 128, 0.13);
      pointer-events: none; transition: width 260ms var(--ease-out);
    }
    .rank-bar-sky { background: rgba(56, 189, 248, 0.13); }
    .rank-content {
      position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 7px 10px; font-size: 0.82rem;
    }
    .rank-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rank-label a { text-decoration: none; }
    .rank-label a:hover { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
    .rank-val { font-family: var(--font-mono); font-size: 0.76rem; color: var(--ink-secondary); flex-shrink: 0; }
    .empty-note { margin: 4px 0 0; font-size: 0.8rem; color: var(--ink-muted); }

    .mini-tabs { display: inline-flex; gap: 4px; }
    .mini-tabs button {
      border: 1px solid var(--border); background: transparent; color: var(--ink-secondary);
      padding: 4px 9px; border-radius: 7px; font-size: 0.74rem; font-weight: 600;
    }
    .mini-tabs button[aria-pressed="true"] {
      background: var(--surface-raised); color: var(--ink); border-color: var(--border-strong);
    }

    [hidden] { display: none !important; }
    @media (max-width: 900px) {
      .two-col, .three-col { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand-group">
        <a class="brand" href="/">
          <span class="brand-dot" aria-hidden="true"></span>
          <span>CAPSLOCK</span>
        </a>
        <span class="sep">/</span>
        <span class="page-label">analytics</span>
      </div>
      <div class="toolbar" id="dash-toolbar" hidden>
        <div class="seg" role="group" aria-label="Date range">
          <button type="button" data-range="today" aria-pressed="false">Today</button>
          <button type="button" data-range="7d" aria-pressed="true">7 days</button>
          <button type="button" data-range="30d" aria-pressed="false">30 days</button>
        </div>
        <button type="button" class="btn" id="refresh-btn">Refresh</button>
        <button type="button" class="btn" id="share-btn" hidden>Share for 1 hour</button>
        <span class="viewer-chip" id="viewer-chip"></span>
        <button type="button" class="btn" id="signout-btn" hidden>Sign out</button>
      </div>
    </header>

    <section class="gate-wrap" id="gate-view">
      <div class="gate-card">
        <p class="gate-kicker">Private telemetry</p>
        <h1 id="gate-title">CAPSLOCK Analytics</h1>
        <p id="gate-desc">Privacy-first audience, search, game launch, and download telemetry. Restricted to project owners via GitHub Connect.</p>
        <div class="gate-error" id="gate-error" hidden></div>
        <div class="gate-actions">
          <a class="btn btn-primary" id="github-connect-btn" href="${githubLoginUrl}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>
            <span>Connect with GitHub</span>
          </a>
          <button type="button" class="btn" id="gate-switch-btn" hidden>Switch GitHub account</button>
          <a class="btn" href="/games">Back to CAPSLOCK Games</a>
        </div>
      </div>
    </section>

    <main id="dash-view" hidden>
      <div class="share-banner" id="share-banner" hidden>
        <span id="share-banner-text">1-hour read-only link copied:</span>
        <code id="share-banner-url"></code>
      </div>

      <div class="status-strip tabular">
        <span id="range-window"></span>
        <span id="updated-at"></span>
      </div>

      <dl class="kpi-grid tabular" id="kpi-primary"></dl>

      <section class="panel">
        <div class="panel-head">
          <h2>Audience &amp; traffic</h2>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:#4ade80"></span>Unique visitors</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#38bdf8"></span>Pageviews</span>
          </div>
        </div>
        <div class="chart-wrap" id="chart-wrap">
          <svg class="chart-svg" id="main-chart" viewBox="0 0 960 220" preserveAspectRatio="none" aria-label="Visitors and pageviews chart"></svg>
          <div class="chart-tip tabular" id="chart-tip" hidden></div>
        </div>
        <p class="chart-note" id="traffic-note"></p>
      </section>

      <div class="two-col">
        <section class="panel">
          <div class="panel-head">
            <h2>Sources &amp; AI referrers</h2>
            <span class="meta">Sessions</span>
          </div>
          <ul class="rank-list" id="sources-list"></ul>
        </section>

        <section class="panel">
          <div class="panel-head">
            <h2>Areas used</h2>
            <span class="meta">Sessions with trusted input</span>
          </div>
          <ul class="rank-list" id="areas-list"></ul>
        </section>
      </div>

      <div class="two-col">
        <section class="panel">
          <div class="panel-head">
            <h2>Top games</h2>
            <div class="mini-tabs" role="group" aria-label="Game metric">
              <button type="button" data-gmetric="topViewed" aria-pressed="true">Views</button>
              <button type="button" data-gmetric="topPortalLaunches" aria-pressed="false">CAPSLOCK</button>
              <button type="button" data-gmetric="topBrowserPlays" aria-pressed="false">Browser</button>
              <button type="button" data-gmetric="topRemixes" aria-pressed="false">Remix</button>
            </div>
          </div>
          <ul class="rank-list" id="games-list"></ul>
        </section>

        <section class="panel">
          <div class="panel-head">
            <h2>Top searches</h2>
            <span class="meta" id="search-total-meta"></span>
          </div>
          <ul class="rank-list" id="searches-list"></ul>
        </section>
      </div>

      <div class="three-col">
        <section class="panel">
          <div class="panel-head">
            <h2>Downloads &amp; unlocks</h2>
            <span class="meta">Events</span>
          </div>
          <ul class="rank-list" id="downloads-list"></ul>
        </section>

        <section class="panel">
          <div class="panel-head">
            <h2>Countries &amp; devices</h2>
            <span class="meta">Unique visitors</span>
          </div>
          <ul class="rank-list" id="countries-list"></ul>
          <div style="height:14px"></div>
          <ul class="rank-list" id="devices-list"></ul>
        </section>

        <section class="panel">
          <div class="panel-head">
            <h2>Catalog &amp; health</h2>
            <span class="meta" id="catalog-meta"></span>
          </div>
          <ul class="rank-list" id="catalog-list"></ul>
        </section>
      </div>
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

      const gateView = document.getElementById('gate-view');
      const gateTitle = document.getElementById('gate-title');
      const gateDesc = document.getElementById('gate-desc');
      const gateError = document.getElementById('gate-error');
      const gateSwitchBtn = document.getElementById('gate-switch-btn');
      const githubConnectBtn = document.getElementById('github-connect-btn');

      const dashView = document.getElementById('dash-view');
      const dashToolbar = document.getElementById('dash-toolbar');
      const viewerChip = document.getElementById('viewer-chip');
      const shareBtn = document.getElementById('share-btn');
      const signoutBtn = document.getElementById('signout-btn');
      const refreshBtn = document.getElementById('refresh-btn');
      const shareBanner = document.getElementById('share-banner');
      const shareBannerUrl = document.getElementById('share-banner-url');

      let currentRange = '7d';
      let currentGameMetric = 'topViewed';
      let lastReport = null;
      let shareToken = '';

      const regions = typeof Intl !== 'undefined' && Intl.DisplayNames
        ? new Intl.DisplayNames(['en'], { type: 'region' })
        : null;

      function fmtNum(n) {
        return Number(n || 0).toLocaleString('en-US');
      }

      function fmtDur(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (s < 60) return s + 's';
        const m = Math.floor(s / 60);
        const r = s % 60;
        return m + 'm ' + (r < 10 ? '0' : '') + r + 's';
      }

      function escapeText(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function readToken() {
        try {
          const raw = localStorage.getItem(CLAY_STORAGE_KEY);
          if (!raw) return '';
          const parsed = JSON.parse(raw);
          return typeof parsed?.token === 'string' ? parsed.token : '';
        } catch {
          return '';
        }
      }

      function writeToken(token, handle) {
        try {
          localStorage.setItem(CLAY_STORAGE_KEY, JSON.stringify({ token, handle: handle || '' }));
        } catch {}
      }

      function clearToken() {
        try { localStorage.removeItem(CLAY_STORAGE_KEY); } catch {}
      }

      function showGate(opts) {
        dashView.hidden = true;
        dashToolbar.hidden = true;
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

      function renderRankList(el, rows, opts) {
        if (!el) return;
        const clean = Array.isArray(rows) ? rows.filter((r) => r && Number(r.value) > 0) : [];
        if (clean.length === 0) {
          el.innerHTML = '<li class="empty-note">No data recorded in this period yet.</li>';
          return;
        }
        const max = Math.max(1, ...clean.map((r) => Number(r.value) || 0));
        const barClass = opts && opts.sky ? 'rank-bar rank-bar-sky' : 'rank-bar';
        el.innerHTML = clean
          .map((r) => {
            const pct = Math.max(3, Math.round((Number(r.value) / max) * 100));
            const rawLabel = opts && opts.labelFn ? opts.labelFn(r.label) : r.label;
            const labelHtml = opts && opts.gameLinks
              ? '<a href="/play/' + encodeURIComponent(r.label) + '" target="_blank" rel="noopener">' + escapeText(rawLabel) + '</a>'
              : escapeText(rawLabel);
            const extra = r.visitors && opts && opts.showVisitors
              ? ' · ' + fmtNum(r.visitors) + ' uniq'
              : '';
            return (
              '<li class="rank-row">' +
                '<div class="' + barClass + '" style="width:' + pct + '%"></div>' +
                '<div class="rank-content">' +
                  '<span class="rank-label">' + labelHtml + '</span>' +
                  '<span class="rank-val tabular">' + fmtNum(r.value) + extra + '</span>' +
                '</div>' +
              '</li>'
            );
          })
          .join('');
      }

      function renderChart(report) {
        const svg = document.getElementById('main-chart');
        const tip = document.getElementById('chart-tip');
        if (!svg) return;
        const pts = Array.isArray(report.series) ? report.series : [];
        if (pts.length === 0) {
          svg.innerHTML = '';
          return;
        }
        const W = 960, H = 220, padL = 8, padR = 8, padT = 16, padB = 26;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const maxV = Math.max(1, ...pts.map((p) => Math.max(p.visitors || 0, p.pageviews || 0)));

        function xAt(i) {
          return pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
        }
        function yAt(v) {
          return padT + plotH - (v / maxV) * plotH;
        }

        const pvLine = pts.map((p, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yAt(p.pageviews || 0).toFixed(1)).join(' ');
        const visLine = pts.map((p, i) => (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yAt(p.visitors || 0).toFixed(1)).join(' ');
        const visArea = visLine + ' L' + xAt(pts.length - 1).toFixed(1) + ',' + (padT + plotH) + ' L' + xAt(0).toFixed(1) + ',' + (padT + plotH) + ' Z';

        let gridLines = '';
        for (let g = 0; g <= 3; g++) {
          const gy = padT + (g / 3) * plotH;
          gridLines += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1" />';
        }

        const labelStep = Math.max(1, Math.ceil(pts.length / 7));
        let xLabels = '';
        for (let i = 0; i < pts.length; i += labelStep) {
          const d = new Date(pts[i].ts);
          const lbl = report.hourly
            ? String(d.getUTCHours()).padStart(2, '0') + ':00'
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
          xLabels += '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 6) + '" fill="#7b8696" font-size="11" font-family="IBM Plex Mono, monospace" text-anchor="middle">' + lbl + '</text>';
        }

        let hitRects = '';
        const colW = plotW / Math.max(1, pts.length);
        pts.forEach((p, i) => {
          const hx = Math.max(0, xAt(i) - colW / 2);
          hitRects += '<rect data-idx="' + i + '" x="' + hx.toFixed(1) + '" y="0" width="' + colW.toFixed(1) + '" height="' + H + '" fill="transparent" />';
        });

        svg.innerHTML =
          '<defs><linearGradient id="visGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#4ade80" stop-opacity="0.26" />' +
          '<stop offset="100%" stop-color="#4ade80" stop-opacity="0.01" />' +
          '</linearGradient></defs>' +
          gridLines +
          '<path d="' + visArea + '" fill="url(#visGrad)" />' +
          '<path d="' + pvLine + '" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linejoin="round" />' +
          '<path d="' + visLine + '" fill="none" stroke="#4ade80" stroke-width="2.2" stroke-linejoin="round" />' +
          xLabels +
          hitRects;

        svg.onmousemove = function (ev) {
          const rect = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-idx') : null;
          if (rect === null) return;
          const p = pts[Number(rect)];
          if (!p) return;
          const d = new Date(p.ts);
          const stamp = report.hourly
            ? d.toISOString().slice(0, 13).replace('T', ' ') + ':00 UTC'
            : d.toISOString().slice(0, 10) + ' UTC';
          tip.innerHTML =
            '<strong>' + stamp + '</strong><br/>' +
            'Visitors: ' + fmtNum(p.visitors) + ' · Pageviews: ' + fmtNum(p.pageviews) + '<br/>' +
            'Human req: ' + fmtNum(p.humanRequests) + ' · Automated: ' + fmtNum(p.automatedRequests);
          tip.hidden = false;
        };
        svg.onmouseleave = function () { tip.hidden = true; };
      }

      function renderGamesPanel() {
        if (!lastReport) return;
        const rows = (lastReport.games && lastReport.games[currentGameMetric]) || [];
        renderRankList(document.getElementById('games-list'), rows, {
          gameLinks: true,
          showVisitors: currentGameMetric === 'topViewed',
        });
      }

      function renderReport(report) {
        lastReport = report;
        gateView.hidden = true;
        dashView.hidden = false;
        dashToolbar.hidden = false;

        if (report.viewer?.mode === 'admin') {
          viewerChip.textContent = 'github · @' + report.viewer.githubLogin;
          shareBtn.hidden = false;
          signoutBtn.hidden = false;
        } else if (report.viewer?.mode === 'share') {
          const exp = new Date(report.viewer.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          viewerChip.textContent = 'shared link · expires ' + exp;
          shareBtn.hidden = true;
          signoutBtn.hidden = true;
        }

        const startDay = (report.start || '').slice(0, 10);
        const endDay = (report.updated || '').slice(0, 10);
        document.getElementById('range-window').textContent =
          report.hourly ? 'UTC today (' + endDay + ')' : startDay + ' to ' + endDay + ' (UTC)';
        document.getElementById('updated-at').textContent =
          'Updated ' + new Date(report.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        const a = report.audience || {};
        const t = report.traffic || {};
        const acq = report.acquisition?.totals || {};

        document.getElementById('kpi-primary').innerHTML = [
          { label: 'Unique visitors', val: fmtNum(a.visitors), sub: fmtNum(a.returningVisitors) + ' returning' },
          { label: 'Sessions', val: fmtNum(a.sessions), sub: fmtNum(a.pageviews) + ' pageviews' },
          { label: 'Avg active time', val: fmtDur(a.avgSeconds), sub: 'visible tab dwell' },
          { label: 'Conversions', val: fmtNum(a.conversions), sub: (a.conversionRate || 0) + '% of sessions' },
          { label: 'Downloads & launches', val: fmtNum((acq.downloads || 0) + (acq.portalLaunches || 0)), sub: fmtNum(acq.downloads) + ' dl · ' + fmtNum(acq.portalLaunches) + ' app' },
          { label: 'Client errors', val: fmtNum(a.errorSessions), sub: fmtNum(a.crashSessions) + ' crashes' },
        ]
          .map(
            (k) =>
              '<div class="kpi"><dt>' + k.label + '</dt><dd>' + k.val + '</dd><div class="sub">' + k.sub + '</div></div>'
          )
          .join('');

        document.getElementById('traffic-note').textContent =
          'Edge traffic in period: ' +
          fmtNum(t.humanRequests) +
          ' likely human page requests, ' +
          fmtNum(t.automatedRequests) +
          ' automated/crawler requests. DNT and GPC browsers are excluded.';

        renderChart(report);
        renderRankList(document.getElementById('sources-list'), report.sources);
        renderRankList(document.getElementById('areas-list'), report.areas, { sky: true });
        renderGamesPanel();

        document.getElementById('search-total-meta').textContent = fmtNum(acq.searches) + ' queries';
        renderRankList(document.getElementById('searches-list'), report.searches, { sky: true });

        const combinedAcq = [
          ...(report.acquisition?.downloads || []).map((r) => ({ label: 'Download · ' + r.label, value: r.value })),
          ...(report.acquisition?.unlocks || []).map((r) => ({ label: 'Early access · ' + r.label, value: r.value })),
          ...(acq.claySignins > 0 ? [{ label: 'Clay account sign-ins', value: acq.claySignins }] : []),
          ...(acq.publishes > 0 ? [{ label: 'Community game publishes', value: acq.publishes }] : []),
          ...(acq.waitlist > 0 ? [{ label: 'Waitlist signups', value: acq.waitlist }] : []),
        ].sort((x, y) => y.value - x.value);
        renderRankList(document.getElementById('downloads-list'), combinedAcq);

        renderRankList(document.getElementById('countries-list'), report.countries, {
          labelFn: (code) => (/^[A-Z]{2}$/.test(code) && regions ? regions.of(code) || code : code),
        });
        const devNames = { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet', other: 'Other' };
        renderRankList(document.getElementById('devices-list'), report.devices, {
          sky: true,
          labelFn: (d) => devNames[d] || d,
        });

        const cat = report.catalog || {};
        document.getElementById('catalog-meta').textContent =
          fmtNum(cat.publicGames) + ' games · ' + fmtNum(cat.embeddedVectors) + ' vectors';
        const catRows = [
          ...(cat.byPlatform || []),
          { label: 'Verified Ghost runs', value: cat.ghostRuns || 0 },
        ];
        renderRankList(document.getElementById('catalog-list'), catRows);
      }

      async function fetchReport(range) {
        currentRange = range || currentRange;
        document.querySelectorAll('[data-range]').forEach((btn) => {
          btn.setAttribute('aria-pressed', btn.getAttribute('data-range') === currentRange ? 'true' : 'false');
        });

        const headers = {};
        const token = readToken();
        if (shareToken) headers['x-analytics-share'] = shareToken;
        else if (token) headers['authorization'] = 'Bearer ' + token;

        const res = await fetch('/api/v1/analytics/report?range=' + encodeURIComponent(currentRange), {
          headers,
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
        if (res.ok && data.ok) {
          renderReport(data);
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
        if (res.status === 401 && token && !shareToken) {
          clearToken();
        }
        showGate({
          title: 'CAPSLOCK Analytics',
          desc: 'Privacy-first audience, search, game launch, and download telemetry. Restricted to project owners via GitHub Connect.',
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
        btn.addEventListener('click', () => {
          fetchReport(btn.getAttribute('data-range') || '7d');
        });
      });

      document.querySelectorAll('[data-gmetric]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentGameMetric = btn.getAttribute('data-gmetric') || 'topViewed';
          document.querySelectorAll('[data-gmetric]').forEach((b) => {
            b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          });
          renderGamesPanel();
        });
      });

      refreshBtn.addEventListener('click', () => fetchReport(currentRange));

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
        try {
          sessionStorage.setItem(SIGNOUT_KEY, '1');
          sessionStorage.setItem(SSO_CHECKED_KEY, '1');
        } catch {}
        history.replaceState({}, '', '/analytics');
        showGate({
          title: 'CAPSLOCK Analytics',
          desc: 'Signed out. Connect with GitHub to reopen analytics.',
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
        // 1. Check 1-hour share fragment (#share=...)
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

        // 2. Check OAuth auth_code returned from Clay GitHub Connect or first-party SSO check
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

        // 3. Existing local token
        if (readToken()) {
          const st = await fetchReport('7d');
          if (st === 'ok' || st === 'forbidden') return;
        }

        // 4. Silent cross-site clay.now SSO (Chrome / Arc / Edge / Brave)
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

        // 5. One-time top-level first-party SSO check (handles Safari ITP / blocked third-party cookies)
        if (!signedOut && !ssoChecked && navigator.cookieEnabled) {
          try {
            sessionStorage.setItem(SSO_CHECKED_KEY, '1');
            sessionStorage.setItem('capslock.analyticsReturn', '1');
          } catch {}
          location.replace(SSO_CHECK_URL);
          return;
        }

        showGate({});
      })();

      // Auto-unlock when switching back from clay.now tab after signing in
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
