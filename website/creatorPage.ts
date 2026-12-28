import { CREATOR_PROFILES, profilePath, type CreatorProfile } from './creatorProfiles';
import type { RankedCreator } from './creators';
import {
  CREATORS_CHROME_CSS,
  GITHUB_ICON,
  X_ICON,
  githubUrl,
  renderCreatorsTopbar,
  xUrl,
} from './creatorsPage';
import { SHARED_BASE_CSS, escapeHtml, safeJsonLd } from './playPages';
import type { FeedGameItem } from './registry';

const longDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

function renderGame(game: FeedGameItem, notes: string[]): string {
  const href = `/play/${encodeURIComponent(game.slug)}`;
  return `
      <section class="work">
        <a class="work-cover" href="${href}" tabindex="-1" aria-hidden="true">${
          game.thumbnailUrl
            ? `<img src="${escapeHtml(game.thumbnailUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove()" />`
            : ''
        }</a>
        <div class="work-body">
          <h2><a href="${href}">${escapeHtml(game.title)}</a></h2>
          ${notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('\n          ')}
          <a class="work-play" href="${href}">Play ${escapeHtml(game.title)}</a>
        </div>
      </section>`;
}

/** `rank` counts from 1. */
export function renderCreatorPageHtml(
  profile: CreatorProfile,
  entry: RankedCreator,
  rank: number,
  total: number,
  origin: string
): string {
  const { creator } = entry;
  const canonicalUrl = `${origin}${profilePath(profile)}`;
  const title = `${profile.name}, Creator of ${profile.knownFor} | CAPSLOCK`;
  const works = [...entry.games, ...entry.remixes];
  const noted = profile.games.flatMap(({ slug, notes }) => {
    const game = works.find((g) => g.slug === slug);
    return game ? [{ game, notes }] : [];
  });
  const others = works.filter((g) => !profile.games.some(({ slug }) => slug === g.slug));
  const image = noted.find(({ game }) => game.thumbnailUrl)?.game.thumbnailUrl ?? `${origin}/images/ui-play.webp`;
  const imageUrl = new URL(image, origin).toString();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': `${canonicalUrl}#page`,
        url: canonicalUrl,
        name: title,
        dateModified: profile.checked,
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: {
          '@type': 'Person',
          '@id': `${canonicalUrl}#person`,
          name: profile.name,
          alternateName: `@${creator.x}`,
          description: profile.summary,
          sameAs: [xUrl(creator), ...(creator.github ? [githubUrl(creator.github)] : []), ...(profile.site ? [profile.site] : [])],
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CAPSLOCK', item: origin },
          { '@type': 'ListItem', position: 2, name: 'Creators', item: `${origin}/creators` },
          { '@type': 'ListItem', position: 3, name: profile.name, item: canonicalUrl },
        ],
      },
    ],
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(profile.summary)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="profile" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(profile.summary)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
  <style>
    ${SHARED_BASE_CSS}
    ${CREATORS_CHROME_CSS}
    main a { color: var(--ink); text-underline-offset: 3px; text-decoration-color: var(--ink-muted); }
    .intro { padding: 44px 0 36px; border-bottom: 1px solid var(--border); }
    .intro h1 { margin: 0 0 12px; font-size: clamp(2rem, 6vw, 3rem); line-height: 1.05; letter-spacing: -0.03em; text-wrap: balance; }
    .intro p { margin: 0; max-width: 62ch; color: var(--ink-secondary); font-size: 1.08rem; line-height: 1.55; }
    .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; margin-top: 18px; font-size: 0.9rem; font-weight: 600; }
    .facts a { display: inline-flex; align-items: center; gap: 7px; padding: 8px 0; text-decoration: none; }
    .work { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 28px; padding: 36px 0; border-bottom: 1px solid var(--border); }
    .work-cover { position: relative; align-self: start; aspect-ratio: 16 / 10; border-radius: 12px; overflow: hidden; background: var(--surface-raised); }
    .work-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    h2 { margin: 0 0 10px; font-size: 1.4rem; line-height: 1.2; letter-spacing: -0.02em; }
    h2 a { text-decoration: none; }
    .work-body p { margin: 0 0 12px; max-width: 62ch; color: var(--ink-secondary); line-height: 1.6; }
    main a.work-play {
      display: inline-flex; align-items: center; min-height: 40px; margin-top: 4px; padding: 0 18px; border-radius: 999px;
      background: var(--accent); color: var(--accent-ink); font-size: 0.9rem; font-weight: 700; text-decoration: none;
    }
    .more { padding: 36px 0 0; }
    .more ul { list-style: none; margin: 0; padding: 0; max-width: 62ch; }
    .more li { padding: 5px 0; color: var(--ink-secondary); line-height: 1.5; }
    .sources { font-size: 0.9rem; }
    .sources h2 { font-size: 1.05rem; }
    .sources p { margin: 0 0 8px; color: var(--ink-secondary); }
    @media (hover: hover) and (pointer: fine) {
      main a:hover { color: var(--accent); }
      main a.work-play:hover { color: var(--accent-ink); filter: brightness(1.08); }
    }
    @media (pointer: coarse) { .facts a, main a.work-play { min-height: 44px; } }
    @media (max-width: 640px) {
      .work { grid-template-columns: minmax(0, 1fr); gap: 18px; }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    ${renderCreatorsTopbar('true')}
    <main>
      <div class="intro">
        <h1>${escapeHtml(profile.name)}</h1>
        <p>${escapeHtml(profile.summary)}</p>
        <div class="facts">
          <a href="/creators">#${rank} of ${total} creators</a>
          <a href="${xUrl(creator)}" target="_blank" rel="noopener">${X_ICON}@${escapeHtml(creator.x)}</a>
          ${creator.github ? `<a href="${githubUrl(creator.github)}" target="_blank" rel="noopener">${GITHUB_ICON}${escapeHtml(creator.github)}</a>` : ''}
          ${profile.site ? `<a href="${escapeHtml(profile.site)}" target="_blank" rel="noopener">${escapeHtml(new URL(profile.site).host.replace(/^www\./, ''))}</a>` : ''}
        </div>
      </div>
      ${noted.map(({ game, notes }) => renderGame(game, notes)).join('')}
      ${
        others.length || profile.more?.length
          ? `<section class="more">
        <h2>More by ${escapeHtml(profile.name)}</h2>
        <ul>
          ${[
            ...others.map((g) => `<li><a href="/play/${encodeURIComponent(g.slug)}">${escapeHtml(g.title)}</a>: ${escapeHtml(g.tagline)}</li>`),
            ...(profile.more ?? []).map(
              (m) => `<li><a href="${escapeHtml(m.url)}" target="_blank" rel="noopener">${escapeHtml(m.title)}</a>: ${escapeHtml(m.note)}</li>`
            ),
          ].join('\n          ')}
        </ul>
      </section>`
          : ''
      }
      <section class="more">
        <h2>Other creators</h2>
        <ul>
          ${CREATOR_PROFILES.filter((p) => p !== profile)
            .map((p) => `<li><a href="${profilePath(p)}">${escapeHtml(p.name)}</a>, creator of ${escapeHtml(p.knownFor)}</li>`)
            .join('\n          ')}
        </ul>
      </section>
      <section class="more sources">
        <h2>Sources</h2>
        <p>Checked on <time datetime="${profile.checked}">${longDate(profile.checked)}</time>.</p>
        <ul>
          ${profile.sources.map((s) => `<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a></li>`).join('\n          ')}
        </ul>
      </section>
    </main>
  </div>
</body>
</html>`;
}
