import { AI_MADE_CHECKED, aiMadeLabel, aiUsed } from './aiMade';
import { findProfile, profilePath } from './creatorProfiles';
import type { FeedGameItem } from './registry';

export const AI_MADE_HUB_SLUG = 'ai-made';

/** How long these games took, shortest first. The sources are listed on each maker's page. */
const MAKING_TIMES: Array<{ slug: string; x: string; time: string; note: string }> = [
  { slug: 'ants-of-empire', x: 'marclou', time: '31 minutes', note: 'With GPT-6.3 Astra, by Lou’s count.' },
  { slug: 'low-sun', x: 'brandongalang', time: 'About 15 hours', note: 'With Claude Opus 5.6, as BrowserGaming reports.' },
  {
    slug: 'swingverse',
    x: 'earthtojake',
    time: '23 hours',
    note: 'With GPT-6.3 Astra and about 68 prompts, by Fitzgerald’s count. That includes starting again from scratch twice.',
  },
  {
    slug: 'small-magic',
    x: 'BlendiByl',
    time: '1 day',
    note: 'For the first version, with Claude Fable 5.2, by Blendi’s count. The game has grown since.',
  },
  {
    slug: 'mote',
    x: 'ediz_mercan',
    time: '3 days',
    note: 'Mercan directed and Claude Opus 5.6 wrote the code, over many rounds of playing and correcting.',
  },
  { slug: 'nocturne', x: 'BlendiByl', time: '5 days', note: 'With GPT-6.3 Astra, by Blendi’s count.' },
  {
    slug: 'coo',
    x: 'yegor',
    time: 'About a month',
    note: 'AI wrote nearly all of it, Sak told NOW Toronto, with around 50 hours of Sak’s own time and more than 2,300 corrections.',
  },
];

const TIME_QUESTION = 'How long does it take to make a game with AI?';
const TIME_ANSWER =
  'Among the games here whose making time is known, it ranges from 31 minutes to about a month. Most of these times are the makers’ own counts, and many of the games kept changing after they came out.';
const LABEL_QUESTION = 'How do you know a game was made with AI?';
const LABEL_ANSWER =
  'We list a game only when its maker, press coverage or its page on GameHunt says AI built it. We do not guess from how a game looks, so there are AI-made games on CAPSLOCK that are not on this page.';

const AI_QUESTION = 'Which AI were these games made with?';

/** Counts the two AIs named most often. A game made with both counts for both. */
function aiAnswer(games: FeedGameItem[]): string {
  const counts = new Map<string, number>();
  for (const game of games) for (const ai of aiUsed(game.slug)) counts.set(ai, (counts.get(ai) ?? 0) + 1);
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  if (!first || !second) return '';
  return `Of the ${games.length} games, ${first[1]} were made with ${first[0]} and ${second[1]} with ${second[0]}, alone or together with another AI. Each card names the AI when the source does.`;
}

export function aiMadeFaq(games: FeedGameItem[]): Array<{ question: string; answer: string }> {
  return [
    { question: AI_QUESTION, answer: aiAnswer(games) },
    { question: TIME_QUESTION, answer: TIME_ANSWER },
    { question: LABEL_QUESTION, answer: LABEL_ANSWER },
  ].filter((item) => item.answer);
}

export const AI_MADE_CSS = `
    .card-ai { margin: 6px 0 0; font-size: 0.78rem; line-height: 1.4; color: var(--ink-muted); }
    .ai-notes { margin-top: 56px; max-width: 760px; }
    .ai-notes h2 { margin: 36px 0 8px; font-size: 1.25rem; letter-spacing: -0.02em; text-wrap: balance; }
    .ai-notes p { margin: 0; color: var(--ink-secondary); font-size: 0.95rem; line-height: 1.6; }
    .ai-notes a { color: var(--ink); }
    .ai-times { list-style: none; margin: 18px 0 0; padding: 0; border-top: 1px solid var(--border); }
    .ai-times li {
      display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 4px 18px;
      padding: 12px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .ai-time { font-weight: 700; color: var(--ink); font-size: 0.95rem; }
    .ai-times a { font-weight: 600; }
    .ai-times p { font-size: 0.88rem; line-height: 1.5; }
    .ai-notes .ai-checked { margin-top: 10px; font-size: 0.82rem; color: var(--ink-muted); }
    @media (max-width: 560px) { .ai-times li { grid-template-columns: minmax(0, 1fr); } }
`;

export function renderAiLine(game: FeedGameItem, escapeHtml: (s: string) => string): string {
  const label = aiMadeLabel(game.slug);
  return label ? `<p class="card-ai">${escapeHtml(label)}</p>` : '';
}

export function renderAiMadeNotes(games: FeedGameItem[], escapeHtml: (s: string) => string): string {
  const times = MAKING_TIMES.flatMap((row) => {
    const game = games.find((g) => g.slug === row.slug);
    const maker = findProfile(row.x);
    return game && maker ? [{ ...row, game, maker }] : [];
  });
  const answer = aiAnswer(games);
  const checked = new Date(`${AI_MADE_CHECKED}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
  return `<section class="ai-notes" aria-label="About these games">
      ${answer ? `<h2>${AI_QUESTION}</h2>\n      <p>${escapeHtml(answer)}</p>` : ''}
      <h2>${TIME_QUESTION}</h2>
      <p>${escapeHtml(TIME_ANSWER)}</p>
      <ul class="ai-times">
        ${times
          .map(
            ({ time, note, game, maker }) =>
              `<li><span class="ai-time tabular">${escapeHtml(time)}</span><div><a href="/play/${encodeURIComponent(game.slug)}">${escapeHtml(game.title)}</a> <span>by <a href="${profilePath(maker)}">${escapeHtml(maker.name)}</a></span><p>${escapeHtml(note)}</p></div></li>`
          )
          .join('\n        ')}
      </ul>
      <h2>${LABEL_QUESTION}</h2>
      <p>${escapeHtml(LABEL_ANSWER)}</p>
      <p class="ai-checked">Checked <time datetime="${AI_MADE_CHECKED}">${checked}</time>. See who made them in the <a href="/creators">creator ranking</a>.</p>
    </section>`;
}
