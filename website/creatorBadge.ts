import { findProfile, profilePath } from './creatorProfiles';
import { CREATORS, type Creator, type RankedCreator } from './creators';
import { CREATORS_CHROME_CSS, creatorAnchor, renderCreatorsTopbar } from './creatorsPage';
import { SHARED_BASE_CSS, escapeHtml } from './playPages';

/** Below this place the badge leaves the rank out, because nobody shows off being 131st. */
export const LAST_RANK_ON_BADGE = 50;

/** Leaves room for wider fonts, because an image on another site uses whatever the visitor has. */
const WIDTH = 280;
const HEIGHT = 56;
/** Says nothing about the rank, because pasted text stays the same when the rank changes. */
const ALT = 'Ranked on CAPSLOCK';

export function findCreator(handle: string): Creator | null {
  const wanted = handle.trim().replace(/^@/, '').toLowerCase();
  return CREATORS.find((creator) => creator.x.toLowerCase() === wanted) ?? null;
}

/** `rank` starts at 1. Without one, or past the last rank shown, the badge only says the creator is listed. */
export function renderBadgeSvg(rank: number | null): string {
  const shown = rank !== null && rank <= LAST_RANK_ON_BADGE;
  const top = shown ? `Ranked #${rank} on CAPSLOCK` : 'Browser game creator';
  const bottom = shown ? 'Top browser game creators' : 'Listed on CAPSLOCK';
  const font = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${top}, ${bottom}">
<title>${top}, ${bottom}</title>
<rect x=".5" y=".5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="12" fill="#0b0d10" stroke="#39404a"/>
<rect x="12" y="12" width="32" height="32" rx="8" fill="#191d24" stroke="#39404a"/>
<path d="M28 19.5l7 7.5h-3.8v4.2h-6.4V27H21z" fill="none" stroke="#4ade80" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M24.8 35.2h6.4" stroke="#4ade80" stroke-width="1.8" stroke-linecap="round"/>
<text x="56" y="26" ${font} font-size="15" font-weight="700" fill="#f4f6f8">${top}</text>
<text x="56" y="43" ${font} font-size="12" font-weight="500" fill="#a4aebc">${bottom}</text>
</svg>`;
}

export function badgeSnippets(creator: Creator, origin: string): { image: string; link: string; html: string; markdown: string } {
  const profile = findProfile(creator.x);
  const image = `${origin}/badge/${encodeURIComponent(creator.x)}.svg`;
  const link = profile ? `${origin}${profilePath(profile)}` : `${origin}/creators#${creatorAnchor(creator)}`;
  return {
    image,
    link,
    html: `<a href="${link}"><img src="${image}" alt="${ALT}" width="${WIDTH}" height="${HEIGHT}"></a>`,
    markdown: `[![${ALT}](${image})](${link})`,
  };
}

function renderSnippet(id: string, title: string, note: string, code: string): string {
  return `<section class="snippet">
        <div class="snippet-head">
          <h2 id="${id}-title">${title}</h2>
          <button type="button" class="copy" data-copy="${id}" aria-describedby="${id}-title">Copy</button>
        </div>
        <p>${note}</p>
        <pre tabindex="0" aria-labelledby="${id}-title"><code id="${id}">${escapeHtml(code)}</code></pre>
      </section>`;
}

