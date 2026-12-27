import type { FeedGameItem } from './registry';
import { challengeHeadline, describeResult, type Challenge, type ChallengeKind } from './challenges';
import { SHEET_CLOSE_ICON } from './sheet';

type Escape = (input: string) => string;

export const CHALLENGE_CSS = `
    .challenge-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      margin-bottom: 16px; padding: 14px 16px; border-radius: 14px;
      background: rgba(74, 222, 128, 0.08); border: 1px solid rgba(74, 222, 128, 0.28);
    }
    .challenge-banner strong { display: block; font-size: 1.08rem; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; }
    .challenge-banner span { display: block; margin-top: 3px; font-size: 0.84rem; color: var(--ink-secondary); }
    .theater-target { color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; }
    .runs-link {
      flex: 0 0 auto; padding: 8px 0; border: 0; background: none; cursor: pointer; font-family: var(--font-sans);
      font-size: 0.8rem; font-weight: 600; color: var(--accent); transition: opacity 140ms ease;
    }
    .runs-row {
      display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 14px; padding: 8px 0;
      border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 0.84rem;
    }
    .runs-row .player { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-secondary); }
    .runs-row .amount { font-weight: 700; font-variant-numeric: tabular-nums; }
    .runs-row a { color: var(--accent); font-weight: 600; text-decoration: none; transition: opacity 140ms ease; }
    .challenge-field { display: block; margin-bottom: 14px; }
    .challenge-field > span { display: block; margin-bottom: 6px; font-size: 0.8rem; font-weight: 600; color: var(--ink-secondary); }
    .challenge-field input {
      width: 100%; height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.16);
      background: #0b0d10; color: var(--ink); font-family: inherit; font-size: 1rem; font-weight: 600;
      transition: border-color 130ms ease;
    }
    .challenge-field input::placeholder { color: var(--ink-muted); font-weight: 500; }
    .challenge-field input[aria-invalid="true"] { border-color: #f87171; }
    #challenge-value { height: 60px; font-size: 1.7rem; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .challenge-error { margin: 0 0 12px; font-size: 0.84rem; line-height: 1.45; color: #fca5a5; }
    .challenge-error:empty { display: none; }
    .challenge-note { margin: 10px 0 0; text-align: center; font-size: 0.78rem; color: var(--ink-secondary); }
    .challenge-view[hidden] { display: none; }
    .challenge-card {
      display: block; width: 100%; height: auto; aspect-ratio: 1200 / 630; margin: 12px 0 14px; border-radius: 12px;
      background: #0b0d10; border: 1px solid rgba(255, 255, 255, 0.10);
    }
    .challenge-share { display: flex; gap: 8px; }
    .challenge-share .btn-primary { flex: 1; width: auto; }
    .challenge-share .btn-secondary { height: 44px; }
    @media (max-width: 560px) {
      .challenge-banner { flex-direction: column; align-items: flex-start; gap: 4px; }
    }
    @media (hover: hover) and (pointer: fine) {
      .runs-link:hover, .runs-row a:hover { opacity: 0.8; }
      .challenge-field input:hover { border-color: rgba(255, 255, 255, 0.28); }
    }
`;

export function renderChallengeBanner(challenge: Challenge, esc: Escape): string {
  return `<div class="challenge-banner">
          <div>
            <strong>${esc(challengeHeadline(challenge))}</strong>
            <span>Beat it, then send yours back.</span>
          </div>
          <button type="button" class="runs-link" data-post-score>${challenge.kind === 'time' ? 'Post your time' : 'Post your score'}</button>
        </div>`;
}

export function challengePlayLabel(challenge: Challenge | null): string {
  if (!challenge) return 'Play now';
  return challenge.kind === 'time' ? 'Beat this time' : 'Beat this score';
}

export function renderTheaterTarget(challenge: Challenge | null, esc: Escape): string {
  if (!challenge) return '';
  return `<span class="theater-target">Beat ${esc(describeResult(challenge.kind, challenge.value))}</span>`;
}

export function renderRecentRuns(runs: Challenge[], esc: Escape): string {
  const post = '<button type="button" class="runs-link" data-post-score>Post your score</button>';
  if (runs.length === 0) {
    return `
        <div class="ghost-line">
          <span>No runs posted yet</span>
          ${post}
        </div>`;
  }
  return `
        <section class="ghost-box" aria-label="Recent runs">
          <div class="ghost-head"><span>Recent runs</span>${post}</div>
          ${runs
            .map(
              (c) => `<div class="runs-row">
            <span class="player">@${esc(c.handle)}</span>
            <span class="amount">${esc(describeResult(c.kind, c.value))}</span>
            <a href="/r/${c.id}" rel="nofollow" aria-label="${esc(`Beat @${c.handle}, ${describeResult(c.kind, c.value)}`)}">Beat it</a>
          </div>`
            )
            .join('')}
        </section>`;
}

