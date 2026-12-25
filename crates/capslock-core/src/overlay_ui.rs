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
    <input id="q" autofocus placeholder="Search Steam, Proton, Epic, UE5, Swingverse, friends, or @agent..." />
    <span id="os-chip" class="pill">capslock/0.1</span>
  </header>
  <main>
    <section>
      <h2><span>Worlds &amp; Games</span><span id="world-count">0</span></h2>
      <div id="worlds"></div>
    </section>
    <section>
      <h2><span>Human Approval Gate &amp; Live HUD</span><span id="approval-count">0 pending</span></h2>
      <div id="approvals"></div>
      <div id="telemetry" class="item" style="cursor:default"></div>
    </section>
  </main>
  <footer>
    <span id="status-line">Connecting to 127.0.0.1:4820…</span>
    <span>Enter Launch · Esc Close · ⇪ Toggle</span>
  </footer>
<script>
let items = [];
let selected = 0;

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
  renderWorlds();
  renderApprovals(approvals.approvals || []);
  const t = state.telemetry;
  document.getElementById('telemetry').innerHTML = t
    ? `<div><strong>${esc(t.gameId)}</strong><div class="meta">Score ${esc(t.score)} · ${esc(t.elapsedMs)}ms${t.checkpoint ? ' · ' + esc(t.checkpoint) : ''}</div></div><span class="pill">${esc(t.state || 'live')}</span>`
    : `<div class="meta">No active live telemetry stream. Launch a world to connect :4820.</div>`;
}

let currentFiltered = [];

function renderWorlds() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  currentFiltered = items.filter(i => !q || (i.label + ' ' + i.detail + ' ' + i.kind).toLowerCase().includes(q));
  if (selected >= currentFiltered.length) selected = Math.max(0, currentFiltered.length - 1);
  document.getElementById('world-count').textContent = String(currentFiltered.length);
  const el = document.getElementById('worlds');
  el.innerHTML = currentFiltered.slice(0, 12).map((item, idx) => `
    <div class="item ${idx === selected ? 'sel' : ''}" data-idx="${idx}">
      <div>
        <div>${esc(item.label)}</div>
        <div class="meta">${esc(item.detail)}</div>
      </div>
      <span class="pill">${esc(item.kind)}</span>
    </div>`).join('');
  el.querySelectorAll('.item').forEach(node => {
    node.addEventListener('click', () => triggerItem(currentFiltered[Number(node.dataset.idx)]));
  });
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

document.getElementById('q').addEventListener('input', () => { selected = 0; renderWorlds(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') window.close();
  if (e.key === 'ArrowDown') { selected = Math.min(Math.max(0, Math.min(currentFiltered.length, 12) - 1), selected + 1); renderWorlds(); }
  if (e.key === 'ArrowUp') { selected = Math.max(0, selected - 1); renderWorlds(); }
  if (e.key === 'Enter' && currentFiltered[selected]) { triggerItem(currentFiltered[selected]); }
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
