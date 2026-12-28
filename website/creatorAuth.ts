import { findProfile, profilePath, type CreatorProfile } from './creatorProfiles';
import type { D1DatabaseLike } from './registry';

export interface CreatorAuthEnv {
  REGISTRY_DB?: D1DatabaseLike;
  /** From the X developer app. Without both, pages cannot be edited and the button is hidden. */
  X_CLIENT_ID?: string;
  X_CLIENT_SECRET?: string;
}

export interface CreatorSession {
  xId: string;
  handle: string;
}

export type SignInProblem = 'cancelled' | 'expired' | 'failed';

// The __Host- prefix keeps other subdomains from setting these cookies.
const LOGIN_COOKIE = '__Host-capslock-x-login';
const SESSION_COOKIE = '__Host-capslock-creator';
const LOGIN_SECONDS = 600;
const SESSION_SECONDS = 7 * 86_400;
const X_TIMEOUT_MS = 8_000;

export const editingIsOpen = (env: CreatorAuthEnv) => Boolean(env.REGISTRY_DB && env.X_CLIENT_ID && env.X_CLIENT_SECRET);
export const editPath = (profile: CreatorProfile) => `${profilePath(profile)}/edit`;
export const signInPath = (profile: CreatorProfile) => `/auth/x?creator=${encodeURIComponent(profile.x)}`;

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const randomToken = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
async function sha256(text: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

function readCookie(request: Request, name: string): string {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return '';
}
const cookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' });
  for (const value of cookies) headers.append('set-cookie', value);
  return new Response(null, { status: 303, headers });
}

async function askX(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(X_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`X answered ${res.status} for ${new URL(url).pathname}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Asks X who signed in, then gives the access back, because we never need it again. */
async function identify(env: CreatorAuthEnv, code: string, verifier: string, redirectUri: string): Promise<CreatorSession> {
  const headers = {
    authorization: `Basic ${btoa(`${encodeURIComponent(env.X_CLIENT_ID!)}:${encodeURIComponent(env.X_CLIENT_SECRET!)}`)}`,
    'content-type': 'application/x-www-form-urlencoded',
  };
  const granted = await askX('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers,
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri }),
  });
  const token = String(granted.access_token ?? '');
  if (!token) throw new Error('X sent no access token');
  try {
    const { data } = (await askX('https://api.x.com/2/users/me', { headers: { authorization: `Bearer ${token}` } })) as {
      data?: { id?: unknown; username?: unknown };
    };
    if (typeof data?.id !== 'string' || !data.id || typeof data.username !== 'string' || !data.username) {
      throw new Error('X did not say who signed in');
    }
    return { xId: data.id, handle: data.username };
  } finally {
    await askX('https://api.x.com/2/oauth2/revoke', { method: 'POST', headers, body: new URLSearchParams({ token }) }).catch(() => {});
  }
}

async function startSession(db: D1DatabaseLike, session: CreatorSession): Promise<string> {
  const token = randomToken();
  const now = Date.now();
  await db.prepare('DELETE FROM creator_sessions WHERE expires_at < ?').bind(now).run();
  await db
    .prepare('INSERT INTO creator_sessions (token_hash, x_id, x_handle, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), session.xId, session.handle, now + SESSION_SECONDS * 1000)
    .run();
  return token;
}

export async function readSession(request: Request, db: D1DatabaseLike): Promise<CreatorSession | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const row = await db
    .prepare('SELECT x_id, x_handle FROM creator_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(token), Date.now())
    .first<{ x_id: string; x_handle: string }>();
  return row && { xId: row.x_id, handle: row.x_handle };
}

/** Other sites cannot use a signed-in creator's browser to send our forms. */
export const isOwnForm = (request: Request, origin: string) => request.headers.get('origin') === origin;

export async function handleCreatorAuth(request: Request, env: CreatorAuthEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/auth/') || !editingIsOpen(env)) return null;
  const db = env.REGISTRY_DB!;
  const redirectUri = `${url.origin}/auth/x/callback`;

  if (url.pathname === '/auth/x' && request.method === 'GET') {
    // The page to return to comes from our own list, so this cannot send anyone to another site.
    const profile = findProfile(url.searchParams.get('creator') ?? '');
    if (!profile) return null;
    const state = randomToken();
    const verifier = randomToken();
    const to = new URL('https://x.com/i/oauth2/authorize');
    to.search = new URLSearchParams({
      response_type: 'code',
      client_id: env.X_CLIENT_ID!,
      redirect_uri: redirectUri,
      // X asks for both before it says who signed in.
      scope: 'users.read tweet.read',
      state,
      code_challenge: await sha256(verifier),
      code_challenge_method: 'S256',
    })
      .toString()
      .replace(/\+/g, '%20');
    return redirect(to.toString(), [cookie(LOGIN_COOKIE, `${state}.${verifier}.${profile.x}`, LOGIN_SECONDS)]);
  }

  if (url.pathname === '/auth/x/callback' && request.method === 'GET') {
    const [state, verifier, handle = ''] = readCookie(request, LOGIN_COOKIE).split('.');
    const profile = findProfile(handle);
    const done = cookie(LOGIN_COOKIE, '', 0);
    if (!profile) return redirect('/creators', [done]);
    const stop = (problem: SignInProblem) => redirect(`${editPath(profile)}?problem=${problem}`, [done]);
    if (!state || url.searchParams.get('state') !== state) return stop('expired');
    if (url.searchParams.get('error') === 'access_denied') return stop('cancelled');
    const code = url.searchParams.get('code');
    if (!code) return stop('failed');
    try {
      const token = await startSession(db, await identify(env, code, verifier, redirectUri));
      return redirect(editPath(profile), [done, cookie(SESSION_COOKIE, token, SESSION_SECONDS)]);
    } catch (err) {
      console.error(JSON.stringify({ event: 'x_sign_in_error', message: String(err) }));
      return stop('failed');
    }
  }

  if (url.pathname === '/auth/sign-out' && request.method === 'POST') {
    if (!isOwnForm(request, url.origin)) return new Response('Forbidden', { status: 403 });
    const token = readCookie(request, SESSION_COOKIE);
    if (token) await db.prepare('DELETE FROM creator_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    const profile = findProfile(url.searchParams.get('creator') ?? '');
    return redirect(profile ? editPath(profile) : '/creators', [cookie(SESSION_COOKIE, '', 0)]);
  }
  return null;
}
