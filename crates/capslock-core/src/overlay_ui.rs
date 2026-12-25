//! Embedded translucent monochrome + Omarchy/Windows theme-reactive Overlay Palette & Floating HUD HTML.
//!
//! Served locally from `http://127.0.0.1:4820/v1/overlay` and `http://127.0.0.1:4820/v1/hud`
//! with zero external CDN requests so Hyprland floating overlays and Windows borderless
//! WebView2/Chrome-App overlays render in <5ms offline.

/// Full Command Palette + Worlds + Friends + AI Agent Approval Gate Overlay HTML.
pub const OVERLAY_HTML: &str = r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>CAPSLOCK Overlay</title>
<link rel="stylesheet" href="/v1/theme.css" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --capslock-bg: #0b0d0f;
    --capslock-surface: #14181d;
    --capslock-fg: #f2f5f7;
    --capslock-muted: #8b95a1;
    --capslock-accent: #22c55e;
    --capslock-warning: #f59e0b;
    --capslock-border: #262c34;
  }
  body {
    background: color-mix(in srgb, var(--capslock-bg) 92%, transparent);
    color: var(--capslock-fg);
    font: 13px/1.45 ui-monospace, "JetBrains Mono", "SF Mono", Consolas, monospace;
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    user-select: none;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--capslock-border);
    background: var(--capslock-surface);
  }
  .badge {
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 4px;
    border: 1px solid var(--capslock-accent);
    color: var(--capslock-accent);
    letter-spacing: 0.06em;
  }
  #q {
    flex: 1;
    background: transparent;
    border: 0;
    color: var(--capslock-fg);
    font: inherit;
    font-size: 14px;
    outline: none;
  }
  main {
    flex: 1;
    display: grid;
    grid-template-columns: 1.4fr 1fr;
    gap: 12px;
    padding: 12px 14px;
    overflow: auto;
  }
  section {
    background: var(--capslock-surface);
    border: 1px solid var(--capslock-border);
    border-radius: 8px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h2 {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--capslock-muted);
    display: flex;
    justify-content: space-between;
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 6px;
    border: 1px solid transparent;
    background: color-mix(in srgb, var(--capslock-bg) 65%, transparent);
    cursor: pointer;
  }
  .item:hover, .item.sel {
    border-color: var(--capslock-accent);
  }
  .item .meta { font-size: 11px; color: var(--capslock-muted); }
  .pill {
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 99px;
    border: 1px solid var(--capslock-border);
    color: var(--capslock-muted);
    text-transform: uppercase;
  }
  .approval {
    border: 1px solid var(--capslock-warning);
    background: color-mix(in srgb, var(--capslock-warning) 10%, var(--capslock-bg));
    padding: 9px 10px;
    border-radius: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .btn-row { display: flex; gap: 6px; }
  button {
    font: inherit;
    font-size: 11px;
    padding: 4px 9px;
    border-radius: 5px;
    border: 1px solid var(--capslock-border);
    background: var(--capslock-bg);
    color: var(--capslock-fg);
    cursor: pointer;
  }
  button.primary {
    border-color: var(--capslock-accent);
    color: var(--capslock-accent);
  }
  .group-heading {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--capslock-muted);
    padding: 6px 4px 2px;
  }
  #action-panel {
    position: fixed;
    right: 14px;
    bottom: 42px;
    width: 260px;
    background: var(--capslock-surface);
    border: 1px solid var(--capslock-accent);
    border-radius: 8px;
    padding: 6px;
    display: none;
    flex-direction: column;
    gap: 4px;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
    z-index: 20;
  }
  #action-panel.open { display: flex; }
  #action-panel button { text-align: left; width: 100%; display: flex; justify-content: space-between; }
  footer {
    display: flex;
    justify-content: space-between;
    padding: 8px 14px;
    border-top: 1px solid var(--capslock-border);
    font-size: 11px;
    color: var(--capslock-muted);
  }
