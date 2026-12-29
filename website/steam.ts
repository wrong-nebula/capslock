/**
 * Sign in with Steam for the CAPSLOCK app.
 *
 * Steam confirms who the player is (OpenID 2.0) and we hand the app a signed pass.
 * The Steam key stays on this server. Nothing about the player is written to our
 * database; replies from Steam are only reused for a few minutes.
 *
 * The app proves it started the sign-in by keeping a secret and sending only its
 * hash, so a sign-in link opened by someone else cannot be redeemed.
 */

export interface SteamEnv {
  STEAM_WEB_API_KEY?: string;
}

const STEAM_LOGIN = 'https://steamcommunity.com/openid/login';
const STEAM_API = 'https://api.steampowered.com';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const CLAIMED_ID = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/;
const SIGNED_FIELDS = ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce'];
const CODE_TTL_MS = 5 * 60_000;
const PASS_TTL_MS = 90 * 24 * 60 * 60_000;
const REUSE_SECONDS = 300;

type TokenKind = 'code' | 'pass';
interface TokenBody {
  kind: TokenKind;
  sid: string;
  exp: number;
  challenge?: string;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** The signing key is derived from the Steam key, so there is one secret to set and replacing it ends every sign-in. */
async function signingKey(apiKey: string): Promise<CryptoKey> {
  const seed = await crypto.subtle.digest('SHA-256', encoder.encode(`capslock-steam-pass-v1:${apiKey}`));
  return crypto.subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function createToken(apiKey: string, body: TokenBody): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(body)));
  const sig = await crypto.subtle.sign('HMAC', await signingKey(apiKey), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function readToken(apiKey: string, token: string, kind: TokenKind): Promise<TokenBody | null> {
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined || token.length > 1024) return null;
  try {
    const valid = await crypto.subtle.verify('HMAC', await signingKey(apiKey), fromBase64Url(sig), encoder.encode(payload));
    if (!valid) return null;
    const body = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as TokenBody;
    return body.kind === kind && body.exp > Date.now() ? body : null;
  } catch {
    return null;
  }
}

function publicOrigin(url: URL): string {
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return local ? url.origin : `https://${url.host}`;
}

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