export function renderChallengeDialog(
  game: FeedGameItem,
  challenge: Challenge | null,
  defaultKind: ChallengeKind,
  esc: Escape
): string {
  const kind = challenge?.kind ?? defaultKind;
  const heading = challenge ? `Did you beat @${challenge.handle}?` : 'Post your score';
  const lead = challenge
    ? `They got ${describeResult(challenge.kind, challenge.value)} in ${game.title}. Post yours and send it back.`
    : `Get a link that challenges friends to beat you in ${game.title}.`;
  const tabs = challenge
    ? ''
    : `<div class="sheet-tabs" role="group" aria-label="What are you posting?">
          <button type="button" data-challenge-kind="score" aria-pressed="${kind === 'score'}">Score</button>
          <button type="button" data-challenge-kind="time" aria-pressed="${kind === 'time'}">Time</button>
        </div>`;

  return `<dialog class="sheet" id="challenge-dialog" data-open="0" data-kind="${kind}" data-parent="${challenge?.id ?? ''}" aria-labelledby="challenge-title">
      <div class="sheet-head">
        <h2 class="sheet-title" id="challenge-title" tabindex="-1">${esc(heading)}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Close">${SHEET_CLOSE_ICON}</button>
      </div>
      <form class="challenge-view" id="challenge-form" novalidate>
        <p class="sheet-lead">${esc(lead)}</p>
        ${tabs}
        <label class="challenge-field">
          <span id="challenge-value-label"></span>
          <input id="challenge-value" type="text" autocomplete="off" maxlength="20" aria-describedby="challenge-error" />
        </label>
        <label class="challenge-field">
          <span>Your name</span>
          <input id="challenge-name" type="text" autocomplete="nickname" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="maya" aria-describedby="challenge-error" />
        </label>
        <p class="challenge-error" id="challenge-error" role="alert"></p>
        <button type="submit" class="btn btn-primary" id="challenge-submit">Create challenge link</button>
        <p class="challenge-note">Your name and score will be public.</p>
      </form>
      <div class="challenge-view" id="challenge-done" hidden>
        <img class="challenge-card" id="challenge-card" alt="" width="1200" height="630" />
        <div class="challenge-share">
          <button type="button" class="btn btn-primary" id="challenge-copy" data-cl-track="copy_link" data-cl-target="${esc(game.slug)}" data-cl-meta="challenge"><span aria-live="polite">Copy challenge</span></button>
          <a class="btn btn-secondary" id="challenge-x" target="_blank" rel="noopener">Post on X</a>
        </div>
      </div>
    </dialog>`;
}

