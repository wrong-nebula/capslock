interface R2ObjectBodyLike {
  body: ReadableStream | null;
  size: number;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
}

interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<Omit<R2ObjectBodyLike, 'body'> | null>;
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DOWNLOADS?: R2BucketLike;
  INVITE_SECRET?: string;
}

const RELEASE_VERSION = '0.2.0';
const MACOS_ZIP_NAME = `Capslock-${RELEASE_VERSION}-arm64.zip`;
const MACOS_DMG_NAME = `Capslock-${RELEASE_VERSION}-arm64.dmg`;

function contentTypeForDownload(name: string): string {
  if (name.endsWith('.dmg')) return 'application/x-apple-diskimage';
  if (name.endsWith('.zip')) return 'application/zip';
  if (name.endsWith('.tar.gz') || name.endsWith('.tgz')) return 'application/gzip';
  if (name.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function buildInstallScript(origin: string): string {
  return `#!/bin/sh
set -eu

VERSION="${RELEASE_VERSION}"
ORIGIN="${origin}"
ZIP_NAME="${MACOS_ZIP_NAME}"
DOWNLOAD_URL="$ORIGIN/downloads/$ZIP_NAME"
CHECKSUM_URL="$ORIGIN/downloads/SHA256SUMS.txt"

OS="$(uname -s)"
ARCH="$(uname -m)"

if [ "$OS" != "Darwin" ]; then
  echo "CAPSLOCK desktop app currently targets macOS 15+ (Apple Silicon)."
  echo "Detected: $OS ($ARCH). Linux & Windows builds are coming soon."
  exit 1
fi

if [ "$ARCH" != "arm64" ]; then
  echo "CAPSLOCK requires Apple Silicon (arm64). Detected: $ARCH."
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Downloading CAPSLOCK v$VERSION for macOS (Apple Silicon)..."
curl -fSL --progress-bar "$DOWNLOAD_URL" -o "$TMP_DIR/$ZIP_NAME"

if curl -fsSL "$CHECKSUM_URL" -o "$TMP_DIR/SHA256SUMS.txt" 2>/dev/null; then
  EXPECTED="$(grep "  $ZIP_NAME\$" "$TMP_DIR/SHA256SUMS.txt" | awk '{print $1}')"
  if [ -n "$EXPECTED" ]; then
    ACTUAL="$(shasum -a 256 "$TMP_DIR/$ZIP_NAME" | awk '{print $1}')"
    if [ "$EXPECTED" != "$ACTUAL" ]; then
      echo "Checksum mismatch! Expected $EXPECTED, got $ACTUAL."
      exit 1
    fi
    echo "Verified SHA-256: $ACTUAL"
  fi
fi

echo "Extracting Capslock.app..."
ditto -xk "$TMP_DIR/$ZIP_NAME" "$TMP_DIR/unpacked"

TARGET_DIR="/Applications"
if [ ! -w "$TARGET_DIR" ]; then
  TARGET_DIR="$HOME/Applications"
  mkdir -p "$TARGET_DIR"
fi

rm -rf "$TARGET_DIR/Capslock.app"
cp -R "$TMP_DIR/unpacked/Capslock.app" "$TARGET_DIR/Capslock.app"
xattr -cr "$TARGET_DIR/Capslock.app" 2>/dev/null || true

echo ""
echo "CAPSLOCK v$VERSION installed to $TARGET_DIR/Capslock.app"
echo "Launch with: open \"$TARGET_DIR/Capslock.app\""
`;
}

const DEFAULT_SECRET = 'capslock-early-access-hmac-v1-capslock.run';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function makeInviteCode(secret: string, seed: string, slot: number): Promise<string> {
  const cleanSeed = seed.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'player';
  const payload = `${cleanSeed}-${slot}`;
  const sig = (await hmacHex(secret, payload)).slice(0, 8);
  return `${cleanSeed}-${slot}-${sig}`;
}

async function verifyInviteCode(secret: string, rawCode: string): Promise<{ valid: boolean; inviter: string }> {
  const cleaned = rawCode.trim().toLowerCase();
  const match = /^([a-z0-9]{1,12})-([1-3])-([0-9a-f]{8})$/.exec(cleaned);
  if (!match) return { valid: false, inviter: '' };
  const [, inviter, slot, sig] = match;
  const expected = (await hmacHex(secret, `${inviter}-${slot}`)).slice(0, 8);
  if (expected.length !== sig.length) return { valid: false, inviter: '' };
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  }
  return { valid: diff === 0, inviter };
}

function parseXStatusURL(raw: string): { normalizedUrl: string; handle: string; statusId: string } | null {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'x.com' && host !== 'twitter.com' && host !== 'mobile.twitter.com') {
      return null;
    }
    const m = /^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{10,22})/.exec(u.pathname);
    if (!m) return null;
    const [, handle, statusId] = m;
    return {
      normalizedUrl: `https://x.com/${handle}/status/${statusId}`,
      handle,
      statusId,
    };
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const secret = env.INVITE_SECRET || DEFAULT_SECRET;

    if (url.pathname === '/api/health') {
      return json({
        ok: true,
        service: 'capslock-web',
        protocol: 'capslock/0.1',
        release: RELEASE_VERSION,
        downloads: {
          macosDmg: `/downloads/${MACOS_DMG_NAME}`,
          macosZip: `/downloads/${MACOS_ZIP_NAME}`,
          installScript: '/install.sh',
        },
      });
    }

    if (url.pathname === '/install.sh' && (request.method === 'GET' || request.method === 'HEAD')) {
      const script = buildInstallScript(url.origin);
      return new Response(request.method === 'HEAD' ? null : script, {
        status: 200,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=300',
          'x-content-type-options': 'nosniff',
        },
      });
    }

    if (url.pathname.startsWith('/downloads/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const filename = decodeURIComponent(url.pathname.slice('/downloads/'.length));
      if (!/^[A-Za-z0-9._-]+$/.test(filename)) {
        return json({ ok: false, error: 'Invalid filename.' }, 400);
      }
      if (!env.DOWNLOADS) {
        return json({ ok: false, error: 'Downloads bucket not configured.' }, 503);
      }
      const obj = request.method === 'HEAD' ? await env.DOWNLOADS.head(filename) : await env.DOWNLOADS.get(filename);
      if (!obj) {
        return json({ ok: false, error: `File not found: ${filename}` }, 404);
      }
      const headers = new Headers({
        'content-type': obj.httpMetadata?.contentType || contentTypeForDownload(filename),
        'content-length': String(obj.size),
        etag: obj.httpEtag,
        'cache-control': filename === 'SHA256SUMS.txt' ? 'public, max-age=300' : 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
      });
      if (!filename.endsWith('.txt')) {
        headers.set('content-disposition', `attachment; filename="${filename}"`);
      }
      const body = request.method === 'HEAD' ? null : (obj as R2ObjectBodyLike).body;
      return new Response(body, { status: 200, headers });
    }

    if (url.pathname === '/api/unlock/verify-x' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { postUrl?: string };
        const parsed = parseXStatusURL(body.postUrl ?? '');
        if (!parsed) {
          return json(
            {
              ok: false,
              error: 'Paste a valid public X post link like https://x.com/yourhandle/status/1234567890',
            },
            400
          );
        }

        // Verify post publicly via X's free oEmbed endpoint (zero OAuth / zero paid API key)
        const oembedUrl = `https://publish.twitter.com/oembed?omit_script=true&url=${encodeURIComponent(parsed.normalizedUrl)}`;
        const oembedResp = await fetch(oembedUrl, {
          headers: { 'user-agent': 'CAPSLOCK-EarlyAccess/1.0 (+https://capslock.run)' },
        });

        if (!oembedResp.ok) {
          return json(
            {
              ok: false,
              error: 'Could not verify that post yet. Make sure the post is public and try again.',
            },
            422
          );
        }

        const oembed = (await oembedResp.json()) as { html?: string; author_name?: string; author_url?: string };
        const htmlLower = (oembed.html ?? '').toLowerCase();
        const mentionsCapslock =
          htmlLower.includes('capslock.run') ||
          htmlLower.includes('capslock') ||
          htmlLower.includes('t.co/');

        if (!mentionsCapslock) {
          return json(
            {
              ok: false,
              error: 'Your X post needs to mention CAPSLOCK or link capslock.run.',
            },
            422
          );
        }

        const hashHex = await hmacHex(secret, parsed.statusId);
        const memberNum = 210 + (parseInt(hashHex.slice(0, 4), 16) % 780);
        const passNumber = `#${String(memberNum).padStart(4, '0')}`;
        const invites = await Promise.all([
          makeInviteCode(secret, parsed.handle, 1),
          makeInviteCode(secret, parsed.handle, 2),
          makeInviteCode(secret, parsed.handle, 3),
        ]);

        console.log(
          JSON.stringify({
            event: 'early_access_unlocked_x',
            handle: parsed.handle,
            passNumber,
          })
        );

        return json({
          ok: true,
          method: 'x-post',
          handle: `@${parsed.handle}`,
          passNumber,
          invites: invites.map((code) => `https://capslock.run/i/${code}`),
        });
      } catch (err) {
        console.error(JSON.stringify({ event: 'verify_x_error', message: String(err) }));
        return json({ ok: false, error: 'Verification failed. Please try again.' }, 500);
      }
    }

    if (url.pathname === '/api/unlock/verify-invite' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { code?: string };
        let raw = (body.code ?? '').trim();
        if (raw.includes('/i/')) {
          raw = raw.split('/i/').pop()?.split(/[?#]/)[0] ?? raw;
        }
        const check = await verifyInviteCode(secret, raw);
        if (!check.valid) {
          return json({ ok: false, error: 'Invalid invite code. Check the link from your friend or share on X to unlock.' }, 400);
        }
        const hashHex = await hmacHex(secret, raw);
        const memberNum = 210 + (parseInt(hashHex.slice(0, 4), 16) % 780);
        const passNumber = `#${String(memberNum).padStart(4, '0')}`;
        const invites = await Promise.all([
          makeInviteCode(secret, `${check.inviter}f`, 1),
          makeInviteCode(secret, `${check.inviter}f`, 2),
          makeInviteCode(secret, `${check.inviter}f`, 3),
        ]);

        console.log(
          JSON.stringify({
            event: 'early_access_unlocked_invite',
            inviter: check.inviter,
            passNumber,
          })
        );

        return json({
          ok: true,
          method: 'invite',
          handle: `Invited by @${check.inviter}`,
          passNumber,
          invites: invites.map((code) => `https://capslock.run/i/${code}`),
        });
      } catch {
        return json({ ok: false, error: 'Could not check invite code.' }, 400);
      }
    }

    if (url.pathname === '/api/waitlist' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { email?: string };
        const email = (body.email ?? '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
          return json({ ok: false, error: 'Enter a valid email address.' }, 400);
        }
        console.log(JSON.stringify({ event: 'waitlist_joined', domain: email.split('@')[1] }));
        return json({ ok: true, message: 'Added to the CAPSLOCK waitlist.' });
      } catch {
        return json({ ok: false, error: 'Invalid request.' }, 400);
      }
    }

    // Handle invite links `/i/:code` by redirecting cleanly into the SPA with ?invite=<code>
    if (url.pathname.startsWith('/i/')) {
      const code = url.pathname.slice(3).replace(/\/+$/, '');
      if (code) {
        return Response.redirect(`${url.origin}/?invite=${encodeURIComponent(code)}`, 302);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
