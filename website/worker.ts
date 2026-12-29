import {
  getHomepageSnapshot,
  handleRegistryRoutes,
  type D1DatabaseLike,
  type R2BucketRWLike,
} from './registry';
import type { WorkersAiLike } from './embeddings';
import { fillHomeRoot, renderHomeApp } from './homePage';
import { mentionsCapslock, readXPost } from './xPost';
import { sliceForRange } from './byteRange';
import { servePageAsset } from './pageAssets';
import { canonicalRedirect } from './canonicalHost';
import { handleSteamRoutes } from './steam';
import { handleAnalyticsRoutes, recordServerAnalyticsEvent, recordTrafficHit } from './analytics';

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
  BUILDS?: R2BucketRWLike;
  REGISTRY_DB?: D1DatabaseLike;
  AI?: WorkersAiLike;
  INVITE_SECRET?: string;
  ANALYTICS_ADMIN_GITHUB?: string;
  CAPSLOCK_SEARCH_CONSOLE?: string;
  CLAY_SEARCH_CONSOLE?: string;
  STEAM_WEB_API_KEY?: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

// The Mac app ships on its own schedule; Windows and Linux share RELEASE_VERSION.
const MACOS_VERSION = '0.3.2';
const RELEASE_VERSION = '0.2.0';
const MACOS_ZIP_NAME = `Capslock-${MACOS_VERSION}-arm64.zip`;
const MACOS_DMG_NAME = `Capslock-${MACOS_VERSION}-arm64.dmg`;
const LINUX_TAR_NAME = `Capslock-${RELEASE_VERSION}-linux-omarchy-x86_64.tar.gz`;
const WINDOWS_ZIP_NAME = `Capslock-${RELEASE_VERSION}-windows-x86_64.zip`;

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
CHECKSUM_URL="$ORIGIN/downloads/SHA256SUMS.txt"

OS="$(uname -s)"
ARCH="$(uname -m)"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

verify_sha256() {
  FILE_PATH="$1"
  FILE_NAME="$2"
  if curl -fsSL "$CHECKSUM_URL" -o "$TMP_DIR/SHA256SUMS.txt" 2>/dev/null; then
    EXPECTED="$(grep "  $FILE_NAME\\$" "$TMP_DIR/SHA256SUMS.txt" | awk '{print $1}')"
    if [ -n "$EXPECTED" ]; then
      if command -v shasum >/dev/null 2>&1; then
        ACTUAL="$(shasum -a 256 "$FILE_PATH" | awk '{print $1}')"
      elif command -v sha256sum >/dev/null 2>&1; then
        ACTUAL="$(sha256sum "$FILE_PATH" | awk '{print $1}')"
      else
        ACTUAL=""
      fi
      if [ -n "$ACTUAL" ] && [ "$EXPECTED" != "$ACTUAL" ]; then
        echo "Checksum mismatch for $FILE_NAME! Expected $EXPECTED, got $ACTUAL."
        exit 1
      fi
      [ -n "$ACTUAL" ] && echo "Verified SHA-256: $ACTUAL"
    fi
  fi
}

if [ "$OS" = "Darwin" ]; then
  if [ "$ARCH" != "arm64" ]; then
    echo "CAPSLOCK macOS app requires Apple Silicon (arm64). Detected: $ARCH."
    exit 1
  fi
  VERSION="${MACOS_VERSION}"
  ZIP_NAME="${MACOS_ZIP_NAME}"
  echo "Downloading CAPSLOCK v$VERSION for macOS (Apple Silicon)..."
  curl -fSL --progress-bar "$ORIGIN/downloads/$ZIP_NAME?via=installer" -o "$TMP_DIR/$ZIP_NAME"
  verify_sha256 "$TMP_DIR/$ZIP_NAME" "$ZIP_NAME"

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
  echo "Launch with: open \\"$TARGET_DIR/Capslock.app\\""
  exit 0
fi