</style>
</head>
<body>
  <header>
    <span class="badge">⇪ CAPSLOCK</span>
    <input
      id="q"
      autofocus
      role="combobox"
      aria-autocomplete="list"
      aria-expanded="true"
      aria-controls="worlds"
      aria-activedescendant=""
      placeholder="Search Steam, Proton, Epic, UE5, Swingverse, friends, or @agent..."
    />
    <span id="os-chip" class="pill">capslock/0.1</span>
  </header>
  <main>
    <section>
      <h2><span>Worlds &amp; Games</span><span id="world-count">0</span></h2>
      <div id="worlds" role="listbox" aria-label="Worlds and Commands"></div>
    </section>
    <section>
      <h2><span>Human Approval Gate &amp; Live HUD</span><span id="approval-count">0 pending</span></h2>
      <div id="approvals"></div>
      <div id="telemetry" class="item" style="cursor:default"></div>
    </section>
  </main>
  <div id="action-panel" role="dialog" aria-label="Contextual Actions"></div>
  <footer>
    <span id="status-line">Connecting to 127.0.0.1:4820…</span>
    <span>↑↓ / Ctrl+N/P Move · Enter Run · Ctrl+K Actions · Esc Close</span>
  </footer>
<script>
let items = [];
let selected = 0;
let actionPanelOpen = false;
const FRECENCY_KEY = 'capslock.overlay.frecency.v1';

function loadFrecency() {
  try { return JSON.parse(localStorage.getItem(FRECENCY_KEY) || '{}'); } catch { return {}; }
}
function bumpFrecency(key) {
  if (!key) return;
  const map = loadFrecency();
  const prev = map[key] || { count: 0, ts: 0 };
  map[key] = { count: prev.count + 1, ts: Date.now() };
  try { localStorage.setItem(FRECENCY_KEY, JSON.stringify(map)); } catch {}
}
function resetFrecency(key) {
  const map = loadFrecency();
  delete map[key];
  try { localStorage.setItem(FRECENCY_KEY, JSON.stringify(map)); } catch {}
}
function frecencyScore(item) {
  const rec = loadFrecency()[item.id || item.label];
  if (!rec) return 0;
  const ageDays = Math.max(0, (Date.now() - rec.ts) / 86400000);
  return rec.count * (0.25 + 0.75 * Math.pow(0.5, ageDays / 7));
}

async function refresh() {
  const [state, walker, approvals] = await Promise.all([
    fetch('/v1/state').then(r => r.json()),
    fetch('/v1/walker').then(r => r.json()),
    fetch('/v1/approvals').then(r => r.json()),
  ]);
  document.getElementById('os-chip').textContent = state.client || 'capslock/0.1';
  document.getElementById('status-line').textContent =
    `${state.frontmostApp} · Theme: ${state.theme} · ${state.partySummary}`;
  items = walker.items || [];
  renderWorlds(false);
  renderApprovals(approvals.approvals || []);
  const t = state.telemetry;
  document.getElementById('telemetry').innerHTML = t
    ? `<div><strong>${esc(t.gameId)}</strong><div class="meta">Score ${esc(t.score)} · ${esc(t.elapsedMs)}ms${t.checkpoint ? ' · ' + esc(t.checkpoint) : ''}</div></div><span class="pill">${esc(t.state || 'live')}</span>`
    : `<div class="meta">No active live telemetry stream. Launch a world to connect :4820.</div>`;
}

let currentFiltered = [];

