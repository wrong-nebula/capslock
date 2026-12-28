// Google Search Console integration for capslock.run (mirrors clay.now/analytics search.ts)
// Uses RS256 service-account JWT against Google Webmasters v3 + URL Inspection API.

export type SearchDimension = 'query' | 'page' | 'country' | 'device' | 'date';

export interface SearchMetrics {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchRow extends SearchMetrics {
  label: string;
}

export interface SearchReport {
  startDate: string;
  endDate: string;
  totals: SearchMetrics | null;
  previous: { startDate: string; endDate: string; totals: SearchMetrics | null };
  newTerms: string[] | null;
  rows: Record<SearchDimension, SearchRow[] | null>;
}

export interface IndexReport {
  checked: number;
  pages: Array<{ path: string; indexed: boolean | null; reason?: string; crawl?: string }>;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SITE_DOMAIN = 'capslock.run';
const DOMAIN_PROPERTY = `sc-domain:${SITE_DOMAIN}`;
const URL_PREFIX_PROPERTY = `https://${SITE_DOMAIN}/`;
export const IMPORTANT_PATHS = [
  '/',
  '/games',
  '/creators',
  '/games/3d',
  '/games/multiplayer',
  '/games/racing',
  '/games/ai-made',
  '/play/low-sun',
  '/play/swingverse',
  '/play/earth-modded',
];

const encoder = new TextEncoder();
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const encodeJson = (value: unknown) => base64url(encoder.encode(JSON.stringify(value)));

function pacificDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function shiftDay(isoDay: string, deltaDays: number): string {
  const ms = Date.parse(`${isoDay}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function spanDays(startDate: string, endDate: string): number {
  return Math.max(
    1,
    Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000) + 1
  );
}

function earliestDay(today: string): string {
  // Google Search Console keeps ~16 months of data (~480 days)
  return shiftDay(today, -480);
}

function validDates(startDate: string, endDate: string, today: string): boolean {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(startDate) || !re.test(endDate)) return false;
  if (startDate > endDate) return false;
  if (endDate > today) return false;
  if (startDate < earliestDay(today)) return false;
  return true;
}

async function accessToken(email: string, pem: string, signal: AbortSignal): Promise<string> {
  const cleanPem = pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----|\s/g, '');
  const bytes = Uint8Array.from(atob(cleanPem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    bytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const iat = Math.floor(Date.now() / 1000);
  const message =
    encodeJson({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    encodeJson({
      iss: email,
      scope: 'https://www.googleapis.com/auth/webmasters.readonly',
      aud: TOKEN_URL,
      iat,
      exp: iat + 600,
    });
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(message));
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    redirect: 'manual',
    signal,
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: message + '.' + base64url(new Uint8Array(signature)),
    }),
  });
  if (!response.ok) throw Error('Google authentication failed');
  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) throw Error('Missing access token');
  return data.access_token;
}

type GoogleRow = SearchMetrics & { keys?: string[] };

function parseMetrics({ clicks, impressions, ctr, position }: GoogleRow): SearchMetrics {
  if (![clicks, impressions, ctr, position].every(Number.isFinite)) {
    throw Error('Invalid metrics');
  }
  return { clicks, impressions, ctr, position };
}

type Filter = { dimension: 'page' | 'query'; expression: string };
type Range = { startDate: string; endDate: string };

interface GoogleClient {
  property: string;
  post<T>(endpoint: string, body: unknown): Promise<T>;
}

let cachedProperty: string | null = null;

async function createGoogleClient(secret: string): Promise<GoogleClient> {
  const parsed = JSON.parse(secret) as { client_email?: string; private_key?: string; site_url?: string };
  if (!parsed.client_email || !parsed.private_key) {
    throw Error('Invalid Search Console service account JSON');
  }
  const signal = AbortSignal.timeout(15000);
  const token = await accessToken(parsed.client_email, parsed.private_key, signal);

  async function post<T>(endpoint: string, body: unknown): Promise<T> {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw Error(`Search Console HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }

  let property = parsed.site_url || cachedProperty || DOMAIN_PROPERTY;
  if (!parsed.site_url && !cachedProperty) {
    // Prefer sc-domain:capslock.run, fallback to https://capslock.run/ if only URL-prefix property is verified
    try {
      const checkUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(DOMAIN_PROPERTY)}`;
      const r = await fetch(checkUrl, {
        headers: { Authorization: 'Bearer ' + token },
        signal,
      });
      if (r.ok) {
        property = DOMAIN_PROPERTY;
      } else {
        const altUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(URL_PREFIX_PROPERTY)}`;
        const r2 = await fetch(altUrl, {
          headers: { Authorization: 'Bearer ' + token },
          signal,
        });
        if (r2.ok) property = URL_PREFIX_PROPERTY;
      }
      cachedProperty = property;
    } catch {
      property = DOMAIN_PROPERTY;
    }
  }

  return { property, post };
}

