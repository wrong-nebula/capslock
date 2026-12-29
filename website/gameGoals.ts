import type { D1DatabaseLike } from './registry';

const DAY_MS = 86_400_000;
export const GOALS_PER_GAME = 7;
/** Longer goals wrap to four lines on a phone. */
const MAX_GOAL_LENGTH = 100;

type Checked = { ok: true; value: string[] } | { ok: false; error: string };
const refuse = (error: string): Checked => ({ ok: false, error });

/** Seven goals, or none to take the goal off the page. */
export function checkGoals(raw: unknown): Checked {
  if (!Array.isArray(raw) || raw.some((goal) => typeof goal !== 'string')) return refuse('Send the goals as a list.');
  const goals = (raw as string[]).map((goal) => goal.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim()).filter(Boolean);
  if (goals.length !== 0 && goals.length !== GOALS_PER_GAME) {
    return refuse(`Write ${GOALS_PER_GAME} goals, one for each day. You sent ${goals.length}.`);
  }
  const long = goals.find((goal) => goal.length > MAX_GOAL_LENGTH);
  if (long) return refuse(`Keep each goal to ${MAX_GOAL_LENGTH} characters. Too long: “${long.slice(0, 40)}…”`);
  if (goals.some((goal) => /https?:|www\./i.test(goal))) return refuse('Goals cannot contain links.');
  if (new Set(goals.map((goal) => goal.toLowerCase())).size !== goals.length) return refuse('Two of the goals are the same.');
  return { ok: true, value: goals };
}

export async function loadGoals(db: D1DatabaseLike | undefined, slug: string): Promise<string[]> {
  if (!db) return [];
  const { results } = await db.prepare('SELECT goal FROM game_goals WHERE slug = ? ORDER BY position').bind(slug).all<{ goal: string }>();
  return results.map((row) => row.goal);
}

/** Replaces all of a game's goals in one step. */
export async function saveGoals(db: D1DatabaseLike, slug: string, goals: string[]): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM game_goals WHERE slug = ?').bind(slug),
    ...goals.map((goal, position) => db.prepare('INSERT INTO game_goals (slug, position, goal) VALUES (?, ?, ?)').bind(slug, position, goal)),
  ]);
}

/** `today` is a UTC date such as 2026-12-29. Everyone gets the same goal on the same day. */
export function goalOfTheDay(goals: string[], today: string): string | null {
  return goals.length > 0 ? goals[(Date.parse(today) / DAY_MS) % goals.length] : null;
}

export const GAME_GOAL_CSS = `
    .ghost-box.goal { display: grid; gap: 14px; padding: 18px; }
    .goal-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 16px; }
    .goal h2 { margin: 0; font-size: 1rem; line-height: 1.3; letter-spacing: -0.015em; }
    .goal p { margin: 0; font-size: 0.82rem; line-height: 1.45; color: var(--ink-secondary); }
    .goal .goal-text { font-size: 1.3rem; line-height: 1.32; font-weight: 600; letter-spacing: -0.02em; color: var(--ink); text-wrap: balance; overflow-wrap: anywhere; }
    .goal-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .goal-actions .btn { height: 44px; }
    .goal-done { background: var(--accent-fill); color: var(--accent); border: 1px solid var(--accent-border); }
    .goal-done svg { display: none; }
    .goal[data-done="1"] .goal-done { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
    .goal[data-done="1"] .goal-done svg { display: block; }
    .goal a { color: var(--accent); font-weight: 600; }
`;

const UNCHECKED = 'Nobody checks this one, so there is no ranking.';

export interface GoalView {
  slug: string;
  title: string;
  goal: string;
  /** Who wrote it, as shown on the page. */
  by: string;
  today: string;
  pageUrl: string;
}

export function renderGoal({ slug, title, goal, by, today, pageUrl }: GoalView, esc: (text: string) => string): string {
  const share = `Today’s goal in ${title}: ${goal} ${pageUrl}`;
  return `
        <section class="ghost-box goal" id="goal" aria-labelledby="goal-title" data-slug="${esc(slug)}" data-day="${esc(today)}">
          <div class="goal-head">
            <h2 id="goal-title">Today’s goal</h2>
            <p id="goal-next" class="tabular"></p>
          </div>
          <p class="goal-text">${esc(goal)}</p>
          <div class="goal-actions">
            <button type="button" class="btn goal-done" id="goal-done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>I did it</span></button>
            <button type="button" class="btn btn-secondary" id="goal-share" data-text="${esc(share)}" data-cl-track="copy_link" data-cl-target="${esc(slug)}" data-cl-meta="goal">Share goal</button>
          </div>
          <p id="goal-note" role="status">Set by ${esc(by)}. ${UNCHECKED}</p>
        </section>`;
}

/** Does nothing on pages without a goal. */
export const GAME_GOAL_JS = `
    (function () {
      const box = document.getElementById('goal');
      if (!box) return;
      const KEY = 'capslock.goals.v1';
      const { slug, day } = box.dataset;
      const button = document.getElementById('goal-done');
      const share = document.getElementById('goal-share');
      const note = document.getElementById('goal-note');
      const next = document.getElementById('goal-next');
      const firstNote = note.textContent;

      // Slug to the last day its goal was done. Older days no longer matter, so they are dropped.
      function read() {
        try {
          const saved = JSON.parse(localStorage.getItem(KEY)) || {};
          return Object.fromEntries(Object.entries(saved).filter((entry) => entry[1] === day));
        } catch { return {}; }
      }
      function show(done, message) {
        box.dataset.done = done ? '1' : '0';
        button.querySelector('span').textContent = done ? 'Done today' : 'I did it';
        if (note.textContent !== message) note.textContent = message;
      }
      const DONE_NOTE = 'Saved in this browser. Come back tomorrow for a new goal.';
      if (read()[slug]) show(true, DONE_NOTE);

      button.addEventListener('click', () => {
        const done = box.dataset.done !== '1';
        const saved = read();
        if (done) saved[slug] = day;
        else delete saved[slug];
        let kept = true;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { kept = false; }
        show(done, !done ? firstNote : kept ? DONE_NOTE : 'Nice. Your browser blocks saving, so this resets when you leave.');
        if (done && window.__capslockTrack) window.__capslockTrack('goal_done', slug);
      });

      let resetTimer = 0;
      share.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(share.dataset.text);
          share.textContent = 'Copied';
        } catch {
          share.textContent = 'Could not copy';
        }
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => { share.textContent = 'Share goal'; }, 1800);
      });

      function tick() {
        if (new Date().toISOString().slice(0, 10) !== day) {
          next.innerHTML = '<a href="">See the new goal</a>';
          return;
        }
        const minutes = Math.ceil((86400000 - (Date.now() % 86400000)) / 60000);
        next.textContent = 'New goal in ' + (minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + 'm');
      }
      tick();
      window.setInterval(tick, 30000);
    })();
`;