function renderWorlds(scrollSelected = true) {
  const input = document.getElementById('q');
  const q = input.value.trim().toLowerCase();
  const matches = items.filter(i => !q || (i.label + ' ' + i.detail + ' ' + i.kind).toLowerCase().includes(q));
  // Pending approvals pin at #1, then frecency + match score; flatten sections while searching.
  currentFiltered = matches.slice().sort((a, b) => {
    const aApp = a.kind === 'approval' ? 1000 : 0;
    const bApp = b.kind === 'approval' ? 1000 : 0;
    if (aApp !== bApp) return bApp - aApp;
    const aMatch = q && a.label.toLowerCase().startsWith(q) ? 50 : 0;
    const bMatch = q && b.label.toLowerCase().startsWith(q) ? 50 : 0;
    return (bMatch + frecencyScore(b)) - (aMatch + frecencyScore(a));
  }).slice(0, 24);

  if (selected >= currentFiltered.length) selected = Math.max(0, currentFiltered.length - 1);
  document.getElementById('world-count').textContent = String(currentFiltered.length);

  const el = document.getElementById('worlds');
  if (!currentFiltered.length) {
    el.innerHTML = `<div class="meta" style="padding:14px 4px">No matches for "${esc(q)}". Press Esc to clear.</div>`;
    input.setAttribute('aria-activedescendant', '');
    return;
  }

  let html = '';
  let lastGroup = '';
  currentFiltered.forEach((item, idx) => {
    const grp = q ? 'Best Matches' : (item.kind === 'approval' ? 'Pending Approval' : (frecencyScore(item) > 0 ? 'Frecent' : (item.kind || 'Worlds')));
    const isFirstInGroup = grp !== lastGroup;
    if (isFirstInGroup) {
      lastGroup = grp;
      html += `<div class="group-heading" data-group-heading="${esc(grp)}">${esc(grp)}</div>`;
    }
    const isSel = idx === selected;
    html += `
      <div
        id="opt-${idx}"
        role="option"
        aria-selected="${isSel ? 'true' : 'false'}"
        class="item ${isSel ? 'sel' : ''}"
        data-idx="${idx}"
        data-first-in-group="${isFirstInGroup ? '1' : '0'}"
        data-group="${esc(grp)}"
      >
        <div>
          <div>${esc(item.label)}</div>
          <div class="meta">${esc(item.detail)}</div>
        </div>
        <span class="pill">${esc(item.kind)}</span>
      </div>`;
  });
  el.innerHTML = html;

  const activeId = `opt-${selected}`;
  input.setAttribute('aria-activedescendant', activeId);

  el.querySelectorAll('.item').forEach(node => {
    node.addEventListener('click', () => triggerItem(currentFiltered[Number(node.dataset.idx)]));
  });

  if (scrollSelected) {
    const activeNode = document.getElementById(activeId);
    if (activeNode) {
      if (activeNode.dataset.firstInGroup === '1') {
        const heading = el.querySelector(`[data-group-heading="${CSS.escape(activeNode.dataset.group)}"]`);
        if (heading) heading.scrollIntoView({ block: 'nearest' });
      }
      activeNode.scrollIntoView({ block: 'nearest' });
    }
  }
}

function toggleActionPanel(forceState) {
  actionPanelOpen = typeof forceState === 'boolean' ? forceState : !actionPanelOpen;
  const panel = document.getElementById('action-panel');
  const item = currentFiltered[selected];
  if (!actionPanelOpen || !item) {
    panel.classList.remove('open');
    actionPanelOpen = false;
    return;
  }
  panel.innerHTML = `
    <button class="primary" id="act-run"><span>Run ${esc(item.label)}</span><span>↵</span></button>
    <button id="act-copy"><span>Copy Target / Label</span><span>Copy</span></button>
    <button id="act-reset"><span>Reset Frecency Ranking</span><span>Clear</span></button>
  `;
  panel.classList.add('open');
  document.getElementById('act-run').onclick = () => { toggleActionPanel(false); triggerItem(item); };
  document.getElementById('act-copy').onclick = () => {
    navigator.clipboard?.writeText(item.target || item.label).catch(() => {});
    toggleActionPanel(false);
  };
  document.getElementById('act-reset').onclick = () => {
    resetFrecency(item.id || item.label);
    toggleActionPanel(false);
    renderWorlds(false);
  };
}

function renderApprovals(list) {
  const pending = list.filter(a => a.status === 'pending');
  document.getElementById('approval-count').textContent = `${pending.length} pending`;
  const el = document.getElementById('approvals');
  if (!pending.length) {
    el.innerHTML = `<div class="meta">All AI agent proposals clear.</div>`;
    return;
  }
  el.innerHTML = pending.map(a => `
    <div class="approval">
      <div><strong>${esc(a.agent)}</strong> · <span class="meta">${esc(a.gameId)}</span></div>
      <div class="meta">${esc(a.summary)}</div>
      <div class="btn-row">
        <button class="primary" data-approval-id="${esc(a.id)}" data-decision="approve">Approve</button>
        <button data-approval-id="${esc(a.id)}" data-decision="reject">Reject</button>
      </div>
    </div>`).join('');
  el.querySelectorAll('button[data-approval-id]').forEach(btn => {
    btn.addEventListener('click', () => decide(btn.dataset.approvalId, btn.dataset.decision));
  });
}