function queryEndpoint(property: string): string {
  return `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
}

async function runQuery(
  client: GoogleClient,
  range: Range,
  dimension?: SearchDimension,
  filter?: Filter,
  limit = 250
): Promise<GoogleRow[]> {
  const { rows = [] } = await client.post<{ rows?: GoogleRow[] }>(queryEndpoint(client.property), {
    ...range,
    type: 'web',
    dataState: 'all',
    dimensions: dimension ? [dimension] : [],
    rowLimit: !dimension ? 1 : dimension === 'date' ? 500 : limit,
    ...(filter && { dimensionFilterGroups: [{ filters: [{ ...filter, operator: 'equals' }] }] }),
  });
  return rows;
}

async function runBreakdown(
  client: GoogleClient,
  range: Range,
  dimension: SearchDimension,
  filter?: Filter,
  limit?: number
): Promise<SearchRow[] | null> {
  try {
    return (await runQuery(client, range, dimension, filter, limit)).map((row) => {
      const label = row.keys?.[0];
      if (!label || typeof label !== 'string') throw Error('Missing label');
      return { label, ...parseMetrics(row) };
    });
  } catch {
    return null;
  }
}

async function buildReport(client: GoogleClient, range: Range, today: string): Promise<SearchReport> {
  const prior = {
    startDate: shiftDay(range.startDate, -spanDays(range.startDate, range.endDate)),
    endDate: shiftDay(range.startDate, -1),
  };
  const compare = prior.startDate >= earliestDay(today);
  const baselineLimit = 25000;
  const [summary, terms, page, country, device, date, previous, oldTerms] = await Promise.all([
    runQuery(client, range).catch(() => []),
    runBreakdown(client, range, 'query'),
    runBreakdown(client, range, 'page'),
    runBreakdown(client, range, 'country'),
    runBreakdown(client, range, 'device'),
    runBreakdown(client, range, 'date'),
    compare
      ? runQuery(client, prior)
          .then((rows) => (rows[0] ? parseMetrics(rows[0]) : null))
          .catch(() => null)
      : null,
    compare ? runBreakdown(client, prior, 'query', undefined, baselineLimit) : null,
  ]);

  const seen = new Set(oldTerms?.map((r) => r.label));
  const newTerms =
    previous && terms && oldTerms?.length && oldTerms.length < baselineLimit
      ? terms.filter((r) => !seen.has(r.label)).map((r) => r.label)
      : null;

  return {
    ...range,
    totals: summary[0] ? parseMetrics(summary[0]) : null,
    previous: { ...prior, totals: previous },
    newTerms,
    rows: { query: terms, page, country, device, date },
  };
}

async function runInspect(client: GoogleClient): Promise<IndexReport> {
  const pages = await Promise.all(
    IMPORTANT_PATHS.map(async (path) => {
      try {
        const data = await client.post<{
          inspectionResult?: {
            indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string };
          };
        }>('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
          siteUrl: client.property,
          inspectionUrl: `https://${SITE_DOMAIN}${path}`,
          languageCode: 'en-US',
        });
        const status = data.inspectionResult?.indexStatusResult;
        if (!status) throw Error('No inspection');
        const indexed =
          status.verdict === 'PASS'
            ? true
            : status.verdict === 'FAIL' || status.verdict === 'NEUTRAL'
              ? false
              : null;
        return { path, indexed, reason: status.coverageState, crawl: status.lastCrawlTime };
      } catch {
        return { path, indexed: null };
      }
    })
  );
  return { checked: Date.now(), pages };
}

type CacheResult = SearchReport | IndexReport | { rows: SearchRow[] | null };
const cache = new Map<string, { until: number; result: CacheResult }>();

async function cached(key: string, load: () => Promise<CacheResult>): Promise<CacheResult> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.result;
  cache.delete(key);
  const result = await load();
  if (cache.size >= 48) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  const partial =
    'pages' in result
      ? result.pages.some((p) => p.indexed === null)
      : 'totals' in result
        ? Object.values(result.rows).includes(null)
        : result.rows === null;
  const ttl = partial ? 60_000 : (key === 'index' ? 360 : 30) * 60_000;
  cache.set(key, { until: now + ttl, result });
  return result;
}

export async function searchConsoleReport(
  secret: string,
  request: Request,
  params: URLSearchParams
): Promise<CacheResult | null> {
  if (request.method === 'GET' && params.get('index') === '1') {
    return cached('index', async () => runInspect(await createGoogleClient(secret)));
  }

  const today = pacificDay();
  const days = params.get('days');
  const custom = params.has('start') || params.has('end');
  const startDate = custom
    ? params.get('start') ?? ''
    : shiftDay(today, 1 - (days === '7' ? 7 : days === '90' ? 90 : 28));
  const endDate = custom ? params.get('end') ?? '' : today;
  if (!validDates(startDate, endDate, today)) return null;

  const range: Range = { startDate, endDate };
  const key = `${startDate}/${endDate}`;

  if (request.method === 'GET') {
    return cached(key, async () => buildReport(await createGoogleClient(secret), range, today));
  }

  // POST drill-down: exact filter for query -> pages or page -> queries
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const rawBody = await request.text();
  if (rawBody.length > 16384) return null;
  let body: Filter;
  try {
    body = JSON.parse(rawBody) as Filter;
  } catch {
    return null;
  }
  if (
    !body ||
    (body.dimension !== 'query' && body.dimension !== 'page') ||
    typeof body.expression !== 'string' ||
    !body.expression ||
    body.expression.length > 4096
  ) {
    return null;
  }
  const { dimension, expression } = body;
  return cached(JSON.stringify([key, dimension, expression]), async () => ({
    rows: await runBreakdown(
      await createGoogleClient(secret),
      range,
      dimension === 'query' ? 'page' : 'query',
      { dimension, expression }
    ),
  }));
}