/** `chosen` is the creator from the address, or null before anyone is picked. */
export function renderBadgePageHtml(ranking: RankedCreator[], chosen: Creator | null, origin: string): string {
  const rank = chosen ? ranking.findIndex((entry) => entry.creator === chosen) + 1 || null : 1;
  const names = ranking
    .map(({ creator }) => ({ creator, name: findProfile(creator.x)?.name }))
    .sort((a, b) => a.creator.x.replace(/^_+/, '').localeCompare(b.creator.x.replace(/^_+/, ''), 'en', { sensitivity: 'base' }));
  const snippets = chosen ? badgeSnippets(chosen, origin) : null;
  const chosenName = chosen ? (findProfile(chosen.x)?.name ?? `@${chosen.x}`) : '';
  const note = !chosen
    ? 'An example, for the creator in first place.'
    : rank !== null && rank <= LAST_RANK_ON_BADGE
      ? `${chosenName} is #${rank} of ${ranking.length}. When the rank changes, the badge changes by itself.`
      : `The badge shows the rank of the top ${LAST_RANK_ON_BADGE} creators. If ${chosenName} gets there, the rank appears by itself.`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Creator Badge | CAPSLOCK</title>
  <meta name="description" content="Browser game creators ranked on CAPSLOCK can show their place on their own site or GitHub page." />
  <meta name="robots" content="noindex, follow" />
  <link rel="canonical" href="${escapeHtml(origin)}/badge" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    ${SHARED_BASE_CSS}
    ${CREATORS_CHROME_CSS}
    .intro { padding: 44px 0 24px; }
    .intro h1 { margin: 0 0 10px; font-size: clamp(1.9rem, 5vw, 2.6rem); line-height: 1.1; letter-spacing: -0.03em; text-wrap: balance; }
    .intro p { margin: 0; max-width: 60ch; color: var(--ink-secondary); line-height: 1.55; }
    .pick { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; }
    .pick label { flex: 1 1 240px; max-width: 360px; font-size: 0.85rem; font-weight: 600; color: var(--ink-secondary); }
    .pick select {
      display: block; width: 100%; height: 44px; margin-top: 6px; padding: 0 12px; border-radius: 10px;
      border: 1px solid var(--border-strong); background: var(--surface); color: var(--ink); font: inherit; font-size: 16px;
    }
    .pick button, .copy {
      height: 44px; padding: 0 18px; border-radius: 10px; border: 0; cursor: pointer; font: inherit; font-size: 0.9rem; font-weight: 700;
      background: var(--accent); color: var(--accent-ink); transition: transform 140ms var(--ease-out), background-color 150ms ease;
    }
    .copy { min-width: 84px; background: rgba(255, 255, 255, 0.10); color: var(--ink); }
    .pick button:active, .copy:active { transform: scale(0.97); }
    .preview { margin: 32px 0 0; padding: 32px 20px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); text-align: center; }
    .preview img { display: inline-block; max-width: 100%; height: auto; }
    .preview figcaption { margin-top: 16px; color: var(--ink-secondary); font-size: 0.88rem; line-height: 1.5; }
    .snippet { margin-top: 32px; }
    .snippet-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .snippet h2 { margin: 0; font-size: 1.1rem; letter-spacing: -0.02em; }
    .snippet p { margin: 4px 0 12px; color: var(--ink-secondary); font-size: 0.9rem; line-height: 1.5; }
    .snippet pre {
      margin: 0; padding: 14px 16px; border-radius: 10px; border: 1px solid var(--border); background: #080a0c;
      font-family: var(--font-mono); font-size: 0.8rem; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .snippet code { font: inherit; color: var(--ink-secondary); }
    @media (hover: hover) and (pointer: fine) { .copy:hover { background: rgba(255, 255, 255, 0.16); } }
    @media (prefers-reduced-motion: reduce) { .pick button:active, .copy:active { transform: none; } }
  </style>
</head>
<body>
  <div class="page-shell">
    ${renderCreatorsTopbar('true')}
    <main>
      <div class="intro">
        <h1>Show your place on CAPSLOCK</h1>
        <p>If you are one of our ${ranking.length} ranked creators, you can put this badge on your site or GitHub page. It links back to CAPSLOCK and loads no scripts.</p>
      </div>
      <form class="pick" action="/badge" method="get">
        <label>Your X handle
          <select name="x" required>
            <option value="">Choose…</option>
            ${names
              .map(
                ({ creator, name }) =>
                  `<option value="${escapeHtml(creator.x)}"${creator === chosen ? ' selected' : ''}>@${escapeHtml(creator.x)}${name ? ` (${escapeHtml(name)})` : ''}</option>`
              )
              .join('\n            ')}
          </select>
        </label>
        <button type="submit">Show my badge</button>
      </form>
      <figure class="preview">
        <img src="/badge/${encodeURIComponent((chosen ?? ranking[0]?.creator ?? CREATORS[0]).x)}.svg" alt="${ALT}" width="${WIDTH}" height="${HEIGHT}" />
        <figcaption>${escapeHtml(note)}</figcaption>
      </figure>
      ${
        snippets
          ? renderSnippet('badge-html', 'For a website', 'Paste this where you want the badge.', snippets.html) +
            renderSnippet('badge-markdown', 'For GitHub', 'Paste this into a README file.', snippets.markdown)
          : ''
      }
    </main>
  </div>
  <script>
    document.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-copy]');
      if (!button) return;
      const code = document.getElementById(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = 'Copied';
      } catch {
        // Copying can be blocked, so select the text for the visitor to copy.
        getSelection().selectAllChildren(code);
        button.textContent = 'Selected';
      }
      setTimeout(() => { button.textContent = 'Copy'; }, 2000);
    });
  </script>
</body>
</html>`;
}
