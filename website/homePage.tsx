import { renderToString } from 'react-dom/server';
import { App } from './src/App';
import { resolveShowcase } from './src/data/homeShowcase';

const EMPTY_ROOT = '<div id="root"></div>';

let cached: { key: string; html: string } | null = null;

/**
 * Renders the homepage app so visitors and crawlers that do not run JavaScript get its text and links.
 * `main.tsx` picks up from the same count and showcase, so both renders match.
 */
export function renderHomeApp(gamesCount: number, showcase: Parameters<typeof resolveShowcase>[0]): string {
  const key = `${gamesCount}:${JSON.stringify(showcase)}`;
  if (cached?.key !== key) {
    const html = renderToString(
      <App initialGamesCount={gamesCount > 0 ? gamesCount : null} showcase={resolveShowcase(showcase)} />
    );
    cached = { key, html };
  }
  return cached.html;
}

export function fillHomeRoot(page: string, appHtml: string): string {
  return page.replace(EMPTY_ROOT, () => `<div id="root">${appHtml}</div>`);
}
