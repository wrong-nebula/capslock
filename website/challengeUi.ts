import type { FeedGameItem } from './registry';
import { challengeHeadline, describeResult, formatAmount, type Challenge } from './challenges';
import { BOARD_SIZE, type BoardRow } from './dailyBoard';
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
    .theater-target { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; }
    .runs-link {
      position: relative; flex: 0 0 auto; padding: 8px 0; border: 0; background: none; cursor: pointer; font-family: var(--font-sans);
      font-size: 0.8rem; font-weight: 600; color: var(--accent); transition: opacity 140ms ease;
    }
    .board-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 10px; }
    .board-head h2 { margin: 0; font-size: 1rem; line-height: 1.3; letter-spacing: -0.015em; }
    .board-head p { margin: 2px 0 0; white-space: nowrap; font-size: 0.8rem; color: var(--ink-secondary); }
    .board-head .runs-link { padding: 2px 0; }
    .board-rows { list-style: none; margin: 0; padding: 0; }
    .board-empty { margin: 0; padding: 12px 0 4px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 0.88rem; color: var(--ink-secondary); }
    .runs-row {
      display: grid; grid-template-columns: 22px minmax(0, 1fr) auto 48px; align-items: center; gap: 12px; padding: 8px 0;
      border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 0.84rem;
    }
    .runs-row > a { justify-self: end; }
    .runs-row .place { color: var(--ink-secondary); font-variant-numeric: tabular-nums; }
    .runs-row.is-you .player, .runs-row[value="1"] .player { color: var(--ink); font-weight: 600; }
    .runs-row.is-you { margin: 0 -10px; padding-inline: 10px; border-radius: 8px; border-top-color: transparent; background: rgba(74, 222, 128, 0.10); }
    .runs-row.is-you + .runs-row { border-top-color: transparent; }
    .runs-row.is-below { margin-top: 8px; }
    .you { margin-left: 8px; font-size: 0.74rem; font-weight: 600; color: var(--accent); }
    .runs-row .player { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-secondary); }
    .runs-row .amount { font-weight: 700; font-variant-numeric: tabular-nums; }
    .runs-link[hidden] { display: none; }
    /* Larger touch areas without moving anything. */
    .runs-link::after, .runs-row a::after { content: ''; position: absolute; inset: -6px -8px; }
    .runs-row a::after { inset: -9px -8px; }
    .runs-row a { position: relative; color: var(--accent); font-weight: 600; text-decoration: none; transition: opacity 140ms ease; }
    .challenge-field { display: block; margin-bottom: 14px; }
    .challenge-field > span { display: block; margin-bottom: 6px; font-size: 0.8rem; font-weight: 600; color: var(--ink-secondary); }
    .challenge-field input {
      width: 100%; height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.16);
      background: #0b0d10; color: var(--ink); font-family: inherit; font-size: 1rem; font-weight: 600;
      transition: border-color 130ms ease;
    }
    .challenge-field input::placeholder { color: var(--ink-muted); font-weight: 500; }
    .challenge-field input[aria-invalid="true"] { border-color: #f87171; }
    .challenge-result { margin: 0 0 16px; font-size: 1.9rem; font-weight: 700; line-height: 1.15; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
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
    @media (max-width: 360px) {
      .theater-title { display: none; }
      .theater-bar:has(.theater-target) a.theater-pill { display: none; }
    }
    @media (max-width: 480px) {
      .board-head { gap: 8px; }
      .runs-row .unit { display: none; }
    }
    @media (max-width: 560px) {
      .theater-title:has(+ .theater-target) { display: none; }
      .challenge-banner { flex-direction: column; align-items: flex-start; gap: 4px; }
    }
    @media (hover: hover) and (pointer: fine) {
      .runs-link:hover, .runs-row a:hover { opacity: 0.8; }
      .challenge-field input:hover { border-color: rgba(255, 255, 255, 0.28); }
    }
`;

export function renderChallengeBanner(challenge: Challenge, canPost: boolean, esc: Escape): string {
  return `<div class="challenge-banner">
          <div>
            <strong>${esc(challengeHeadline(challenge))}</strong>
            <span>Beat it, then send yours back.</span>
          </div>
          ${canPost ? `<button type="button" class="runs-link" data-post-score hidden>Post your run</button>` : ''}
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

/** Also served on its own by /api/v1/boards/<slug>, so an open page can refresh the list. */
export function renderBoardRows(rows: BoardRow[], player: string, esc: Escape): string {
  if (rows.length === 0) return '<p class="board-empty">No one has posted today. The top spot is open.</p>';
  return `<ol class="board-rows">${rows
    .map((row) => {
      const isYou = row.handle.toLowerCase() === player;
      const result = describeResult(row.kind, row.value);
      return `
            <li class="runs-row${isYou ? ' is-you' : ''}${row.place > BOARD_SIZE ? ' is-below' : ''}" value="${row.place}">
              <span class="place">${row.place}</span>
              <span class="player">@${esc(row.handle)}${isYou ? '<span class="you">You</span>' : ''}</span>
              <span class="amount">${esc(formatAmount(row.kind, row.value))}${row.kind === 'score' ? `<span class="unit"> ${row.value === 1 ? 'point' : 'points'}</span>` : ''}</span>
              ${isYou ? `<a href="/r/${row.id}" rel="nofollow" aria-label="Open your score page">View</a>` : `<a href="/r/${row.id}" rel="nofollow" aria-label="${esc(`Beat @${row.handle}, ${result}`)}">Beat it</a>`}
            </li>`;
    })
    .join('')}
          </ol>`;
}

/** Mirrors timeLeft() in CHALLENGE_JS, which keeps it up to date. */
function timeUntilNextCourse(now: number): string {
  const minutes = Math.ceil((86_400_000 - (now % 86_400_000)) / 60_000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

export function renderDailyBoard(slug: string, rows: BoardRow[], canPostHere: boolean, esc: Escape): string {
  return `
        <section class="ghost-box board" aria-labelledby="board-title">
          <div class="board-head">
            <div>
              <h2 id="board-title">Today’s top ${BOARD_SIZE}</h2>
              <p>New course in <span class="tabular" id="board-left">${timeUntilNextCourse(Date.now())}</span></p>
            </div>
            ${canPostHere ? '<button type="button" class="runs-link" data-post-score>Post score</button>' : ''}
          </div>
          <div id="board-rows" data-slug="${esc(slug)}">${renderBoardRows(rows, '', esc)}</div>
        </section>`;
}

export function renderChallengeDialog(
  game: FeedGameItem,
  challenge: Challenge | null,
  esc: Escape
): string {
  const heading = challenge ? `Did you beat @${challenge.handle}?` : 'Post your score';
  const lead = challenge
    ? `They got ${describeResult(challenge.kind, challenge.value)} in ${game.title}. Post yours and send it back.`
    : 'Get on today’s board, with a link to challenge friends.';

  return `<dialog class="sheet" id="challenge-dialog" data-open="0" data-parent="${challenge?.id ?? ''}" data-seed="${esc(challenge?.seed ?? '')}" aria-labelledby="challenge-title">
      <div class="sheet-head">
        <h2 class="sheet-title" id="challenge-title" tabindex="-1">${esc(heading)}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Close">${SHEET_CLOSE_ICON}</button>
      </div>
      <div class="challenge-view" id="challenge-empty" hidden>
        <p class="sheet-lead">${esc(`Finish a run of ${game.title} first. CAPSLOCK checks it and fills in your result.`)}</p>
        <button type="button" class="btn btn-primary" id="challenge-play">Play now</button>
      </div>
      <form class="challenge-view" id="challenge-form" novalidate>
        <p class="sheet-lead" id="challenge-lead">${esc(lead)}</p>
        <p class="challenge-result" id="challenge-result"></p>
        <label class="challenge-field">
          <span>Your name</span>
          <input id="challenge-name" type="text" autocomplete="nickname" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="maya" aria-describedby="challenge-error" />
        </label>
        <p class="challenge-error" id="challenge-error" role="alert"></p>
        <button type="submit" class="btn btn-primary" id="challenge-submit">Post score</button>
        <p class="challenge-note">Your name and result will be public.</p>
      </form>
      <div class="challenge-view" id="challenge-done" hidden>
        <p class="sheet-lead" id="challenge-place"></p>
        <img class="challenge-card" id="challenge-card" alt="" width="1200" height="630" />
        <div class="challenge-share">
          <button type="button" class="btn btn-primary" id="challenge-copy" data-cl-track="copy_link" data-cl-target="${esc(game.slug)}" data-cl-meta="challenge"><span aria-live="polite">Copy challenge</span></button>
          <a class="btn btn-secondary" id="challenge-x" data-cl-track="x_share" data-cl-target="challenge" target="_blank" rel="noopener">Post on X</a>
        </div>
      </div>
    </dialog>`;
}

/**
 * Relies on createSheet() and the play page's writeClipboardText(), startInlinePlay() and
 * PLAY_GAME_META. The game leaves its last checked run in localStorage. That copy is only shown
 * here: the server posts the value it worked out itself.
 */
export const CHALLENGE_JS = `
    (function initChallenges() {
      const dialog = document.getElementById('challenge-dialog');
      if (!dialog || typeof dialog.showModal !== 'function') return;
      const NAME_KEY = 'capslock.playerName.v1';
      const RUN_KEY = 'capslock.checkedRun.v1:' + PLAY_GAME_META.slug;
      const sheet = createSheet(dialog);
      const form = document.getElementById('challenge-form');
      const done = document.getElementById('challenge-done');
      const title = document.getElementById('challenge-title');
      const empty = document.getElementById('challenge-empty');
      const playBtn = document.getElementById('challenge-play');
      const resultLine = document.getElementById('challenge-result');
      const nameInput = document.getElementById('challenge-name');
      const errorLine = document.getElementById('challenge-error');
      const submit = document.getElementById('challenge-submit');
      const card = document.getElementById('challenge-card');
      const copyBtn = document.getElementById('challenge-copy');
      const xLink = document.getElementById('challenge-x');
      const formTitle = title.textContent;
      const leadLine = document.getElementById('challenge-lead');
      const placeLine = document.getElementById('challenge-place');
      const formLead = leadLine.textContent;
      const boardRows = document.getElementById('board-rows');
      const boardLeft = document.getElementById('board-left');
      const parentId = dialog.dataset.parent || '';
      const canShare = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const copyText = canShare ? 'Share challenge' : 'Copy challenge';
      let run = null;
      let posted = null;
      let copyTimer = 0;

      function readRun() {
        try {
          const saved = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
          if (!saved || typeof saved.id !== 'string' || !Number.isSafeInteger(saved.value)) return null;
          if (Date.now() - saved.at > 86400000) return null;
          // Answering a challenge takes a run on the same course.
          return !dialog.dataset.seed || saved.seed === dialog.dataset.seed ? saved : null;
        } catch {
          return null;
        }
      }
      function forgetRun() {
        try { localStorage.removeItem(RUN_KEY); } catch {}
        syncPostButtons();
      }

      function savedName() {
        try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
      }
      const today = () => new Date().toISOString().slice(0, 10);
      const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th');

      // The page can be cached, and other people post while it is open.
      async function refreshBoard() {
        try {
          const res = await fetch('/api/v1/boards/' + boardRows.dataset.slug + '?player=' + encodeURIComponent(savedName()));
          const rows = res.ok && await res.text();
          // Leaves the list alone while someone is using it with the keyboard.
          if (rows && !boardRows.contains(document.activeElement)) boardRows.innerHTML = rows;
        } catch {}
      }
      function timeLeft() {
        const minutes = Math.ceil((86400000 - (Date.now() % 86400000)) / 60000);
        return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
      }
      window.setInterval(() => {
        boardLeft.textContent = timeLeft();
        if (!document.hidden) refreshBoard();
      }, 60000);
      boardLeft.textContent = timeLeft();
      refreshBoard();

      function describeRun(r) {
        if (r.kind === 'score') return r.value.toLocaleString('en-US') + (r.value === 1 ? ' point' : ' points');
        const minutes = Math.floor(r.value / 60000);
        const seconds = (r.value % 60000) / 1000;
        return minutes ? minutes + ':' + seconds.toFixed(3).padStart(6, '0') : seconds.toFixed(3) + 's';
      }

      function showError(message, input) {
        errorLine.textContent = message;
        nameInput.setAttribute('aria-invalid', String(input === nameInput));
        if (input) input.focus();
      }

      function openForm() {
        posted = null;
        run = readRun();
        title.textContent = run ? formTitle : 'Play a run first';
        empty.hidden = Boolean(run);
        form.hidden = !run;
        done.hidden = true;
        resultLine.textContent = run ? describeRun(run) : '';
        leadLine.textContent = run && !parentId && run.seed !== today()
          ? 'This run was on an earlier course, so it is not on today’s board. You still get a link to challenge friends.'
          : formLead;
        showError('', null);
        nameInput.value = nameInput.value || savedName();
        sheet.open();
        (run ? nameInput : playBtn).focus();
      }

      function showPosted(data) {
        posted = data;
        const versus = data.versus;
        const place = data.place && ordinal(data.place) + ' today';
        title.textContent = !versus
          ? place ? 'You’re ' + place : 'Your challenge is ready'
          : versus.outcome === 'beat'
            ? 'You beat @' + versus.handle + ' by ' + versus.margin
            : versus.outcome === 'tied'
              ? 'You tied with @' + versus.handle
              : versus.margin + (run.kind === 'time' ? ' behind @' : ' short of @') + versus.handle;
        placeLine.textContent = versus && place ? 'That puts you ' + place + '.' : 'Send your score to a friend and see if they can beat it.';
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
        if (submit.disabled || !run) return;
        const handle = nameInput.value.trim().replace(/^@/, '');
        if (!handle) {
          showError('Add a name so others know who to beat.', nameInput);
          return;
        }
        showError('', null);
        submit.disabled = true;
        submit.textContent = 'Posting…';
        try {
          const res = await fetch('/api/v1/challenges', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ runId: run.id, handle: handle, parentId: parentId }),
          });
          const data = await res.json();
          if (!data.ok) {
            if (data.field === 'run') forgetRun();
            showError(data.error, data.field === 'name' ? nameInput : null);
            return;
          }
          forgetRun();
          try { localStorage.setItem(NAME_KEY, handle); } catch {}
          if (window.__capslockTrack) window.__capslockTrack('challenge_post', PLAY_GAME_META.slug, data.versus ? data.versus.outcome : 'new');
          showPosted(data);
          refreshBoard();
        } catch {
          showError('Could not reach CAPSLOCK. Check your connection and try again.', null);
        } finally {
          submit.disabled = false;
          submit.textContent = 'Post score';
        }
      });

      playBtn.addEventListener('click', () => {
        sheet.close();
        startInlinePlay();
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
      // Shows the checked result on the buttons as soon as the game saves it.
      const postButtons = [...document.querySelectorAll('[data-post-score]')].map((el) => ({ el, label: el.textContent, wasHidden: el.hidden }));
      function syncPostButtons() {
        const ready = readRun();
        for (const { el, label, wasHidden } of postButtons) {
          el.textContent = ready ? 'Post ' + describeRun(ready) : label;
          el.hidden = wasHidden && !ready;
        }
      }
      window.addEventListener('storage', (e) => { if (e.key === RUN_KEY) syncPostButtons(); });
      syncPostButtons();
      // Give the keyboard back to a game that is still open.
      dialog.addEventListener('close', () => { if (activeFrame) activeFrame.focus(); });
      if (parentId) {
        window.addEventListener('load', () => {
          if (window.__capslockTrack) window.__capslockTrack('challenge_open', PLAY_GAME_META.slug);
        });
      }
    })();
`;
