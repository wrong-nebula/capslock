import { aiMadeLabel } from './aiMade';
import { LAST_SHOWN_RANK } from './creatorBadge';
import { creatorName, creatorPath, findProfile, profileType, type CreatorProfile } from './creatorProfiles';
import type { RankedCreator } from './creators';
import {
  CREATORS_CHROME_CSS,
  GITHUB_ICON,
  X_ICON,
  creatorAnchor,
  githubUrl,
  longDate,
  renderCreatorsTopbar,
  xUrl,
} from './creatorsPage';
import { MIN_SHOWN_PLAYS, type PlayCounts } from './playCounts';
import { SHARED_BASE_CSS, escapeHtml, safeJsonLd } from './playPages';
import type { FeedGameItem } from './registry';

/** Without a cover, the title and the play button take its column. */
function renderGame(game: FeedGameItem, notes: string[]): string {
  const href = `/play/${encodeURIComponent(game.slug)}`;
  return `
      <section class="work">
        ${
          game.thumbnailUrl
            ? `<a class="work-cover" href="${href}" tabindex="-1" aria-hidden="true"><img src="${escapeHtml(game.thumbnailUrl)}" alt="" width="1200" height="630" decoding="async" onload="this.dataset.loaded=''" onerror="this.parentElement.remove()" /></a>`
            : ''
        }
        <h2><a href="${href}">${escapeHtml(game.title)}</a></h2>
        <div class="work-notes">
          ${notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('\n          ')}
        </div>
        <a class="work-play" href="${href}">Play ${escapeHtml(game.title)}</a>
      </section>`;
}

const PEER_COUNT = 6;

/** The creators with a page whose rank is closest to `index`, best rank first. */
function nearestPeers(ranking: RankedCreator[], index: number) {
  return ranking
    .flatMap((entry, rank) => {
      const profile = rank === index ? null : findProfile(entry.creator.x);
      return profile ? [{ profile, entry, rank }] : [];
    })
    .sort((a, b) => Math.abs(a.rank - index) - Math.abs(b.rank - index))
    .slice(0, PEER_COUNT)
    .sort((a, b) => a.rank - b.rank);
}

