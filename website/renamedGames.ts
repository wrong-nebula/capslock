/** Games whose short name changed, old name first. Old links, saved games and shared pages keep working. */
const RENAMED_GAMES: Record<string, string> = {
  'baba-make-level': 'shapez-io',
};

/** The new short name, or null when the game was never renamed. */
export const renamedTo = (slug: string): string | null => (Object.hasOwn(RENAMED_GAMES, slug) ? RENAMED_GAMES[slug] : null);

/** Moves the browser's saved and recent games to the new names. Goes before any script that reads those lists. */
export const RENAMED_GAMES_JS = `
    (function () {
      const renamed = ${JSON.stringify(RENAMED_GAMES)};
      const slugOf = (game) => (typeof game === 'string' ? game : game && game.slug);
      for (const key of ['capslock.savedGames.v1', 'capslock.recentGames.v1']) {
        try {
          const list = JSON.parse(localStorage.getItem(key) || '[]');
          if (!list.some((game) => Object.hasOwn(renamed, slugOf(game)))) continue;
          const seen = new Set();
          const moved = list
            .map((game) => {
              const slug = slugOf(game);
              if (!Object.hasOwn(renamed, slug)) return game;
              return typeof game === 'string' ? renamed[slug] : { ...game, slug: renamed[slug], url: '/play/' + renamed[slug] };
            })
            .filter((game) => !seen.has(slugOf(game)) && seen.add(slugOf(game)));
          localStorage.setItem(key, JSON.stringify(moved));
        } catch {}
      }
    })();
`;