if [ "$OS" = "Linux" ]; then
  if [ "$ARCH" != "x86_64" ] && [ "$ARCH" != "amd64" ]; then
    echo "Prebuilt Linux/Omarchy binary currently targets x86_64. Detected: $ARCH."
    exit 1
  fi
  TAR_NAME="${LINUX_TAR_NAME}"
  echo "Downloading CAPSLOCK v$VERSION for Linux / Omarchy (x86_64)..."
  curl -fSL --progress-bar "$ORIGIN/downloads/$TAR_NAME?via=installer" -o "$TMP_DIR/$TAR_NAME"
  verify_sha256 "$TMP_DIR/$TAR_NAME" "$TAR_NAME"

  mkdir -p "$TMP_DIR/unpacked"
  tar -xzf "$TMP_DIR/$TAR_NAME" -C "$TMP_DIR/unpacked"

  BIN_DIR="$HOME/.local/bin"
  CFG_DIR="\${XDG_CONFIG_HOME:-$HOME/.config}"
  mkdir -p "$BIN_DIR" "$CFG_DIR/systemd/user" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"

  install -m 755 "$TMP_DIR/unpacked/capslock" "$BIN_DIR/capslock"
  [ -f "$TMP_DIR/unpacked/capslock-icon.svg" ] && install -m 644 "$TMP_DIR/unpacked/capslock-icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/capslock.svg"
  install -m 644 "$TMP_DIR/unpacked/linux/capslockd.service" "$CFG_DIR/systemd/user/capslockd.service"
  install -m 644 "$TMP_DIR/unpacked/linux/capslock-portal.desktop" "$HOME/.local/share/applications/capslock-portal.desktop"

  if [ -d "$CFG_DIR/omarchy" ] || [ -d "$CFG_DIR/hypr" ] || command -v hyprctl >/dev/null 2>&1; then
    echo "Detected Hyprland / Omarchy -> wiring native desktop integrations..."
    mkdir -p "$CFG_DIR/hypr/conf.d" "$CFG_DIR/waybar" "$CFG_DIR/omarchy/hooks/theme-set.d"
    install -m 755 "$TMP_DIR/unpacked/omarchy/walker-capslock.sh" "$BIN_DIR/capslock-walker"
    install -m 644 "$TMP_DIR/unpacked/omarchy/hypr-capslock.conf" "$CFG_DIR/hypr/conf.d/capslock.conf"
    install -m 644 "$TMP_DIR/unpacked/omarchy/waybar-capslock.css" "$CFG_DIR/waybar/capslock.css"
    install -m 755 "$TMP_DIR/unpacked/omarchy/omarchy-theme-hook.sh" "$CFG_DIR/omarchy/hooks/theme-set.d/50-capslock"
    if [ -f "$CFG_DIR/hypr/hyprland.conf" ] && ! grep -q "conf.d/capslock.conf" "$CFG_DIR/hypr/hyprland.conf"; then
      printf '\\n# CAPSLOCK Overlay & Floating HUD\\nsource = ~/.config/hypr/conf.d/capslock.conf\\n' >> "$CFG_DIR/hypr/hyprland.conf"
    fi
    "$CFG_DIR/omarchy/hooks/theme-set.d/50-capslock" 2>/dev/null || true
  fi

  command -v xdg-mime >/dev/null 2>&1 && xdg-mime default capslock-portal.desktop x-scheme-handler/capslock 2>/dev/null || true
  if command -v systemctl >/dev/null 2>&1; then
    systemctl --user daemon-reload 2>/dev/null || true
    systemctl --user enable --now capslockd.service 2>/dev/null || true
  fi

  echo ""
  echo "CAPSLOCK v$VERSION installed to $BIN_DIR/capslock"
  echo "Verify with: capslock doctor"
  exit 0
fi

echo "Unsupported OS: $OS ($ARCH). On Windows, run: irm $ORIGIN/install.ps1 | iex"
exit 1
`;
}

function buildWindowsInstallScript(origin: string): string {
  return `# CAPSLOCK Windows 11 Native Installer (Zero-Admin HKCU)
$ErrorActionPreference = "Stop"
$Version = "${RELEASE_VERSION}"
$Origin = "${origin}"
$ZipName = "${WINDOWS_ZIP_NAME}"
$InstallDir = Join-Path $env:LOCALAPPDATA "Capslock"
$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("capslock-install-" + [System.Guid]::NewGuid().ToString("N"))

