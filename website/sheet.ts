/** Bottom sheet shared by the play page dialogs. Pair with createSheet() below. */
export const SHEET_CSS = `
    .sheet {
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
    .sheet::backdrop {
      background: rgba(6, 8, 10, 0.58);
      opacity: 0;
      transition: opacity 160ms var(--ease-out);
    }
    .sheet[data-open="1"] {
      opacity: 1;
      transform: translateY(0);
      transition-duration: 240ms;
    }
    .sheet[data-open="1"]::backdrop { opacity: 1; transition-duration: 240ms; }
    .sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .sheet-title {
      margin: 4px 0 0; font-size: 1.12rem; font-weight: 700; line-height: 1.25;
      letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: anywhere;
    }
    .sheet-title:focus { outline: none; }
    .sheet-close {
      position: relative; flex: 0 0 auto; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 999px;
      display: inline-flex; align-items: center; justify-content: center;
      background: rgba(255, 255, 255, 0.07); color: var(--ink-secondary); cursor: pointer;
      transition: background-color 130ms ease, color 130ms ease, transform 130ms var(--ease-out);
    }
    .sheet-close::after { content: ''; position: absolute; inset: -6px; }
    .sheet-close:active { transform: scale(0.94); }
    .sheet-lead { margin: 8px 0 16px; font-size: 0.88rem; line-height: 1.5; color: var(--ink-secondary); text-wrap: pretty; }
    .sheet-tabs {
      display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; padding: 4px;
      margin-bottom: 12px; border-radius: 12px; background: rgba(255, 255, 255, 0.05);
    }
    .sheet-tabs button {
      height: 34px; padding: 0 6px; border: 0; border-radius: 9px; background: transparent;
      color: var(--ink-secondary); font-family: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer;
      white-space: nowrap; transition: background-color 130ms ease, color 130ms ease;
    }
    .sheet-tabs button[aria-pressed="true"] { background: rgba(255, 255, 255, 0.12); color: var(--ink); }
    .sheet .btn-primary { width: 100%; height: 44px; border: 0; }
    @media (hover: hover) and (pointer: fine) {
      .sheet-close:hover { background: rgba(255, 255, 255, 0.13); color: var(--ink); }
      .sheet-tabs button:hover { color: var(--ink); }
    }
    @media (max-width: 560px) {
      .sheet {
        inset: auto 0 0 0; width: 100%; max-width: none; max-height: calc(100dvh - 32px);
        padding: 18px 18px calc(20px + env(safe-area-inset-bottom));
        border-radius: 20px 20px 0 0; border-width: 1px 0 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sheet { transform: none; }
    }
`;

export const SHEET_CLOSE_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

/** Animated open/close for a <dialog class="sheet">. Any [data-sheet-close] inside closes it. */
export const SHEET_JS = `
    function createSheet(dialog) {
      const EXIT_MS = 160;
      let closeTimer = 0;
      function open() {
        window.clearTimeout(closeTimer);
        if (!dialog.open) dialog.showModal();
        void dialog.offsetHeight;
        dialog.setAttribute('data-open', '1');
      }
      function close() {
        if (!dialog.open) return;
        dialog.setAttribute('data-open', '0');
        window.clearTimeout(closeTimer);
        closeTimer = window.setTimeout(() => dialog.close(), EXIT_MS);
      }
      // Escape must close only the sheet, not the game running behind it.
      dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
      dialog.addEventListener('cancel', (e) => {
        e.preventDefault();
        close();
      });
      dialog.addEventListener('close', () => dialog.setAttribute('data-open', '0'));
      dialog.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('[data-sheet-close]')) {
          close();
          return;
        }
        if (e.target !== dialog) return;
        // Padding clicks also target the dialog, so only close outside its box.
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      });
      return { open, close };
    }
`;
