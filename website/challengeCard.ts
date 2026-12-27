import { Resvg, initWasm } from '@resvg/resvg-wasm';
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';
import plexBold from './assets/fonts/IBMPlexSans-Bold.ttf';
import plexMedium from './assets/fonts/IBMPlexSans-Medium.ttf';
import { SHOWCASE_POOL } from './src/data/homeShowcase';
import { formatAmount, type Challenge } from './challenges';

const COVER_TIMEOUT_MS = 2500;
const MAX_COVER_BYTES = 1_500_000;
const SELF_HOSTED = new Set(SHOWCASE_POOL.map((g) => g.slug));

let wasmReady: Promise<void> | null = null;

function xml(input: string): string {
  return input.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function clip(input: string, max: number): string {
  return input.length > max ? `${input.slice(0, max - 1).trimEnd()}…` : input;
}

function imageType(b: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return null;
}

/** The renderer reads JPEG and PNG only. Anything else falls back to the plain card. */
async function loadCover(
  slug: string,
  thumbnailUrl: string | null,
  origin: string,
  assets: { fetch(request: Request): Promise<Response> }
): Promise<string | null> {
  try {
    const res = SELF_HOSTED.has(slug)
      ? await assets.fetch(new Request(`${origin}/images/covers/cards/${slug}.jpg`))
      : thumbnailUrl
        ? await fetch(thumbnailUrl, { signal: AbortSignal.timeout(COVER_TIMEOUT_MS) })
        : null;
    if (!res?.ok || Number(res.headers.get('content-length') ?? 0) > MAX_COVER_BYTES) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const type = bytes.length <= MAX_COVER_BYTES ? imageType(bytes) : null;
    if (!type) return null;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

export async function renderChallengeCard(
  challenge: Challenge,
  game: { slug: string; title: string; thumbnailUrl: string | null },
  origin: string,
  assets: { fetch(request: Request): Promise<Response> }
): Promise<Uint8Array<ArrayBuffer>> {
  wasmReady ??= initWasm(resvgWasm).catch((err) => {
    wasmReady = null;
    throw err;
  });
  const [cover] = await Promise.all([loadCover(game.slug, game.thumbnailUrl, origin, assets), wasmReady]);

  const amount = formatAmount(challenge.kind, challenge.value);
  const amountSize = amount.length <= 7 ? 148 : amount.length <= 10 ? 116 : amount.length <= 13 ? 92 : 76;
  const handleSize = challenge.handle.length <= 14 ? 36 : 30;
  const ctaWidth = challenge.kind === 'time' ? 258 : 274;
  const cta = challenge.kind === 'time' ? 'Beat this time' : 'Beat this score';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0b0d10"/><stop offset="0.36" stop-color="#0b0d10" stop-opacity="0.86"/>
      <stop offset="0.75" stop-color="#0b0d10" stop-opacity="0.12"/><stop offset="1" stop-color="#0b0d10" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.86" cy="0.4" r="0.6">
      <stop offset="0" stop-color="#4ade80" stop-opacity="0.3"/><stop offset="1" stop-color="#4ade80" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#0b0d10"/>
  ${
    cover
      ? `<image x="440" y="0" width="760" height="630" preserveAspectRatio="xMidYMid slice" xlink:href="${cover}"/><rect x="439" width="761" height="630" fill="url(#fade)"/>`
      : '<rect width="1200" height="630" fill="url(#glow)"/>'
  }
  <g font-family="IBM Plex Sans">
    <rect x="64" y="56" width="48" height="48" rx="13" fill="#1d222a" stroke="#39414d"/>
    <path d="M88 69 76 82h6v8h12v-8h6z" fill="#4ade80"/>
    <text x="128" y="90" font-size="28" font-weight="700" fill="#f4f6f8">CAPSLOCK</text>
    <text x="64" y="252" font-size="42" font-weight="500" fill="#c3cad4">${xml(clip(game.title, 30))}</text>
    <text x="${64 - Math.round(amountSize * 0.05)}" y="${262 + Math.round(amountSize * 0.86)}" font-size="${amountSize}" font-weight="700" letter-spacing="${(-amountSize * 0.03).toFixed(1)}" fill="#ffffff">${xml(amount)}</text>
    <text x="64" y="${262 + Math.round(amountSize * 0.86) + 64}" font-size="${handleSize}" font-weight="500" fill="#c3cad4">by <tspan font-weight="700" fill="#f4f6f8">@${xml(challenge.handle)}</tspan></text>
    <rect x="64" y="506" width="${ctaWidth}" height="64" rx="32" fill="#4ade80"/>
    <text x="${64 + ctaWidth / 2}" y="549" text-anchor="middle" font-size="30" font-weight="700" fill="#04190c">${cta}</text>
  </g>
</svg>`;

  const renderer = new Resvg(svg, {
    font: {
      fontBuffers: [new Uint8Array(plexBold), new Uint8Array(plexMedium)],
      defaultFontFamily: 'IBM Plex Sans',
    },
  });
  const image = renderer.render();
  try {
    return new Uint8Array(image.asPng());
  } finally {
    image.free();
    renderer.free();
  }
}