try {
  New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null
  $ZipPath = Join-Path $TmpDir $ZipName
  Write-Host "Downloading CAPSLOCK v$Version for Windows (x64)..." -ForegroundColor Green
  Invoke-WebRequest -UseBasicParsing -Uri "$Origin/downloads/\${ZipName}?via=installer" -OutFile $ZipPath

  try {
    $Sums = (Invoke-WebRequest -UseBasicParsing -Uri "$Origin/downloads/SHA256SUMS.txt").Content -split "\`n"
    $Line = $Sums | Where-Object { $_ -match "\\s+$ZipName$" } | Select-Object -First 1
    if ($Line) {
      $Expected = ($Line.Trim() -split "\\s+")[0].ToLower()
      $Actual = (Get-FileHash -Algorithm SHA256 -Path $ZipPath).Hash.ToLower()
      if ($Expected -ne $Actual) {
        throw "Checksum mismatch! Expected $Expected, got $Actual"
      }
      Write-Host "Verified SHA-256: $Actual" -ForegroundColor DarkGray
    }
  } catch {
    if ($_.Exception.Message -like "Checksum mismatch*") { throw }
  }

  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  Expand-Archive -Path $ZipPath -DestinationPath $InstallDir -Force

  $DestExe = Join-Path $InstallDir "capslock.exe"
  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if (-not ($UserPath -split ";" | Where-Object { $_ -eq $InstallDir })) {
    [Environment]::SetEnvironmentVariable("Path", "$UserPath;$InstallDir", "User")
    Write-Host "Added $InstallDir to User PATH"
  }

  # Register capslock:// URI protocol under HKCU (no Admin required)
  $ProtoKey = "HKCU:\\Software\\Classes\\capslock"
  New-Item -Path $ProtoKey -Force | Out-Null
  Set-ItemProperty -Path $ProtoKey -Name "(Default)" -Value "URL:CAPSLOCK Universal Portal"
  Set-ItemProperty -Path $ProtoKey -Name "URL Protocol" -Value ""
  New-Item -Path "$ProtoKey\\shell\\open\\command" -Force | Out-Null
  Set-ItemProperty -Path "$ProtoKey\\shell\\open\\command" -Name "(Default)" -Value "\`"$DestExe\`" portal \`"%1\`""

  # Start background daemon on 127.0.0.1:1337
  Start-Process -FilePath $DestExe -ArgumentList "daemon --port 1337" -WindowStyle Hidden

  Write-Host ""
  Write-Host "CAPSLOCK v$Version installed to $InstallDir" -ForegroundColor Green
  Write-Host "  CLI:  capslock doctor"
  Write-Host "  Tray: powershell -WindowStyle Hidden -File \`"$InstallDir\\capslock-tray.ps1\`""
} finally {
  Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}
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
  async fetch(request: Request, env: Env, ctx?: ExecutionContextLike): Promise<Response> {
    const url = new URL(request.url);
    // First, so http://www goes to the main address in one step.
    const redirect = canonicalRedirect(request);
    if (redirect) return redirect;
    // Local development can also report this hostname over http, but only Cloudflare adds cf-ray.
    if (url.protocol === 'http:' && /(^|\.)capslock\.run$/.test(url.hostname) && request.headers.has('cf-ray')) {
      url.protocol = 'https:';
      // 308 keeps the method and body of anything that is not a plain page load.
      const isRead = request.method === 'GET' || request.method === 'HEAD';
      return new Response(null, { status: isRead ? 301 : 308, headers: { location: url.toString(), 'cache-control': 'public, max-age=3600' } });
    }
    const secret = env.INVITE_SECRET || DEFAULT_SECRET;
    const bg = (p: Promise<unknown>) => {
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
      else p.catch(() => {});
    };

    if (url.pathname === '/api/health') {
      return json({
        ok: true,
        service: 'capslock-web',
        protocol: 'capslock/0.1',
        release: RELEASE_VERSION,
        macosRelease: MACOS_VERSION,
        registry: {
          feed: '/api/v1/feed',
          publishUrl: '/api/v1/publish/url',
          publishBundle: '/api/v1/publish/bundle',
          ghosts: '/api/v1/ghosts/:slug',
          sdk: '/sdk/capslock-live.js',
        },
        downloads: {
          macosDmg: `/downloads/${MACOS_DMG_NAME}`,
          macosZip: `/downloads/${MACOS_ZIP_NAME}`,
          windowsZip: `/downloads/${WINDOWS_ZIP_NAME}`,
          linuxOmarchyTar: `/downloads/${LINUX_TAR_NAME}`,
          installScript: '/install.sh',
          windowsInstallScript: '/install.ps1',
        },
      });
    }

    // Serve CAPSLOCK SDK scripts (/sdk/capslock-live.js and /sdk/capslock-analytics.js)
    if (
      (url.pathname === '/sdk/capslock-live.js' || url.pathname === '/sdk/capslock-analytics.js') &&
      (request.method === 'GET' || request.method === 'HEAD')
    ) {
      const assetResp = await env.ASSETS.fetch(request);
      if (assetResp.ok) {
        const headers = new Headers(assetResp.headers);
        headers.set('content-type', 'application/javascript; charset=utf-8');
        headers.set('access-control-allow-origin', '*');
        headers.set('cross-origin-resource-policy', 'cross-origin');
        headers.set('cache-control', 'public, max-age=300');
        return new Response(request.method === 'HEAD' ? null : assetResp.body, {
          status: 200,
          headers,
        });
      }
    }

    if (url.pathname.startsWith('/assets/') && (request.method === 'GET' || request.method === 'HEAD')) {
      return servePageAsset(request, env.ASSETS);
    }

    // The link preview video. /images/* skips this worker, so it has its own address.
    if (url.pathname === '/preview.mp4' && (request.method === 'GET' || request.method === 'HEAD')) {
      const file = await env.ASSETS.fetch(new Request(`${url.origin}/images/og-home.mp4`));
      if (file.ok) {
        const headers = new Headers({
          'content-type': 'video/mp4',
          'cache-control': 'public, max-age=86400',
          'x-content-type-options': 'nosniff',
        });
        const etag = file.headers.get('etag');
        if (etag) headers.set('etag', etag);
        const part = sliceForRange(await file.arrayBuffer(), request.headers.get('range'), headers);
        return request.method === 'HEAD' ? new Response(null, part) : part;
      }
    }

    const steamResp = await handleSteamRoutes(request, env);
    if (steamResp) return steamResp;

    const analyticsResp = await handleAnalyticsRoutes(request, env);
    if (analyticsResp) return analyticsResp;

    const isPageReq =
      request.method === 'GET' &&
      (url.pathname === '/' ||
        url.pathname === '/games' ||
        url.pathname.startsWith('/games/') ||
        url.pathname === '/creators' ||
        url.pathname.startsWith('/creators/') ||
        url.pathname.startsWith('/play/') ||
        url.pathname.startsWith('/r/'));
    if (isPageReq) {
      bg(recordTrafficHit(env, request));
    }

    const registryResp = await handleRegistryRoutes(request, env);
    if (registryResp) {
      if (url.pathname === '/api/v1/publish/url' && request.method === 'POST' && registryResp.ok) {
        bg(recordServerAnalyticsEvent(env, request, 'game_publish', 'url'));
      } else if (url.pathname === '/api/v1/publish/bundle' && request.method === 'POST' && registryResp.ok) {
        bg(recordServerAnalyticsEvent(env, request, 'game_publish', 'bundle'));
      } else if (url.pathname === '/api/v1/clay/exchange' && request.method === 'POST' && registryResp.ok) {
        bg(recordServerAnalyticsEvent(env, request, 'clay_signin', 'oauth'));
      }
      return registryResp;
    }

    if (url.pathname === '/install.sh' && (request.method === 'GET' || request.method === 'HEAD')) {
      // Counted when the script fetches the app, not here: people also open this file just to read it.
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

    if (url.pathname === '/install.ps1' && (request.method === 'GET' || request.method === 'HEAD')) {
      const script = buildWindowsInstallScript(url.origin);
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
        if (request.method === 'GET') {
          const dlTarget = filename.includes('.dmg')
            ? 'macos-dmg'
            : filename.includes('arm64.zip')
              ? 'macos-zip'
              : filename.includes('windows')
                ? 'windows-zip'
                : filename.includes('linux')
                  ? 'linux-omarchy'
                  : filename;
          const fromInstaller = url.searchParams.get('via') === 'installer';
          bg(
            recordServerAnalyticsEvent(env, request, 'download', fromInstaller ? `${dlTarget}-terminal` : dlTarget, filename, {
              visitor: url.searchParams.get('v') ?? '',
              fromInstaller,
            })
          );
        }
      }
      const body = request.method === 'HEAD' ? null : (obj as R2ObjectBodyLike).body;
      return new Response(body, { status: 200, headers });
    }

    if (url.pathname === '/api/unlock/verify-x' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { postUrl?: string; visitor?: string };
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
        const oembedUrl = `https://publish.x.com/oembed?omit_script=true&url=${encodeURIComponent(parsed.normalizedUrl)}`;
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

        const post = readXPost((await oembedResp.json()) as { html?: string; author_url?: string });
        if (!post) {
          return json({ ok: false, error: 'Could not read that post. Make sure it is public and try again.' }, 422);
        }

        if (!(await mentionsCapslock(post))) {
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
          makeInviteCode(secret, post.handle, 1),
          makeInviteCode(secret, post.handle, 2),
          makeInviteCode(secret, post.handle, 3),
        ]);

        console.log(
          JSON.stringify({
            event: 'early_access_unlocked_x',
            handle: post.handle,
            passNumber,
          })
        );
        bg(recordServerAnalyticsEvent(env, request, 'early_access_unlock', 'x-post', '', { visitor: String(body.visitor ?? '') }));

        return json({
          ok: true,
          method: 'x-post',
          handle: `@${post.handle}`,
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
        const body = (await request.json()) as { code?: string; visitor?: string };
        let raw = (body.code ?? '').trim();
        if (raw.includes('/i/')) {
          raw = raw.split('/i/').pop()?.split(/[?#]/)[0] ?? raw;
        }
        const check = await verifyInviteCode(secret, raw);
        if (!check.valid) {
          return json({ ok: false, error: 'Invalid invite code. Check the link from your friend, or share on X to get a pass.' }, 400);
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
        bg(recordServerAnalyticsEvent(env, request, 'early_access_unlock', 'invite', '', { visitor: String(body.visitor ?? '') }));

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
        bg(recordServerAnalyticsEvent(env, request, 'waitlist', 'signup'));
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

    // Render the homepage with the live /games count and showcase picks (readable without JavaScript + fresh JSON-LD)
    if ((url.pathname === '/' || url.pathname === '/index.html') && request.method === 'GET') {
      const assetRes = await env.ASSETS.fetch(request);
      const contentType = assetRes.headers.get('content-type') || '';
      if (assetRes.ok && contentType.includes('text/html')) {
        try {
          const today = new Date().toISOString().slice(0, 10);
          const { count: totalGames, showcase } = await getHomepageSnapshot(env, url.origin, today);
          const appHtml = renderHomeApp(totalGames, showcase);
          const html = fillHomeRoot(await assetRes.text(), appHtml)
            .replace(/Launch \d+\+? free browser/g, `Launch ${totalGames} free browser`)
            .replace(
              '</head>',
              `  <script>window.__CAPSLOCK_GAMES_COUNT__=${totalGames};window.__CAPSLOCK_SHOWCASE__=${JSON.stringify(showcase)};</script>\n  </head>`
            );
          const headers = new Headers(assetRes.headers);
          headers.delete('content-length');
          headers.delete('etag');
          headers.set('cache-control', 'public, max-age=60');
          return new Response(html, { status: assetRes.status, headers });
        } catch {
          return assetRes;
        }
      }
      return assetRes;
    }

    return env.ASSETS.fetch(request);
  },
};