async function decide(id, action) {
  if (action !== 'approve' && action !== 'reject') return;
  await fetch('/v1/approvals/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  refresh();
}

function isSafeLaunchTarget(target) {
  return /^(https:\/\/|capslock:\/\/|steam:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:[0-9]+)?(\/|$))/i.test(String(target || ''));
}

async function triggerItem(item) {
  if (!item) return;
  bumpFrecency(item.id || item.label);
  if (item.kind === 'approval' && item.approvalId) {
    await decide(item.approvalId, 'approve');
  } else if (item.kind === 'action') {
    await fetch('/v1/live/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: item.gameId, actionId: item.actionId })
    });
  } else if (item.target && isSafeLaunchTarget(item.target)) {
    window.open(item.target, '_blank', 'noopener,noreferrer');
  }
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

document.getElementById('q').addEventListener('input', () => {
  selected = 0;
  toggleActionPanel(false);
  renderWorlds(true);
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggleActionPanel();
    return;
  }
  if (e.key === 'Escape') {
    if (actionPanelOpen) { toggleActionPanel(false); return; }
    const input = document.getElementById('q');
    if (input.value) { input.value = ''; selected = 0; renderWorlds(true); return; }
    window.close();
    return;
  }
  if (actionPanelOpen) return;
  const maxIdx = Math.max(0, currentFiltered.length - 1);
  if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
    e.preventDefault();
    selected = Math.min(maxIdx, selected + 1);
    renderWorlds(true);
  } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
    e.preventDefault();
    selected = Math.max(0, selected - 1);
    renderWorlds(true);
  } else if (e.key === 'Home') {
    e.preventDefault();
    selected = 0;
    renderWorlds(true);
  } else if (e.key === 'End') {
    e.preventDefault();
    selected = maxIdx;
    renderWorlds(true);
  } else if (e.key === 'Enter' && currentFiltered[selected]) {
    e.preventDefault();
    triggerItem(currentFiltered[selected]);
  }
});

refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 1500);
</script>
</body>
</html>
"#;

/// Compact translucent floating in-game HUD pill (Wayland layer / Win32 topmost window).
pub const HUD_HTML: &str = r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CAPSLOCK HUD</title>
<link rel="stylesheet" href="/v1/theme.css" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --capslock-bg: #0b0d0f;
    --capslock-fg: #f2f5f7;
    --capslock-muted: #8b95a1;
    --capslock-accent: #22c55e;
    --capslock-warning: #f59e0b;
    --capslock-border: #262c34;
  }
  body {
    background: color-mix(in srgb, var(--capslock-bg) 86%, transparent);
    color: var(--capslock-fg);
    font: 12px/1.3 ui-monospace, "JetBrains Mono", Consolas, monospace;
    padding: 8px 12px;
    border: 1px solid var(--capslock-border);
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 12px;
    white-space: nowrap;
  }
  .dot { width: 8px; height: 8px; border-radius: 99px; background: var(--capslock-accent); }
  .warn { color: var(--capslock-warning); }
  .muted { color: var(--capslock-muted); }
</style>
</head>
<body>
  <span class="dot" id="dot"></span>
  <strong id="title">CAPSLOCK</strong>
  <span id="split" class="muted">idle</span>
  <span id="party" class="muted"></span>
  <span id="gate" class="warn"></span>
<script>
async function poll() {
  if (document.hidden) return;
  const s = await fetch('/v1/state').then(r => r.json());
  document.getElementById('title').textContent = s.telemetry?.gameId || s.frontmostApp || 'CAPSLOCK';
  document.getElementById('split').textContent = s.telemetry
    ? `Score ${s.telemetry.score} · ${s.telemetry.deltaMs != null ? (s.telemetry.deltaMs >= 0 ? '+' : '') + (s.telemetry.deltaMs / 1000).toFixed(2) + 's' : s.telemetry.elapsedMs + 'ms'}`
    : 'ready';
  document.getElementById('party').textContent = s.partySummary || '';
  document.getElementById('gate').textContent = s.pendingApprovals > 0 ? `⚠ ${s.pendingApprovals} agent approval` : '';
  document.getElementById('dot').style.background = s.pendingApprovals > 0 ? 'var(--capslock-warning)' : 'var(--capslock-accent)';
}
poll();
setInterval(poll, 750);
</script>
</body>
</html>
"#;
