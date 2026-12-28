import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/app.css';
import { App } from './App';
import { resolveShowcase } from './data/homeShowcase';

const injected = window as Window & { __CAPSLOCK_GAMES_COUNT__?: unknown; __CAPSLOCK_SHOWCASE__?: unknown };
const count = injected.__CAPSLOCK_GAMES_COUNT__;
const slugs = injected.__CAPSLOCK_SHOWCASE__;

const app = (
  <StrictMode>
    <App
      initialGamesCount={typeof count === 'number' && Number.isFinite(count) && count > 0 ? count : null}
      showcase={resolveShowcase(Array.isArray(slugs) ? slugs : [])}
    />
  </StrictMode>
);

// The worker sends the page already rendered. `vite dev` sends an empty root.
const root = document.getElementById('root')!;
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
