import {
  editPath,
  editingIsOpen,
  isOwnForm,
  readSession,
  signInPath,
  type CreatorAuthEnv,
  type SignInProblem,
} from './creatorAuth';
import { MAX_BIO, MIN_BIO, checkBio, checkWebsite, isPageOwner, loadEdits, saveEdit, withEdits } from './creatorEdits';
import { findProfile, profilePath, type CreatorProfile } from './creatorProfiles';
import { CREATORS_CHROME_CSS, X_ICON, renderCreatorsTopbar } from './creatorsPage';
import { SHARED_BASE_CSS, escapeHtml } from './playPages';

const MAX_BODY_BYTES = 8_192;

const PROBLEMS: Record<SignInProblem, string> = {
  cancelled: 'You cancelled on X, so nothing changed.',
  expired: 'That sign-in took too long or was opened in another browser. Please try again.',
  failed: 'X did not confirm who you are. Please try again in a minute.',
};

interface FormState {
  bio: string;
  website: string;
  bioError?: string;
  websiteError?: string;
  saved?: boolean;
}

function renderSignIn(profile: CreatorProfile): string {
  return `<p class="lead">Sign in as <strong>@${escapeHtml(profile.x)}</strong> on X to change the text about you and your website link.</p>
      <a class="button" href="${escapeHtml(signInPath(profile))}" rel="nofollow">${X_ICON}Sign in with X</a>
      <ul class="promises">
        <li>We use X only to check that the account is yours. We never post.</li>
        <li>X will also say we can read posts, because it asks for that with every sign-in. We don't read them, and we give the access back straight away.</li>
      </ul>`;
}

const signOut = (profile: CreatorProfile, label: string, style: string) =>
  `<form method="post" action="/auth/sign-out?creator=${encodeURIComponent(profile.x)}"><button class="${style}" type="submit">${label}</button></form>`;

function renderForm(profile: CreatorProfile, state: FormState): string {
  const field = (error: string | undefined, id: string) => (error ? ` aria-invalid="true" aria-describedby="${id}-note ${id}-error"` : ` aria-describedby="${id}-note"`);
  const problem = (error: string | undefined, id: string) => (error ? `<p class="error" id="${id}-error">${escapeHtml(error)}</p>` : '');
  return `${
    state.saved
      ? `<p class="notice" role="status">Saved. <a href="${profilePath(profile)}?saved=${Date.now()}">See your page</a></p>`
      : ''
  }
      <form method="post" action="${editPath(profile)}">
        <label for="bio">About you</label>
        <p class="note" id="bio-note">${MIN_BIO} to ${MAX_BIO} characters. Your page will say that you wrote it. Leave it empty to use our text.</p>
        <textarea id="bio" name="bio" rows="5" maxlength="${MAX_BIO}"${field(state.bioError, 'bio')}>${escapeHtml(state.bio)}</textarea>
        ${problem(state.bioError, 'bio')}
        <label for="website">Your website</label>
        <p class="note" id="website-note">Leave it empty to show no link.</p>
        <input id="website" name="website" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" maxlength="200" value="${escapeHtml(state.website)}"${field(state.websiteError, 'website')} />
        ${problem(state.websiteError, 'website')}
        <button class="button" type="submit">Save</button>
      </form>
      <div class="after">
        <p>Your games, their notes and your rank are not edited here.</p>
        ${signOut(profile, 'Sign out', 'link')}
      </div>`;
}

