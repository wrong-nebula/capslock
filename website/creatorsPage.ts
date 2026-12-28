import { AI_MADE_SLUGS, aiMadeLabel } from './aiMade';
import { findProfile, creatorPath, profileType } from './creatorProfiles';
import type { Creator, RankedCreator } from './creators';
import type { FeedGameItem } from './registry';
import { SHARED_BASE_CSS, escapeHtml, safeJsonLd } from './playPages';
import { MIN_SHOWN_PLAYS, type PlayCounts } from './playCounts';

export const X_ICON =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
export const GITHUB_ICON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>';

export const xUrl = (creator: Creator) => `https://x.com/${encodeURIComponent(creator.x)}`;
/** Where a creator's row is on the ranking page. */
export const creatorAnchor = (creator: Creator) => `x-${creator.x.toLowerCase()}`;
export const githubUrl = (login: string) => `https://github.com/${encodeURIComponent(login)}`;

export const longDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

/** Page frame shared by the ranking and the creator pages. */
export const CREATORS_CHROME_CSS = `
    .page-shell {
      --gutter: max(24px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px));
      max-width: 880px; margin: 0 auto; padding: 0 var(--gutter) 80px;
    }
    .topbar {
      position: sticky; top: 0; z-index: 30;
      margin: 0 calc(-1 * var(--gutter)); padding: max(14px, env(safe-area-inset-top, 0px)) var(--gutter) 14px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      background: rgba(11, 13, 16, 0.80); backdrop-filter: blur(20px) saturate(150%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px;
      color: var(--ink); text-decoration: none; font-weight: 700; font-size: 0.95rem; letter-spacing: -0.02em;
    }
    .brand-led { width: 8px; height: 8px; border-radius: 999px; background: var(--accent); }
    .nav-links { display: flex; align-items: center; gap: 16px; font-size: 0.85rem; font-weight: 600; }
    .nav-links a { color: var(--ink-secondary); text-decoration: none; transition: color 150ms ease; }
    .nav-links a[aria-current] { color: var(--ink); }
    @media (hover: hover) and (pointer: fine) { .nav-links a:hover { color: var(--ink); } }
    @media (pointer: coarse) { .nav-links a, .brand { padding: 12px 0; margin: -12px 0; } }
    @media (max-width: 640px) {
      .page-shell { --gutter: max(16px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px)); padding-bottom: 64px; }
    }
`;

/** `current` is "page" on the ranking itself and "true" on the pages below it. */
export function renderCreatorsTopbar(current: 'page' | 'true'): string {
  return `<header class="topbar">
      <a class="brand" href="/">
        <span class="brand-led" aria-hidden="true"></span>
        <span>CAPSLOCK</span>
      </a>
      <nav class="nav-links" aria-label="CAPSLOCK navigation">
        <a href="/games">Games</a>
        <a href="/creators" aria-current="${current}">Creators</a>
      </nav>
    </header>`;
}

