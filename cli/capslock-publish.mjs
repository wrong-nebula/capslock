#!/usr/bin/env node
/**
 * capslock-publish — Zero-dependency Path 1 (URL) & Path 2 (R2 static bundle) publisher for capslock.run.
 *
 * Examples:
 *   node cli/capslock-publish.mjs https://clay.now/?exp=flight_game
 *   node cli/capslock-publish.mjs https://swingverse.app --slug swingverse
 *   node cli/capslock-publish.mjs ./dist --slug rooftop-grapple --title "Rooftop Grapple" --with-hud --public
 */

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_API = process.env.CAPSLOCK_API || 'https://capslock.run';

function printHelp() {
  console.log(`CAPSLOCK Publish CLI (capslock/0.1)

Usage:
  capslock-publish <url | ./dist-folder> [options]

Options:
  --slug <slug>          Custom URL slug (default: derived from title or folder)
  --title <title>        Display title
  --tagline <text>       Short one-line description
  --author <handle>      Creator handle (e.g. maya)
  --public               List publicly in CAPSLOCK Play feed (default: unlisted for bundles, public for URLs)
  --unlisted             Shareable link only (hidden from global feed)
  --squad                Squad-only playtest visibility
  --no-hud               Skip auto-injecting capslock-live.js into index.html (bundles only)
  --api <origin>         Registry API origin (default: https://capslock.run)
  -h, --help             Show this help
`);
}

function parseArgs(argv) {
  const opts = {
    target: '',
    slug: '',
    title: '',
    tagline: '',
    author: '',
    visibility: '',
    withHud: true,
    api: DEFAULT_API,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      opts.help = true;
    } else if (a === '--slug') {
      opts.slug = argv[++i] || '';
    } else if (a === '--title') {
      opts.title = argv[++i] || '';
    } else if (a === '--tagline') {
      opts.tagline = argv[++i] || '';
    } else if (a === '--author') {
      opts.author = argv[++i] || '';
    } else if (a === '--public') {
      opts.visibility = 'public';
    } else if (a === '--unlisted') {
      opts.visibility = 'unlisted';
    } else if (a === '--squad') {
      opts.visibility = 'squad';
    } else if (a === '--no-hud') {
      opts.withHud = false;
    } else if (a === '--with-hud') {
      opts.withHud = true;
    } else if (a === '--api') {
      opts.api = (argv[++i] || DEFAULT_API).replace(/\/+$/, '');
    } else if (!a.startsWith('-') && !opts.target) {
      opts.target = a;
    }
  }
  return opts;
}

function walkDir(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      results.push({ rel, full });
    }
  }
  return results;
}

async function publishUrl(opts) {
  const payload = {
    url: opts.target,
    slug: opts.slug || undefined,
    title: opts.title || undefined,
    tagline: opts.tagline || undefined,
    authorHandle: opts.author || undefined,
    visibility: opts.visibility || 'public',
  };
  const res = await fetch(`${opts.api}/api/v1/publish/url`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error('Publish failed:', data.error || res.statusText);
    process.exit(1);
  }
  console.log('Published (Path 1 · URL Register · $0 hosting):');
  console.log(`  Play page:      ${data.playPageUrl}`);
  console.log(`  CAPSLOCK URI:   ${data.portalUri}`);
  console.log(`  Remix in Clay:  ${data.remixInClayUrl}`);
  console.log(`  Live manifest:  ${data.manifestDetected ? 'detected (CAPSLOCK Live)' : 'auto-scraped OpenGraph'}`);
}

async function publishBundle(opts) {
  const resolved = path.resolve(opts.target);
  const stat = fs.statSync(resolved);
  let files = [];

  if (stat.isDirectory()) {
    const entries = walkDir(resolved);
    files = entries.map((e) => ({
      path: e.rel,
      contentBase64: fs.readFileSync(e.full).toString('base64'),
    }));
  } else if (stat.isFile() && resolved.endsWith('.html')) {
    files = [
      {
        path: 'index.html',
        contentBase64: fs.readFileSync(resolved).toString('base64'),
        contentType: 'text/html; charset=utf-8',
      },
    ];
  } else {
    console.error('Target must be a URL, a directory containing index.html, or a standalone .html file.');
    process.exit(1);
  }

  const defaultTitle = path.basename(resolved, path.extname(resolved));
  const payload = {
    slug: opts.slug || undefined,
    title: opts.title || defaultTitle,
    tagline: opts.tagline || undefined,
    authorHandle: opts.author || undefined,
    visibility: opts.visibility || 'unlisted',
    withHud: opts.withHud,
    files,
  };

  const res = await fetch(`${opts.api}/api/v1/publish/bundle`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error('Bundle upload failed:', data.error || res.statusText);
    process.exit(1);
  }
  console.log('Published (Path 2 · Instant Cloudflare R2 Bundle):');
  console.log(`  Hosted game:    ${data.hostedUrl}`);
  console.log(`  Play page:      ${data.playPageUrl}`);
  console.log(`  CAPSLOCK URI:   ${data.portalUri}`);
  console.log(`  Remix in Clay:  ${data.remixInClayUrl}`);
  console.log(`  Bundle:         ${data.filesUploaded} file(s), ${(data.totalBytes / 1024).toFixed(1)} KB, version ${data.version}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.target) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }
  if (/^https?:\/\//i.test(opts.target)) {
    await publishUrl(opts);
  } else {
    await publishBundle(opts);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