function renderEditPageHtml(profile: CreatorProfile, body: string, notice = ''): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Edit ${escapeHtml(profile.name)}'s Page | CAPSLOCK</title>
  <meta name="robots" content="noindex" />
  <link rel="icon" type="image/png" href="/images/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    ${SHARED_BASE_CSS}
    ${CREATORS_CHROME_CSS}
    main { max-width: 560px; padding-top: 32px; overflow-wrap: anywhere; line-height: 1.55; }
    main a { color: var(--ink); text-underline-offset: 3px; }
    .back { display: inline-flex; align-items: center; min-height: 44px; color: var(--ink-secondary); font-size: 0.9rem; font-weight: 600; }
    h1 { margin: 8px 0 12px; font-size: clamp(1.8rem, 5vw, 2.4rem); line-height: 1.1; letter-spacing: -0.03em; text-wrap: balance; }
    .lead { margin: 0 0 20px; color: var(--ink-secondary); font-size: 1.05rem; }
    .lead strong { color: var(--ink); }
    main .button {
      display: inline-flex; align-items: center; gap: 9px; min-height: 46px; padding: 0 20px; border: 0; border-radius: 999px; cursor: pointer;
      background: var(--accent); color: var(--accent-ink); font: inherit; font-size: 0.95rem; font-weight: 700; text-decoration: none;
      transition: transform 160ms var(--ease-out), background-color 150ms ease;
    }
    main .button:active { transform: scale(0.97); }
    .promises { margin: 28px 0 0; padding-left: 18px; color: var(--ink-secondary); font-size: 0.9rem; }
    .promises li + li { margin-top: 6px; }
    .notice { margin: 0 0 24px; padding: 12px 16px; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface); }
    label { display: block; margin-top: 24px; font-weight: 600; }
    .note { margin: 2px 0 8px; color: var(--ink-secondary); font-size: 0.88rem; }
    textarea, input {
      display: block; width: 100%; padding: 12px 14px; border: 1px solid var(--border-strong); border-radius: 10px;
      background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; line-height: 1.5; resize: vertical;
    }
    [aria-invalid] { border-color: #f87171; }
    .error { margin: 8px 0 0; color: #fca5a5; font-size: 0.9rem; }
    form > .button { margin-top: 28px; }
    .after { margin-top: 32px; padding-top: 20px; border-top: 1px solid var(--border); color: var(--ink-secondary); font-size: 0.9rem; }
    .after p { margin: 0 0 4px; }
    .link { min-height: 44px; padding: 0; border: 0; background: none; color: var(--ink); font: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    @media (hover: hover) and (pointer: fine) { main .button:hover { background: #6ee79a; } main a:not(.button):hover, .link:hover { color: var(--accent); } }
    @media (prefers-reduced-motion: reduce) { main .button:active { transform: none; } }
  </style>
</head>
<body>
  <div class="page-shell">
    ${renderCreatorsTopbar('true')}
    <main>
      <a class="back" href="${profilePath(profile)}">Back to ${escapeHtml(profile.name)}</a>
      <h1>Edit your page</h1>
      ${notice ? `<p class="notice" role="alert">${escapeHtml(notice)}</p>` : ''}
      ${body}
    </main>
  </div>
</body>
</html>`;
}

function page(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
      // Nobody can put this form inside their own page and trick a creator into pressing Save.
      'content-security-policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'referrer-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
    },
  });
}

/** /creators/<handle>/edit. Null means the page does not exist, or editing is not set up. */
export async function handleCreatorEdit(request: Request, env: CreatorAuthEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const match = /^\/creators\/([^/]+)\/edit$/.exec(url.pathname);
  const profile = match && findProfile(match[1]);
  if (!profile || !editingIsOpen(env) || (request.method !== 'GET' && request.method !== 'POST')) return null;
  const db = env.REGISTRY_DB!;
  const isPost = request.method === 'POST';
  if (isPost && !isOwnForm(request, url.origin)) return new Response('Forbidden', { status: 403 });

  const session = await readSession(request, db);
  if (!session) {
    const problem = url.searchParams.get('problem') ?? '';
    const notice = isPost
      ? 'You were signed out, so nothing was saved. Sign in and try again.'
      : Object.hasOwn(PROBLEMS, problem)
        ? PROBLEMS[problem as SignInProblem]
        : '';
    return page(renderEditPageHtml(profile, renderSignIn(profile), notice), isPost ? 401 : 200);
  }

  const wrongAccount = (text: string) =>
    page(renderEditPageHtml(profile, `<p class="lead">${text}</p>${signOut(profile, 'Use another account', 'button')}`), 403);
  if (session.handle.toLowerCase() !== profile.x.toLowerCase()) {
    return wrongAccount(
      `You are signed in as <strong>@${escapeHtml(session.handle)}</strong>, but this page belongs to <strong>@${escapeHtml(profile.x)}</strong>.`
    );
  }
  const taken = 'Another X account with this handle edited this page before, so it is locked.';
  if (!(await isPageOwner(db, profile.x, session.xId))) return wrongAccount(taken);

  if (!isPost) {
    const shown = withEdits(profile, await loadEdits(db));
    return page(
      renderEditPageHtml(
        profile,
        renderForm(profile, { bio: shown.summary, website: shown.site ?? '', saved: url.searchParams.has('saved') })
      )
    );
  }

  const text = Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES ? null : await request.text();
  if (text === null || text.length > MAX_BODY_BYTES) return new Response('Too large', { status: 413 });
  const form = new URLSearchParams(text);
  const typed = { bio: form.get('bio') ?? '', website: form.get('website') ?? '' };
  // Our own text sent back unchanged is still ours, so it does not become "written by" the creator.
  const keepsOurs = !typed.bio.trim() || typed.bio.trim() === profile.summary;
  const bio = keepsOurs ? null : checkBio(typed.bio);
  const website = checkWebsite(typed.website);
  if ((bio && !bio.ok) || !website.ok) {
    const state = { ...typed, bioError: bio && !bio.ok ? bio.error : undefined, websiteError: website.ok ? undefined : website.error };
    return page(renderEditPageHtml(profile, renderForm(profile, state)), 422);
  }
  const site = website.value === (profile.site ?? '') ? null : website.value;
  if (!(await saveEdit(db, profile.x, session.xId, bio && bio.value, site))) return wrongAccount(taken);
  return new Response(null, { status: 303, headers: { location: `${editPath(profile)}?saved`, 'cache-control': 'no-store' } });
}