function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function madeLabel(entry: RankedCreator): string {
  return [
    entry.games.length ? countLabel(entry.games.length, 'game', 'games') : '',
    entry.remixes.length ? countLabel(entry.remixes.length, 'remix', 'remixes') : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function renderWork(game: FeedGameItem): string {
  const label = aiMadeLabel(game.slug);
  return `<a href="/play/${encodeURIComponent(game.slug)}">${escapeHtml(game.title)}</a>${
    label ? ` <span class="ai-made">${escapeHtml(label).replace(/GPT-[\d.]+/g, '<span>$&</span>')}</span>` : ''
  }`;
}

function renderRow(
  entry: RankedCreator,
  rank: number,
  works: FeedGameItem[],
  made: string,
  plays: PlayCounts,
  id = ''
): string {
  const { creator } = entry;
  const profile = findProfile(creator.x);
  const cover = works.find((g) => g.thumbnailUrl)?.thumbnailUrl;
  const played = works.reduce((sum, g) => sum + (plays.get(g.slug.toLowerCase()) ?? 0), 0);
  return `
        <li class="maker"${id ? ` id="${escapeHtml(id)}"` : ''}>
          <span class="maker-rank tabular">${rank}</span>
          <span class="maker-cover" aria-hidden="true">${escapeHtml(creator.x.replace(/^_+/, '').charAt(0).toUpperCase())}${
            cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" decoding="async" onerror="this.remove()" />` : ''
          }</span>
          <div class="maker-main">
            ${
              profile
                ? `<a class="maker-name" href="${creatorPath(profile)}">${escapeHtml(profile.name)}</a> <span class="maker-handle">@${escapeHtml(creator.x)}</span>`
                : `<a class="maker-name" href="${creatorPath(creator)}">@${escapeHtml(creator.x)}</a>`
            }
            <p class="maker-works">${works.map(renderWork).join(', ')}</p>
            ${played >= MIN_SHOWN_PLAYS ? `<p class="maker-plays tabular">Played ${played.toLocaleString('en-US')} times on CAPSLOCK</p>` : ''}
          </div>
          <span class="maker-count tabular">${made}</span>
          <span class="maker-links">
            <a class="maker-link maker-link-x" href="${xUrl(creator)}" target="_blank" rel="noopener" aria-label="@${escapeHtml(creator.x)} on X">${X_ICON}</a>
            ${
              creator.github
                ? `<a class="maker-link" href="${githubUrl(creator.github)}" target="_blank" rel="noopener" aria-label="${escapeHtml(creator.github)} on GitHub">${GITHUB_ICON}</a>`
                : ''
            }
          </span>
        </li>`;
}

/** `updated` is the day the ranking last changed, as YYYY-MM-DD. */
export function renderCreatorsPageHtml(
  ranking: RankedCreator[],
  origin: string,
  updated: string,
  plays: PlayCounts = new Map()
): string {
  const canonicalUrl = `${origin}/creators`;
  const remixers = ranking.filter((entry) => entry.remixes.length > 0);
  const gamesCount = ranking.reduce((sum, entry) => sum + entry.games.length + entry.remixes.length, 0);
  const works = ranking.flatMap((entry) => [...entry.games, ...entry.remixes]);
  const aiMadeCount = works.filter((g) => AI_MADE_SLUGS.includes(g.slug)).length;
  const title = `Top ${ranking.length} Browser Game Creators on X | CAPSLOCK`;
  const description = `The ${ranking.length} people and small studios on X behind ${gamesCount} free browser games and remixes, ranked. ${aiMadeCount} of the games are AI-made, most with the AI named.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#page`,
        url: canonicalUrl,
        name: title,
        description,
        dateModified: updated,
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          itemListOrder: 'https://schema.org/ItemListOrderAscending',
          numberOfItems: ranking.length,
          itemListElement: ranking.map((entry, index) => {
            const profile = findProfile(entry.creator.x);
            const github = entry.creator.github ? [githubUrl(entry.creator.github)] : [];
            const sameAs = profile ? [xUrl(entry.creator), ...github] : github;
            return {
              '@type': 'ListItem',
              position: index + 1,
              item: {
                // Without a profile we do not know if this is a person or a studio, and Thing covers both.
                '@type': profile ? profileType(profile) : 'Thing',
                name: profile?.name ?? `@${entry.creator.x}`,
                url: profile ? `${origin}${creatorPath(profile)}` : xUrl(entry.creator),
                ...(sameAs.length ? { sameAs } : {}),
              },
            };
          }),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CAPSLOCK', item: origin },
          { '@type': 'ListItem', position: 2, name: 'Creators', item: canonicalUrl },
        ],
      },
    ],
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <meta name="theme-color" content="#0b0d10" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(origin)}/images/ui-play.webp" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
  <style>
    ${SHARED_BASE_CSS}
    ${CREATORS_CHROME_CSS}
    .intro { padding: 44px 0 24px; }
    .intro h1 { margin: 0 0 10px; font-size: clamp(1.9rem, 5vw, 2.6rem); line-height: 1.1; letter-spacing: -0.03em; text-wrap: balance; }
    .intro p { margin: 0; max-width: 60ch; color: var(--ink-secondary); line-height: 1.55; }
    .intro a, .method a { color: var(--ink); }
    .intro .updated { margin-top: 12px; font-size: 0.85rem; color: var(--ink-muted); }
    .method { margin-top: 48px; max-width: 68ch; }
    .method h2 { margin-top: 0; }
    .method p { margin: 0 0 10px; color: var(--ink-secondary); font-size: 0.9rem; line-height: 1.55; }
    h2 { margin: 48px 0 6px; font-size: 1.25rem; letter-spacing: -0.02em; }
    .section-note { margin: 0 0 14px; color: var(--ink-secondary); font-size: 0.9rem; line-height: 1.5; }

    .makers { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--border); }
    .maker {
      display: grid; grid-template-columns: 34px 72px minmax(0, 1fr) auto 76px; align-items: center; gap: 14px;
      padding: 12px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    .maker { scroll-margin-top: 64px; }
    .maker:target { background: var(--accent-fill); }
    .maker-rank { color: var(--ink-secondary); font-family: var(--font-mono); font-size: 0.86rem; text-align: right; }
    .maker-cover {
      position: relative; aspect-ratio: 16 / 10; border-radius: 8px; overflow: hidden; background: var(--surface-raised);
      display: grid; place-items: center; color: var(--ink-muted); font-weight: 700;
    }
    .maker-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .maker-name { color: var(--ink); font-weight: 700; text-decoration: none; overflow-wrap: anywhere; }
    .maker-handle { color: var(--ink-muted); font-size: 0.85rem; overflow-wrap: anywhere; }
    .maker-works { margin: 3px 0 0; font-size: 0.85rem; line-height: 1.45; color: var(--ink-muted); }
    .maker-works a { color: var(--ink-secondary); text-decoration: none; }
    .ai-made { color: var(--ink-muted); font-size: 0.78rem; }
    .ai-made span { white-space: nowrap; }
    .maker-plays { margin: 3px 0 0; font-size: 0.82rem; color: var(--ink-secondary); }
    .maker-count { color: var(--ink-secondary); font-size: 0.82rem; white-space: nowrap; }
    .maker-links { display: flex; gap: 4px; }
    .maker-link {
      width: 36px; height: 36px; border-radius: 999px; color: var(--ink-secondary);
      display: inline-flex; align-items: center; justify-content: center;
      transition: background-color 150ms ease, color 150ms ease;
    }
    @media (hover: hover) and (pointer: fine) {
      .maker-name:hover, .maker-works a:hover { color: var(--accent); }
      .maker-link:hover { background: rgba(255, 255, 255, 0.08); color: var(--ink); }
    }
    @media (pointer: coarse) {
      .maker { grid-template-columns: 34px 72px minmax(0, 1fr) auto 92px; }
      .maker-link { width: 44px; height: 44px; }
    }
    @media (max-width: 640px) {
      .maker { grid-template-columns: 26px 56px minmax(0, 1fr) auto; gap: 10px; }
      /* The name already links to X. */
      .maker-count, .maker-link-x { display: none; }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    ${renderCreatorsTopbar('page')}
    <main>
      <div class="intro">
        <h1>Top browser game creators on X</h1>
        <p>The ${ranking.length} people and small studios behind ${gamesCount} games and remixes you can play here for free. The higher their games sit in <a href="/games">our games list</a>, the higher they rank, and every extra game or remix adds to it. <a href="/games/ai-made">${aiMadeCount} of the games are AI-made</a> and marked that way.</p>
        <p class="updated">Updated <time datetime="${updated}">${longDate(updated)}</time></p>
      </div>
      <ol class="makers">${ranking
        .map((entry, index) => renderRow(entry, index + 1, [...entry.games, ...entry.remixes], madeLabel(entry), plays, creatorAnchor(entry.creator)))
        .join('')}
      </ol>
      ${
        remixers.length
          ? `<h2 id="remixes">Remixes and forks</h2>
      <p class="section-note">Creators who published their own version of an existing game or scene.</p>
      <ol class="makers">${remixers
        .map((entry, index) =>
          renderRow(entry, index + 1, entry.remixes, countLabel(entry.remixes.length, 'remix', 'remixes'), plays)
        )
        .join('')}
      </ol>`
          : ''
      }
      <section class="method">
        <h2>How this list works</h2>
        <p>A game is marked AI-made when its maker, press coverage or its page on <a href="https://gamehunt.lol" target="_blank" rel="noopener">GameHunt</a> says AI built it. No label means we found no such source, not that no AI was used.</p>
        <p>Play counts do not change the ranking. They count each player once a day per game, and appear once a creator’s games reach ${MIN_SHOWN_PLAYS} plays on CAPSLOCK.</p>
        <p>Are you on this list? <a href="/badge">Get a badge</a> with your place for your own site.</p>
      </section>
    </main>
  </div>
</body>
</html>`;
}
