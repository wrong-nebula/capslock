import { INSTALL_TARGETS } from './src/data/capslockData';
import { LAUNCH_LOCK, PASS_STORAGE_KEY, UNLOCK_PATH } from './src/data/launch';
import type { FeedGameItem } from './registry';
import { SHEET_CLOSE_ICON } from './sheet';

const DESKTOP_TARGETS = INSTALL_TARGETS.filter((t) => t.id === 'macos' || t.id === 'windows' || t.id === 'linux');

const PLATFORM_NOTES: Record<string, string> = {
  macos:
    'Requires macOS 15+ on Apple Silicon. Preview build: if macOS blocks the first launch, choose Open Anyway in System Settings, Privacy &amp; Security.',
  windows:
    'Requires 64-bit Windows. Preview build: if SmartScreen appears, choose More info, then Run anyway.',
  linux: 'Requires x86_64. The installer detects Omarchy and Hyprland for you.',
};

const COMMAND_LABELS: Record<string, string> = {
  macos: 'Or paste into Terminal',
  windows: 'Or paste into PowerShell',
  linux: 'Or paste into a terminal',
};

export const INSTALL_DRAWER_CSS = `
    .install-gate[hidden], .install-options[hidden], .install-panel[hidden], .install-desktop[hidden], .install-mobile[hidden] { display: none; }
    .install-cmd-label { margin: 14px 0 6px; font-size: 0.78rem; font-weight: 600; color: var(--ink-secondary); }
    .install-cmd {
      display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px; border-radius: 12px;
      background: #0b0d10; border: 1px solid rgba(255, 255, 255, 0.10);
    }
    .install-cmd code {
      flex: 1; min-width: 0; overflow-x: auto; white-space: nowrap; scrollbar-width: none;
      font-family: var(--font-mono); font-size: 0.76rem; color: var(--ink);
    }
    .install-cmd code::-webkit-scrollbar { display: none; }
    .install-copy {
      flex: 0 0 auto; min-width: 74px; height: 32px; padding: 0 12px; border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.08); color: var(--ink);
      font-family: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer;
      transition: background-color 130ms ease, color 130ms ease, transform 130ms var(--ease-out);
    }
    .install-copy:active { transform: scale(0.97); }
    .install-copy[data-copied="1"] { color: var(--accent); }
    .install-copy[data-copied="1"] span { display: inline-block; animation: labelBlurIn 180ms var(--ease-out) both; }
    .install-note { margin: 12px 0 0; font-size: 0.78rem; line-height: 1.5; color: var(--ink-secondary); }
    .install-foot {
      margin: 14px 0 0; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 0.8rem; color: var(--ink-secondary);
    }
    .install-foot a { color: var(--ink); font-weight: 600; text-underline-offset: 3px; }
    @media (hover: hover) and (pointer: fine) {
      .install-copy:hover { background: rgba(255, 255, 255, 0.14); }
    }
    @media (prefers-reduced-motion: reduce) {
      .install-copy[data-copied="1"] span { animation: none; }
    }
`;

/** `title` and URLs are escaped by the caller-supplied `esc`. */
export function renderInstallDrawer(game: FeedGameItem, esc: (input: string) => string): string {
  const title = esc(game.title);
  const tabs = DESKTOP_TARGETS.map(
    (t, i) =>
      `<button type="button" data-install-os="${t.id}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(t.id === 'linux' ? 'Linux' : t.label)}</button>`
  ).join('');
  const panels = DESKTOP_TARGETS.map(
    (t, i) => `
        <div class="install-panel" data-install-panel="${t.id}"${i === 0 ? '' : ' hidden'}>
          <a class="btn btn-primary" href="${esc(t.downloadUrl ?? '')}" download="${esc(t.downloadFilename ?? '')}">${esc(t.downloadLabel ?? '')}</a>
          <p class="install-cmd-label">${COMMAND_LABELS[t.id]}</p>
          <div class="install-cmd">
            <code tabindex="0" aria-label="Install command">${esc(t.command)}</code>
            <button type="button" class="install-copy" data-copy-command="${esc(t.command)}"><span aria-live="polite">Copy</span></button>
          </div>
          <p class="install-note">${PLATFORM_NOTES[t.id]}</p>
        </div>`
  ).join('');

  return `<dialog class="sheet" id="install-drawer" data-open="0" aria-labelledby="install-title">
      <div class="sheet-head">
        <h2 class="sheet-title" id="install-title" tabindex="-1" autofocus>Install CAPSLOCK to play ${title}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Close">${SHEET_CLOSE_ICON}</button>
      </div>
      <div class="install-desktop" id="install-desktop">
        <p class="sheet-lead">Get the 65% Ghost HUD, encrypted squad voice, and instant Caps Lock launch.</p>
${
          LAUNCH_LOCK
            ? `
        <div class="install-gate" id="install-gate">
          <p class="sheet-lead">CAPSLOCK is in early access. Post about it on X or use a friend's invite, and the free download appears here.</p>
          <a class="btn btn-primary" href="${UNLOCK_PATH}" target="_blank" rel="noopener">Unlock the free download</a>
        </div>`
            : ''
        }
        <div class="install-options" id="install-options"${LAUNCH_LOCK ? ' hidden' : ''}>
        <div class="sheet-tabs" role="group" aria-label="Choose your system">${tabs}</div>${panels}
        </div>
        <p class="install-foot">Already installed? <a id="install-retry" href="${esc(game.portalUri)}">Try opening it again</a></p>
      </div>
      <div class="install-mobile" id="install-mobile" hidden>
        <p class="sheet-lead">CAPSLOCK runs on macOS, Windows, and Linux. Send this page to your computer to install it there.</p>
        <button type="button" class="btn btn-primary" id="install-share"><span aria-live="polite">Send link</span></button>
      </div>
    </dialog>`;
}