/** Relies on createSheet() and the play page's writeClipboardText() and PLAY_GAME_META. */
export const CHALLENGE_JS = `
    (function initChallenges() {
      const dialog = document.getElementById('challenge-dialog');
      if (!dialog || typeof dialog.showModal !== 'function') return;
      const NAME_KEY = 'capslock.playerName.v1';
      const sheet = createSheet(dialog);
      const form = document.getElementById('challenge-form');
      const done = document.getElementById('challenge-done');
      const title = document.getElementById('challenge-title');
      const valueInput = document.getElementById('challenge-value');
      const valueLabel = document.getElementById('challenge-value-label');
      const nameInput = document.getElementById('challenge-name');
      const errorLine = document.getElementById('challenge-error');
      const submit = document.getElementById('challenge-submit');
      const card = document.getElementById('challenge-card');
      const copyBtn = document.getElementById('challenge-copy');
      const xLink = document.getElementById('challenge-x');
      const formTitle = title.textContent;
      const parentId = dialog.dataset.parent || '';
      const canShare = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const copyText = canShare ? 'Share challenge' : 'Copy challenge';
      let kind = dialog.dataset.kind;
      let posted = null;
      let copyTimer = 0;

      function setKind(next) {
        kind = next;
        dialog.querySelectorAll('[data-challenge-kind]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.challengeKind === next));
        });
        valueLabel.textContent = next === 'time' ? 'Your time' : 'Your score';
        valueInput.placeholder = next === 'time' ? '1:23.45' : '12,400';
        valueInput.inputMode = next === 'time' ? 'text' : 'numeric';
      }

      function showError(message, input) {
        errorLine.textContent = message;
        valueInput.setAttribute('aria-invalid', String(input === valueInput));
        nameInput.setAttribute('aria-invalid', String(input === nameInput));
        if (input) input.focus();
      }

      // Returns a whole number of points or milliseconds, or null when unreadable.
      function readValue() {
        const raw = valueInput.value.trim();
        if (kind === 'score') {
          const digits = raw.replace(/[,\\s]/g, '');
          return /^\\d{1,12}$/.test(digits) ? Number(digits) : null;
        }
        const parts = raw.replace(',', '.').replace(/s$/i, '').trim().split(':');
        const last = parts.pop();
        if (parts.length > 2 || !/^\\d{1,5}(\\.\\d{1,3})?$/.test(last) || !parts.every((p) => /^\\d{1,3}$/.test(p))) return null;
        if (parts.length > 0 && Number(last) >= 60) return null;
        if (parts.length > 1 && Number(parts[1]) >= 60) return null;
        const minutes = parts.reduce((total, p) => total * 60 + Number(p), 0);
        return Math.round((minutes * 60 + Number(last)) * 1000);
      }

      function openForm() {
        posted = null;
        title.textContent = formTitle;
        form.hidden = false;
        done.hidden = true;
        valueInput.value = '';
        showError('', null);
        try { nameInput.value = nameInput.value || localStorage.getItem(NAME_KEY) || ''; } catch {}
        sheet.open();
        valueInput.focus();
      }

      function showPosted(data) {
        posted = data;
        const versus = data.versus;
        title.textContent = !versus
          ? 'Your challenge is ready'
          : versus.outcome === 'beat'
            ? 'You beat @' + versus.handle + ' by ' + versus.margin
            : versus.outcome === 'tied'
              ? 'You tied with @' + versus.handle
              : versus.margin + (kind === 'time' ? ' behind @' : ' short of @') + versus.handle;
        card.src = '/r/' + data.id + '/card.png';
        card.alt = 'Preview of your challenge card';
        xLink.href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(data.postText) + '&url=' + encodeURIComponent(data.url);
        copyBtn.querySelector('span').textContent = copyText;
        form.hidden = true;
        done.hidden = false;
        title.focus();
      }

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (submit.disabled) return;
        const value = readValue();
        if (!value) {
          showError(kind === 'time' ? 'Enter a time like 1:23.45 or 48.2.' : 'Enter your score as a whole number.', valueInput);
          return;
        }
        const handle = nameInput.value.trim().replace(/^@/, '');
        if (!handle) {
          showError('Add a name so friends know who to beat.', nameInput);
          return;
        }
        showError('', null);
        submit.disabled = true;
        submit.textContent = 'Creating link...';
        try {
          const res = await fetch('/api/v1/challenges', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ slug: PLAY_GAME_META.slug, handle: handle, kind: kind, value: value, parentId: parentId }),
          });
          const data = await res.json();
          if (!data.ok) {
            showError(data.error, data.field === 'name' ? nameInput : data.field === 'value' ? valueInput : null);
            return;
          }
          try { localStorage.setItem(NAME_KEY, handle); } catch {}
          if (window.__capslockTrack) window.__capslockTrack('challenge_post', PLAY_GAME_META.slug, data.versus ? data.versus.outcome : 'new');
          showPosted(data);
        } catch {
          showError('Could not reach CAPSLOCK. Check your connection and try again.', null);
        } finally {
          submit.disabled = false;
          submit.textContent = 'Create challenge link';
        }
      });

      dialog.addEventListener('click', (e) => {
        const tab = e.target instanceof Element ? e.target.closest('[data-challenge-kind]') : null;
        if (!tab) return;
        setKind(tab.dataset.challengeKind);
        showError('', null);
        valueInput.value = '';
        valueInput.focus();
      });

      copyBtn.addEventListener('click', () => {
        if (!posted) return;
        if (canShare) {
          navigator.share({ text: posted.shareText.replace(' ' + posted.url, ''), url: posted.url }).catch(() => {});
          return;
        }
        writeClipboardText(posted.shareText);
        const label = copyBtn.querySelector('span');
        label.textContent = 'Copied';
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => { label.textContent = copyText; }, 1800);
      });

      document.querySelectorAll('[data-post-score]').forEach((b) => b.addEventListener('click', openForm));
      setKind(kind);
      if (parentId) {
        window.addEventListener('load', () => {
          if (window.__capslockTrack) window.__capslockTrack('challenge_open', PLAY_GAME_META.slug);
        });
      }
    })();
`;