function renderPeer(profile: CreatorProfile, entry: RankedCreator): string {
  const cover = [...entry.games, ...entry.remixes].find((g) => g.thumbnailUrl)?.thumbnailUrl;
  return `<li><a class="peer" href="${creatorPath(profile)}">
            <span class="peer-cover" aria-hidden="true">${escapeHtml(profile.name.charAt(0))}${
              cover
                ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" decoding="async" onload="this.dataset.loaded=''" onerror="this.remove()" />`
                : ''
            }</span>
            <span class="peer-text"><span class="peer-name">${escapeHtml(profile.name)}</span> <span class="peer-game">${escapeHtml(profile.knownFor)}</span></span>
          </a></li>`;
}

/** The number leads and its label says what it counts. */
const renderStat = (value: string, label: string) => `<strong>${value}</strong> <span>${label}</span>`;

/** All we can say about a creator without a profile: what they made. Their name is not known, so the handle stands in. */
function summaryFromGames({ creator, games, remixes }: RankedCreator): string {
  const list = (items: FeedGameItem[]) => new Intl.ListFormat('en').format(items.map((g) => g.title));
  const made = [
    games.length ? `made ${list(games)}` : '',
    remixes.length ? `published the ${remixes.length === 1 ? 'remix' : 'remixes'} ${list(remixes)}` : '',
  ].filter(Boolean);
  return `@${creator.x} ${made.join(' and ')}. Free to play in the browser.`;
}

/** Opens X with a post that is ready to send. The person can still change it. */
function shareUrl(name: string, rank: number | null, total: number, pageUrl: string): string {
  const text = rank ? `${name} is #${rank} of ${total} browser game creators on CAPSLOCK` : `Browser games by ${name}, free to play on CAPSLOCK`;
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`;
}

/** `index` is the creator's place in `ranking`, from 0. Without a profile the page shows only what the catalog knows. */
export function renderCreatorPageHtml(
  ranking: RankedCreator[],
  index: number,
  origin: string,
  plays: PlayCounts = new Map()
): string {
  const entry = ranking[index];
  const { creator } = entry;
  const shownRank = index < LAST_SHOWN_RANK ? index + 1 : null;
  const profile = findProfile(creator.x);
  const works = [...entry.games, ...entry.remixes];
  const name = creatorName(creator);
  const summary = profile?.summary ?? summaryFromGames(entry);
  const canonicalUrl = `${origin}${creatorPath(creator)}`;
  const title = `${name}, Creator of ${profile?.knownFor ?? works[0].title} | CAPSLOCK`;
  const played = works.reduce((sum, g) => sum + (plays.get(g.slug.toLowerCase()) ?? 0), 0);
  const noted = profile
    ? profile.games.flatMap(({ slug, notes }) => {
        const game = works.find((g) => g.slug === slug);
        return game ? [{ game, notes }] : [];
      })
    : works.map((game) => ({ game, notes: [game.tagline, aiMadeLabel(game.slug) ?? ''].filter(Boolean) }));
  const others = works.filter((g) => !noted.some(({ game }) => game === g));
  const image = noted.find(({ game }) => game.thumbnailUrl)?.game.thumbnailUrl ?? `${origin}/images/ui-play.webp`;
  const imageUrl = new URL(image, origin).toString();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      // Without a profile we do not know if this is a person or a studio, so we do not claim either.
      ...(profile ? [{
        '@type': 'ProfilePage',
        '@id': `${canonicalUrl}#page`,
        url: canonicalUrl,
        name: title,
        dateModified: profile.checked,
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: {
          '@type': profileType(profile),
          '@id': `${canonicalUrl}#person`,
          name: profile.name,
          alternateName: `@${creator.x}`,
          description: profile.summary,
          sameAs: [xUrl(creator), ...(creator.github ? [githubUrl(creator.github)] : []), ...(profile.site ? [profile.site] : [])],
        },
      }] : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CAPSLOCK', item: origin },
          { '@type': 'ListItem', position: 2, name: 'Creators', item: `${origin}/creators` },
          { '@type': 'ListItem', position: 3, name, item: canonicalUrl },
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
  <meta name="description" content="${escapeHtml(summary)}" />
  ${profile ? '' : '<meta name="robots" content="noindex, follow" />'}
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="profile" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(summary)}" />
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
    main a { color: var(--ink); text-underline-offset: 3px; text-decoration-color: var(--border-strong); transition: color 150ms ease, text-decoration-color 150ms ease; }
    main { overflow-wrap: anywhere; }

    .intro { padding: 56px 0 40px; border-bottom: 1px solid var(--border); }
    .intro h1 { margin: 0 0 20px; font-size: clamp(2.25rem, 7vw, 3.5rem); line-height: 1.02; letter-spacing: -0.035em; text-wrap: balance; }
    .intro p { margin: 0; max-width: 58ch; color: var(--ink-secondary); font-size: 1.125rem; line-height: 1.55; text-wrap: pretty; }
    .stats { display: flex; flex-wrap: wrap; gap: 16px 36px; margin: 0 0 24px; padding: 0; list-style: none; }
    .stats strong { display: block; font-size: 1.9rem; line-height: 1.1; letter-spacing: -0.03em; }
    .stats span { color: var(--ink-secondary); font-size: 0.9rem; font-weight: 500; }
    .stats a { display: block; text-decoration: none; }
    .stats a span { text-decoration: underline; text-decoration-color: var(--border-strong); text-underline-offset: 3px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
    main .actions a {
      display: inline-flex; align-items: center; gap: 9px; min-height: 44px; padding: 6px 18px; border: 1px solid var(--border-strong); border-radius: 999px;
      font-size: 0.9rem; font-weight: 600; line-height: 1.25; text-decoration: none; transition: transform 160ms var(--ease-out), background-color 150ms ease;
    }
    main .actions a:active { transform: scale(0.97); }
    .actions svg { flex-shrink: 0; }
    .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 0 22px; margin-top: 16px; font-size: 0.9rem; font-weight: 600; }
    .facts a { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; text-decoration: none; }
    .facts svg { flex-shrink: 0; }

    .work { display: grid; grid-template-columns: 240px minmax(0, 1fr); grid-template-rows: auto 1fr; column-gap: 36px; padding: 40px 0; border-bottom: 1px solid var(--border); }
    .work h2 { grid-area: 1 / 1; }
    .work-play { grid-area: 2 / 1; }
    .work-notes { grid-area: 1 / 2 / span 2; }
    .work:has(.work-cover) { grid-template-columns: 340px minmax(0, 1fr); grid-template-rows: auto auto 1fr; }
    .work:has(.work-cover) h2 { grid-area: 1 / 2; }
    .work:has(.work-cover) .work-notes { grid-area: 2 / 2; }
    .work:has(.work-cover) .work-play { grid-area: 3 / 2; margin-top: 18px; }
    .work-cover { grid-area: 1 / 1 / span 3; position: relative; align-self: start; aspect-ratio: 1200 / 630; border-radius: 12px; overflow: hidden; background: var(--surface-raised); }
    .work-cover::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--border); }
    .work-cover img, .peer-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; transition: opacity 300ms ease, transform 300ms var(--ease-out); }
    h2 { margin: 0 0 12px; font-size: 1.5rem; line-height: 1.15; letter-spacing: -0.025em; text-wrap: balance; }
    h2 a { text-decoration: none; }
    .work-notes p { margin: 0; max-width: 62ch; color: var(--ink-secondary); line-height: 1.6; text-wrap: pretty; }
    .work-notes p + p { margin-top: 12px; }
    main a.work-play {
      justify-self: start; align-self: start; display: inline-flex; align-items: center; max-width: 100%; min-height: 40px; padding: 6px 18px; border-radius: 999px;
      background: var(--accent); color: var(--accent-ink); font-size: 0.9rem; font-weight: 700; line-height: 1.25; text-decoration: none;
      touch-action: manipulation; user-select: none; -webkit-user-select: none;
      transition: transform 160ms var(--ease-out), background-color 150ms ease;
    }
    main a.work-play:active { transform: scale(0.97); }

    .more { padding: 40px 0 0; }
    .more ul { list-style: none; margin: 0; padding: 0; }
    .more-games li { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 2px 36px; padding: 11px 0; border-top: 1px solid var(--border); line-height: 1.5; }
    .more-games a { justify-self: start; font-weight: 600; }
    .more-games span { color: var(--ink-secondary); }
    .peers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 36px; }
    main a.peer { display: flex; align-items: center; gap: 14px; padding: 8px 0; text-decoration: none; transition: color 150ms ease, transform 160ms var(--ease-out); }
    main a.peer:active { transform: scale(0.98); }
    .peer-cover { position: relative; flex-shrink: 0; width: 84px; aspect-ratio: 1200 / 630; display: grid; place-items: center; border-radius: 8px; overflow: hidden; background: var(--surface-raised); color: var(--ink-muted); font-weight: 700; }
    .peer-text { min-width: 0; }
    .peer-name, .peer-game { display: block; line-height: 1.35; }
    .peer-name { font-weight: 600; }
    .peer-game { color: var(--ink-secondary); font-size: 0.875rem; }

    .peer-game::first-letter { text-transform: uppercase; }
    .badge-note { margin: 4px 0 0; color: var(--ink-secondary); font-size: 0.9rem; }
    .badge-note a { color: var(--ink); }
    .all-creators { display: inline-flex; align-items: center; min-height: 44px; margin-top: 12px; font-weight: 600; }

    .sources { margin: 48px 0 0; color: var(--ink-muted); font-size: 0.75rem; line-height: 1.6; text-wrap: pretty; }
    main .sources a { color: inherit; }

    /* The name leads and the links settle just behind it. The games below stay still, so the page never has a hole. */
    @keyframes rise { from { opacity: 0; transform: translateY(var(--rise, 10px)); } }
    .intro h1, .intro p, .stats { animation: rise 500ms var(--ease-out) backwards; }
    .facts, .actions { --rise: 6px; animation: rise 450ms var(--ease-out) 60ms backwards; }
    /* Covers fade in when they arrive. Without scripts nothing marks them loaded, so they just show. */
    @media (scripting: enabled) { .work-cover img:not([data-loaded]), .peer-cover img:not([data-loaded]) { opacity: 0; } }

    @media (hover: hover) and (pointer: fine) {
      main a:hover { color: var(--accent); text-decoration-color: currentColor; }
      main .actions a:hover { color: var(--ink); background: rgba(255, 255, 255, 0.08); }
      main a.work-play:hover { background: #6ee79a; color: var(--accent-ink); }
      main .sources a:hover { color: var(--ink); }
      .work-cover:hover img, .peer:hover .peer-cover img { transform: scale(1.03); }
    }
    @media (pointer: coarse) { .facts a, main a.work-play { min-height: 44px; } }
    @media (max-width: 760px) {
      .intro { padding: 40px 0 28px; }
      .work, .work:has(.work-cover) { display: flex; flex-direction: column; padding: 32px 0; }
      .work-cover { align-self: stretch; margin-bottom: 20px; }
      .work .work-play, .work:has(.work-cover) .work-play { margin-top: 18px; }
      .more-games li { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 560px) { .peers { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: reduce) {
      .intro h1, .intro p, .stats, .facts, .actions { animation: none; }
      .work-cover:hover img, .peer:hover .peer-cover img, main a.work-play:active, main a.peer:active, main .actions a:active { transform: none; }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    ${renderCreatorsTopbar('true')}
    <main>
      <div class="intro">
        <h1>${escapeHtml(name)}</h1>
        <ul class="stats tabular">
          ${shownRank ? `<li><a href="/creators#${creatorAnchor(creator)}">${renderStat(`#${shownRank}`, `of ${ranking.length} creators`)}</a></li>` : ''}
          ${entry.games.length ? `<li>${renderStat(String(entry.games.length), entry.games.length === 1 ? 'game' : 'games')}</li>` : ''}
          ${entry.remixes.length ? `<li>${renderStat(String(entry.remixes.length), entry.remixes.length === 1 ? 'remix' : 'remixes')}</li>` : ''}
          ${played >= MIN_SHOWN_PLAYS ? `<li>${renderStat(played.toLocaleString('en-US'), 'plays on CAPSLOCK')}</li>` : ''}
        </ul>
        <p>${escapeHtml(summary)}</p>
        <div class="facts">
          <a href="${xUrl(creator)}" target="_blank" rel="noopener">${X_ICON}@${escapeHtml(creator.x)}</a>
          ${creator.github ? `<a href="${githubUrl(creator.github)}" target="_blank" rel="noopener">${GITHUB_ICON}${escapeHtml(creator.github)}</a>` : ''}
          ${profile?.site ? `<a href="${escapeHtml(profile.site)}" target="_blank" rel="noopener">${escapeHtml(new URL(profile.site).host.replace(/^www\./, ''))}</a>` : ''}
        </div>
        <div class="actions">
          <a href="${escapeHtml(shareUrl(name, shownRank, ranking.length, canonicalUrl))}" target="_blank" rel="noopener" data-cl-track="x_share" data-cl-target="creator-page">${X_ICON}Share this page on X</a>
        </div>
      </div>
      ${noted.map(({ game, notes }) => renderGame(game, notes)).join('')}
      ${
        others.length || profile?.more?.length
          ? `<section class="more">
        <h2>More by ${escapeHtml(name)}</h2>
        <ul class="more-games">
          ${[
            ...others.map((g) => `<li><a href="/play/${encodeURIComponent(g.slug)}">${escapeHtml(g.title)}</a> <span>${escapeHtml(g.tagline)}</span></li>`),
            ...(profile?.more ?? []).map(
              (m) => `<li><a href="${escapeHtml(m.url)}" target="_blank" rel="noopener">${escapeHtml(m.title)}</a> <span>${escapeHtml(m.note)}</span></li>`
            ),
          ].join('\n          ')}
        </ul>
      </section>`
          : ''
      }
      <section class="more">
        <h2>Other creators</h2>
        <ul class="peers">
          ${nearestPeers(ranking, index)
            .map((peer) => renderPeer(peer.profile, peer.entry))
            .join('\n          ')}
        </ul>
        <a class="all-creators" href="/creators">See all ${ranking.length} creators</a>
        <p class="badge-note">Are you ${escapeHtml(name)}? <a href="/badge?x=${encodeURIComponent(creator.x)}">Get a badge</a> for your own site.</p>
      </section>
      ${
        profile
          ? `<p class="sources">Checked <time datetime="${profile.checked}">${longDate(profile.checked)}</time>. Sources: ${profile.sources
        .map((s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>`)
        .join('; ')}.</p>`
          : ''
      }
    </main>
  </div>
  <script src="/sdk/capslock-analytics.js" defer data-area="Games"></script>
</body>
</html>`;
}