/**
 * Browsers never report whether a custom-protocol link was handled. When it is, focus
 * leaves the page (OS prompt or app window), so a page that saw no blur during the wait
 * means nothing opened. Relies on createSheet() and the play page's writeClipboardText().
 */
export const INSTALL_DRAWER_JS = `
    (function initInstallDrawer() {
      const drawer = document.getElementById('install-drawer');
      if (!drawer || typeof drawer.showModal !== 'function') return;
      const LAUNCH_WAIT_MS = 900;
      const LATE_LAUNCH_MS = 3000;
      const sheet = createSheet(drawer);
      const retry = document.getElementById('install-retry');
      const ua = navigator.userAgent || '';
      const isMobile = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      const detectedOs = /Windows/i.test(ua) ? 'windows' : /Linux|X11|CrOS/i.test(ua) ? 'linux' : 'macos';

      let launchTimer = 0;
      let openedAt = 0;
      let touched = false;

      function selectOs(os) {
        drawer.querySelectorAll('[data-install-os]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.getAttribute('data-install-os') === os));
        });
        drawer.querySelectorAll('[data-install-panel]').forEach((p) => {
          p.hidden = p.getAttribute('data-install-panel') !== os;
        });
      }

      function openDrawer() {
        touched = false;
        openedAt = Date.now();
        sheet.open();
      }

      function pageLeft() {
        window.clearTimeout(launchTimer);
        launchTimer = 0;
        // A cold app start can take longer than the wait: step aside if it arrives late.
        if (drawer.open && !touched && Date.now() - openedAt < LATE_LAUNCH_MS) sheet.close();
      }

      window.addEventListener('blur', pageLeft);
      window.addEventListener('pagehide', pageLeft);
      document.addEventListener('visibilitychange', () => { if (document.hidden) pageLeft(); });

      document.addEventListener('click', (e) => {
        const link = e.target instanceof Element ? e.target.closest('a[href^="capslock://"]') : null;
        if (!link) return;
        if (retry && link !== retry) retry.href = link.href;
        if (isMobile) {
          e.preventDefault();
          openDrawer();
          return;
        }
        if (drawer.open) sheet.close();
        window.clearTimeout(launchTimer);
        launchTimer = window.setTimeout(() => {
          launchTimer = 0;
          if (!document.hidden) openDrawer();
        }, LAUNCH_WAIT_MS);
      });

      drawer.addEventListener('pointerdown', () => { touched = true; });
      drawer.addEventListener('keydown', () => { touched = true; });

      function flashLabel(btn, text) {
        const label = btn.querySelector('span');
        const original = btn.dataset.label || label.textContent;
        btn.dataset.label = original;
        label.textContent = text;
        btn.setAttribute('data-copied', '1');
        window.clearTimeout(Number(btn.dataset.timer || 0));
        btn.dataset.timer = String(window.setTimeout(() => {
          label.textContent = original;
          btn.setAttribute('data-copied', '0');
        }, 1800));
      }

      drawer.addEventListener('click', (e) => {
        const el = e.target;
        const osBtn = el.closest('[data-install-os]');
        if (osBtn) { selectOs(osBtn.getAttribute('data-install-os')); return; }
        const copy = el.closest('[data-copy-command]');
        if (copy) {
          writeClipboardText(copy.getAttribute('data-copy-command'));
          flashLabel(copy, 'Copied');
          return;
        }
        const share = el.closest('#install-share');
        if (share) {
          const url = window.location.origin + window.location.pathname;
          if (navigator.share) navigator.share({ title: document.title, url: url }).catch(() => {});
          else {
            writeClipboardText(url);
            flashLabel(share, 'Link copied');
          }
        }
      });

      // Unlocking happens on the homepage in another tab, so watch for the pass while this page stays open.
      const gate = document.getElementById('install-gate');
      function showDownloadsIfUnlocked() {
        let pass = null;
        try { pass = JSON.parse(localStorage.getItem('${PASS_STORAGE_KEY}') || 'null'); } catch { /* storage optional */ }
        if (!pass || typeof pass.passNumber !== 'string') return;
        gate.hidden = true;
        document.getElementById('install-options').hidden = false;
      }
      if (gate) {
        showDownloadsIfUnlocked();
        window.addEventListener('storage', showDownloadsIfUnlocked);
      }

      selectOs(detectedOs);
      if (isMobile) {
        document.getElementById('install-desktop').hidden = true;
        document.getElementById('install-mobile').hidden = false;
        document.getElementById('install-title').textContent = 'Play ' + PLAY_GAME_META.title + ' in CAPSLOCK on desktop';
      }
    })();
`;
