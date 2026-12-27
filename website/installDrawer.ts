import { INSTALL_TARGETS } from './src/data/capslockData';
import type { FeedGameItem } from './registry';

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
    .install-drawer {
      position: fixed;
      inset: auto 0 24px 0;
      width: calc(100% - 32px);
      max-width: 440px;
      max-height: calc(100dvh - 48px);
      margin: 0 auto;
      padding: 18px;
      overflow-y: auto;
      overscroll-behavior: contain;
      border-radius: 20px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: #14171c;
      color: var(--ink);
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.6), 0 8px 24px rgba(0, 0, 0, 0.34);
      opacity: 0;
      transform: translateY(20px);
      transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
    }
    .install-drawer::backdrop {
      background: rgba(6, 8, 10, 0.58);
      opacity: 0;
      transition: opacity 160ms var(--ease-out);
    }
    .install-drawer[data-open="1"] {
      opacity: 1;
      transform: translateY(0);
      transition-duration: 240ms;
    }
    .install-drawer[data-open="1"]::backdrop { opacity: 1; transition-duration: 240ms; }
    .install-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .install-title {
      margin: 4px 0 0; font-size: 1.12rem; font-weight: 700; line-height: 1.25;
      letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: anywhere;
    }
    .install-title:focus { outline: none; }
    .install-close {
      flex: 0 0 auto; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 999px;
      display: inline-flex; align-items: center; justify-content: center;
      background: rgba(255, 255, 255, 0.07); color: var(--ink-secondary); cursor: pointer;
      transition: background-color 130ms ease, color 130ms ease, transform 130ms var(--ease-out);
    }
    .install-close:active { transform: scale(0.94); }
    .install-lead { margin: 8px 0 16px; font-size: 0.88rem; line-height: 1.5; color: var(--ink-secondary); text-wrap: pretty; }
    .install-os {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; padding: 4px;
      margin-bottom: 12px; border-radius: 12px; background: rgba(255, 255, 255, 0.05);
    }
    .install-os button {
      height: 34px; padding: 0 6px; border: 0; border-radius: 9px; background: transparent;
      color: var(--ink-secondary); font-family: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer;
      white-space: nowrap; transition: background-color 130ms ease, color 130ms ease;
    }
    .install-os button[aria-pressed="true"] { background: rgba(255, 255, 255, 0.12); color: var(--ink); }
    .install-panel[hidden], .install-desktop[hidden], .install-mobile[hidden] { display: none; }
    .install-drawer .btn-primary { width: 100%; height: 44px; border: 0; }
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
      .install-close:hover { background: rgba(255, 255, 255, 0.13); color: var(--ink); }
      .install-os button:hover { color: var(--ink); }
      .install-copy:hover { background: rgba(255, 255, 255, 0.14); }
    }
    @media (max-width: 560px) {
      .install-drawer {
        inset: auto 0 0 0; width: 100%; max-width: none; max-height: calc(100dvh - 32px);
        padding: 18px 18px calc(20px + env(safe-area-inset-bottom));
        border-radius: 20px 20px 0 0; border-width: 1px 0 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .install-drawer { transform: none; }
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

  return `<dialog class="install-drawer" id="install-drawer" data-open="0" aria-labelledby="install-title">
      <div class="install-head">
        <h2 class="install-title" id="install-title" tabindex="-1" autofocus>Install CAPSLOCK to play ${title}</h2>
        <button type="button" class="install-close" id="install-close" aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
      <div class="install-desktop" id="install-desktop">
        <p class="install-lead">Get the 65% Ghost HUD, encrypted squad voice, and instant Caps Lock launch.</p>
        <div class="install-os" role="group" aria-label="Choose your system">${tabs}</div>${panels}
        <p class="install-foot">Already installed? <a id="install-retry" href="${esc(game.portalUri)}">Try opening it again</a></p>
      </div>
      <div class="install-mobile" id="install-mobile" hidden>
        <p class="install-lead">CAPSLOCK runs on macOS, Windows, and Linux. Send this page to your computer to install it there.</p>
        <button type="button" class="btn btn-primary" id="install-share"><span aria-live="polite">Send link</span></button>
      </div>
    </dialog>`;
}

/**
 * Browsers never report whether a custom-protocol link was handled. When it is, focus
 * leaves the page (OS prompt or app window), so a page that saw no blur during the wait
 * means nothing opened. Relies on writeClipboardText() from the play page script.
 */
export const INSTALL_DRAWER_JS = `
    (function initInstallDrawer() {
      const drawer = document.getElementById('install-drawer');
      if (!drawer || typeof drawer.showModal !== 'function') return;
      const LAUNCH_WAIT_MS = 900;
      const LATE_LAUNCH_MS = 3000;
      const EXIT_MS = 160;
      const retry = document.getElementById('install-retry');
      const ua = navigator.userAgent || '';
      const isMobile = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      const detectedOs = /Windows/i.test(ua) ? 'windows' : /Linux|X11|CrOS/i.test(ua) ? 'linux' : 'macos';

      let launchTimer = 0;
      let closeTimer = 0;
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
        window.clearTimeout(closeTimer);
        touched = false;
        openedAt = Date.now();
        if (!drawer.open) drawer.showModal();
        void drawer.offsetHeight;
        drawer.setAttribute('data-open', '1');
      }

      function closeDrawer() {
        if (!drawer.open) return;
        drawer.setAttribute('data-open', '0');
        window.clearTimeout(closeTimer);
        closeTimer = window.setTimeout(() => drawer.close(), EXIT_MS);
      }

      function pageLeft() {
        window.clearTimeout(launchTimer);
        launchTimer = 0;
        // A cold app start can take longer than the wait: step aside if it arrives late.
        if (drawer.open && !touched && Date.now() - openedAt < LATE_LAUNCH_MS) closeDrawer();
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
        if (drawer.open) closeDrawer();
        window.clearTimeout(launchTimer);
        launchTimer = window.setTimeout(() => {
          launchTimer = 0;
          if (!document.hidden) openDrawer();
        }, LAUNCH_WAIT_MS);
      });

      drawer.addEventListener('pointerdown', () => { touched = true; });
      drawer.addEventListener('keydown', (e) => {
        touched = true;
        if (e.key === 'Escape') e.stopPropagation();
      });
      drawer.addEventListener('cancel', (e) => {
        e.preventDefault();
        closeDrawer();
      });
      drawer.addEventListener('close', () => drawer.setAttribute('data-open', '0'));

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
        if (el === drawer) {
          // Padding clicks also target the dialog, so only close outside its box.
          const r = drawer.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDrawer();
          return;
        }
        if (el.closest('#install-close')) { closeDrawer(); return; }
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

      selectOs(detectedOs);
      if (isMobile) {
        document.getElementById('install-desktop').hidden = true;
        document.getElementById('install-mobile').hidden = false;
        document.getElementById('install-title').textContent = 'Play ' + PLAY_GAME_META.title + ' in CAPSLOCK on desktop';
      }
    })();
`;