function shell(title: string, body: string, options: { status?: number; script?: string; wide?: boolean } = {}): Response {
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  ${options.wide ? '' : '<meta name="robots" content="noindex">'}
  <title>${title} | CAPSLOCK</title>
  <style nonce="${nonce}">
    * { box-sizing: border-box; }
    html { background: #0b0d10; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: ${options.wide ? 'start' : 'center'} center; padding: ${options.wide ? '64px 24px' : '24px'};
      color: #f4f6f8; font: 16px/1.6 "IBM Plex Sans", -apple-system, BlinkMacSystemFont, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
    main { width: 100%; max-width: ${options.wide ? '640px' : '400px'}; }
    h1 { margin: 0 0 8px; font-size: ${options.wide ? '34px' : '26px'}; line-height: 1.2; letter-spacing: -0.02em; text-wrap: balance; }
    h2 { margin: 36px 0 6px; font-size: 18px; }
    p, li { margin: 0 0 12px; color: #a4aebc; text-wrap: pretty; }
    ul { margin: 0; padding-left: 20px; }
    a { color: #f4f6f8; text-underline-offset: 3px; }
    .cta { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; margin-top: 12px; padding: 0 22px; border-radius: 999px;
      background: #4ade80; color: #04190c; font-weight: 600; text-decoration: none; transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1); }
    .cta:active { transform: scale(0.97); }
    .small { margin-top: 24px; font-size: 13px; color: #8c97a6; }
    a:focus-visible { outline: 2px solid #4ade80; outline-offset: 3px; border-radius: 6px; }
    .cta:focus-visible { border-radius: 999px; }
    @media (prefers-reduced-motion: reduce) { .cta { transition: none; } }
  </style>
</head>
<body><main>${body}</main>${options.script ? `<script nonce="${nonce}">${options.script}</script>` : ''}</body>
</html>`;
  return new Response(html, {
    status: options.status ?? 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // no-transform stops Cloudflare adding its analytics script to these pages.
      'cache-control': options.wide ? 'public, max-age=300, no-transform' : 'no-store, no-transform',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

const messagePage = (title: string, text: string, status = 400): Response =>
  shell(title, `<h1>${title}</h1><p>${text}</p>`, { status });

const notReadyPage = (): Response =>
  messagePage('Steam sign-in is not ready yet', 'You can still play every Steam game installed on this computer from the CAPSLOCK app.', 503);

function startSignIn(url: URL): Response {
  const challenge = url.searchParams.get('challenge') ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    return messagePage('Start from the CAPSLOCK app', 'Open CAPSLOCK, go to Connect accounts, and choose Sign in with Steam.');
  }
  const origin = publicOrigin(url);
  const login = new URL(STEAM_LOGIN);
  login.search = new URLSearchParams({
    'openid.ns': OPENID_NS,
    'openid.mode': 'checkid_setup',
    'openid.return_to': `${origin}/api/v1/steam/return?challenge=${challenge}`,
    'openid.realm': origin,
    'openid.identity': `${OPENID_NS}/identifier_select`,
    'openid.claimed_id': `${OPENID_NS}/identifier_select`,
  }).toString();
  return new Response(null, { status: 302, headers: { location: login.toString(), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

/** Returns the player's Steam ID only if Steam itself confirms this exact reply was meant for us. */
export async function verifySteamReply(url: URL, challenge: string): Promise<string | null> {
  const q = url.searchParams;
  const claimed = CLAIMED_ID.exec(q.get('openid.claimed_id') ?? '');
  const signed = (q.get('openid.signed') ?? '').split(',');
  if (
    !claimed ||
    q.get('openid.ns') !== OPENID_NS ||
    q.get('openid.mode') !== 'id_res' ||
    q.get('openid.op_endpoint') !== STEAM_LOGIN ||
    q.get('openid.identity') !== q.get('openid.claimed_id') ||
    q.get('openid.return_to') !== `${publicOrigin(url)}/api/v1/steam/return?challenge=${challenge}` ||
    !SIGNED_FIELDS.every((f) => signed.includes(f))
  ) {
    return null;
  }
  const form = new URLSearchParams();
  for (const [key, value] of q) {
    if (!key.startsWith('openid.')) continue;
    if (form.has(key)) return null;
    form.set(key, value);
  }
  form.set('openid.mode', 'check_authentication');
  const resp = await fetch(STEAM_LOGIN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) return null;
  return /^is_valid:true$/m.test(await resp.text()) ? claimed[1] : null;
}

async function finishSignIn(url: URL, apiKey: string): Promise<Response> {
  const challenge = url.searchParams.get('challenge') ?? '';
  if (url.searchParams.get('openid.mode') === 'cancel') {
    return messagePage('Sign-in cancelled', 'Nothing was connected. You can close this tab.', 200);
  }
  const steamId = await verifySteamReply(url, challenge).catch(() => null);
  if (!steamId) {
    return messagePage('That sign-in did not work', 'Steam did not confirm it. Go back to CAPSLOCK and choose Sign in with Steam again.');
  }
  const code = await createToken(apiKey, { kind: 'code', sid: steamId, exp: Date.now() + CODE_TTL_MS, challenge });
  const link = `capslock://steam?code=${code}`;
  return shell(
    'Signed in with Steam',
    `<h1>You are signed in</h1><p>Your browser may ask to open CAPSLOCK. Allow it to finish.</p>
     <a class="cta" href="${link}">Open CAPSLOCK</a>
     <p class="small">CAPSLOCK is not affiliated with Valve or Steam. <a href="/privacy">How we handle your Steam data</a></p>`,
    { script: `location.href=${JSON.stringify(link)};` }
  );
}

async function exchangeCode(request: Request, apiKey: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { code?: unknown; verifier?: unknown } | null;
  if (typeof body?.code !== 'string' || typeof body.verifier !== 'string' || body.verifier.length > 200) {
    return reply({ ok: false, error: 'bad_request' }, 400);
  }
  const code = await readToken(apiKey, body.code, 'code');
  const digest = toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(body.verifier))));
  if (!code || code.challenge !== digest) return reply({ ok: false, error: 'invalid_code' }, 401);

  const exp = Date.now() + PASS_TTL_MS;
  const token = await createToken(apiKey, { kind: 'pass', sid: code.sid, exp });
  const profile = (await fetchPlayers(apiKey, [code.sid]).catch(() => []))[0];
  return reply({ ok: true, token, expiresAt: exp, steamId: code.sid, name: profile?.name ?? 'Steam player', avatarUrl: profile?.avatarUrl ?? null });
}

class SteamError extends Error {
  constructor(readonly status: number) {
    super(`steam ${status}`);
  }
}

async function callSteam<T>(apiKey: string, path: string, params: Record<string, string>): Promise<T> {
  const target = new URL(`${STEAM_API}/${path}`);
  target.search = new URLSearchParams({ ...params, key: apiKey, format: 'json' }).toString();
  const resp = await fetch(target, { signal: AbortSignal.timeout(15_000) });
  if (!resp.ok) throw new SteamError(resp.status);
  return (await resp.json()) as T;
}

async function fetchLibrary(apiKey: string, steamId: string) {
  const data = await callSteam<{
    response?: { games?: { appid: number; name?: string; playtime_forever?: number; rtime_last_played?: number }[]; game_count?: number };
  }>(apiKey, 'IPlayerService/GetOwnedGames/v1/', { steamid: steamId, include_appinfo: '1', include_played_free_games: '1' });
  // Steam leaves the count out altogether when the player's game details are private.
  const visible = data.response?.game_count !== undefined;
  const games = (data.response?.games ?? [])
    .filter((g) => Number.isInteger(g.appid) && g.name)
    .map((g) => ({ appId: g.appid, name: g.name as string, minutes: g.playtime_forever ?? 0, lastPlayed: g.rtime_last_played ?? 0 }));
  return { ok: true, visible, games };
}

async function fetchPlayers(apiKey: string, steamIds: string[]) {
  const data = await callSteam<{
    response?: { players?: { steamid: string; personaname: string; avatarmedium?: string; personastate?: number; gameextrainfo?: string; gameid?: string }[] };
  }>(apiKey, 'ISteamUser/GetPlayerSummaries/v2/', { steamids: steamIds.join(',') });
  return (data.response?.players ?? []).map((p) => ({
    steamId: p.steamid,
    name: p.personaname,
    avatarUrl: p.avatarmedium ?? null,
    online: (p.personastate ?? 0) > 0,
    gameName: p.gameextrainfo ?? null,
    gameId: p.gameid ?? null,
  }));
}

async function fetchFriends(apiKey: string, steamId: string) {
  try {
    const data = await callSteam<{ friendslist?: { friends?: { steamid: string }[] } }>(apiKey, 'ISteamUser/GetFriendList/v1/', {
      steamid: steamId,
      relationship: 'friend',
    });
    const ids = (data.friendslist?.friends ?? []).map((f) => f.steamid).slice(0, 300);
    const groups: string[][] = [];
    for (let i = 0; i < ids.length; i += 100) groups.push(ids.slice(i, i + 100));
    const friends = (await Promise.all(groups.map((g) => fetchPlayers(apiKey, g)))).flat();
    return { ok: true, visible: true, friends };
  } catch (e) {
    // Steam answers 401 for a private friend list.
    if (e instanceof SteamError && e.status === 401) return { ok: true, visible: false, friends: [] };
    throw e;
  }
}

async function readForPlayer(
  request: Request,
  apiKey: string,
  what: 'library' | 'friends',
  load: (apiKey: string, steamId: string) => Promise<unknown>
): Promise<Response> {
  const bearer = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const pass = bearer ? await readToken(apiKey, bearer, 'pass') : null;
  if (!pass) return reply({ ok: false, error: 'signed_out' }, 401);

  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = `https://steam.capslock.internal/${what}/${pass.sid}`;
  const kept = await store?.match(cacheKey);
  if (kept) return reply(await kept.json());
  try {
    const data = await load(apiKey, pass.sid);
    await store?.put(
      cacheKey,
      new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${REUSE_SECONDS}` } })
    );
    return reply(data);
  } catch {
    return reply({ ok: false, error: 'steam_unavailable' }, 502);
  }
}

function privacyPage(): Response {
  return shell(
    'Privacy',
    `<h1>Privacy</h1>
     <h2>What we count on the site</h2>
     <p>We count which games get played, for how long, how well they load, what people search for, which links to other platforms they click, how many finish a daily goal, and how many people download CAPSLOCK or share it on X. No names, emails, or IP addresses are stored. Turn on Do Not Track or Global Privacy Control in your browser and we count nothing.</p>
     <p>We can give a creator the totals for their own games: visits, plays, clicks and finished goals. They never see who visited.</p>
     <h2>Sign in with Steam</h2>
     <p>This is optional. You type your password on Steam's own site, so we never see it. Steam tells us your Steam ID, and we ask Steam for:</p>
     <ul>
       <li>your public name and picture</li>
       <li>the games you own, how long you played them and when you last did</li>
       <li>your friends' names, pictures and what they are playing</li>
     </ul>
     <p>We show this to you in the CAPSLOCK app and use it for nothing else. We do not sell it or share it.</p>
     <h2>Where your Steam data is kept</h2>
     <p>The app keeps your sign-in, game list and connected friends on your computer. Our server does not save them in a database. It reuses an answer from Steam for up to five minutes, then drops it.</p>
     <p>Choose Disconnect Steam in the app to remove the sign-in and game list from your computer. Steam only shares what your Steam privacy settings allow.</p>
     <p class="small">CAPSLOCK is not affiliated with Valve or Steam. <a href="/games">Back to the games</a></p>`,
    { wide: true }
  );
}

export async function handleSteamRoutes(request: Request, env: SteamEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const isRead = request.method === 'GET' || request.method === 'HEAD';
  if (path === '/privacy' && isRead) return privacyPage();
  if (!path.startsWith('/api/v1/steam/')) return null;

  const apiKey = env.STEAM_WEB_API_KEY?.trim();
  const isPage = path === '/api/v1/steam/signin' || path === '/api/v1/steam/return';
  if (!apiKey) return isPage ? notReadyPage() : reply({ ok: false, error: 'not_ready' }, 503);

  if (request.method === 'GET') {
    if (path === '/api/v1/steam/signin') return startSignIn(url);
    if (path === '/api/v1/steam/return') return finishSignIn(url, apiKey);
    if (path === '/api/v1/steam/library') return readForPlayer(request, apiKey, 'library', fetchLibrary);
    if (path === '/api/v1/steam/friends') return readForPlayer(request, apiKey, 'friends', fetchFriends);
  }
  if (request.method === 'POST' && path === '/api/v1/steam/exchange') return exchangeCode(request, apiKey);
  return reply({ ok: false, error: 'not_found' }, 404);
}
