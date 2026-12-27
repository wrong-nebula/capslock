#!/usr/bin/env node
/**
 * capslock-spec — Zero-dependency CLI validator, scaffolder, and local daemon prober
 * for the CAPSLOCK Open Overlay & Presence Protocol (capslock/0.1).
 *
 * Usage:
 *   capslock-spec validate <path-or-url>
 *   capslock-spec init <id> <name> <https-url> [--out path]
 *   capslock-spec probe [http://127.0.0.1:1337]
 *   capslock-spec portal <join|launch|ghost|agent> <target> [arg]
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  CAPSLOCK_SPEC_VERSION,
  DEFAULT_BRIDGE_ENDPOINT,
  buildPortalURI,
  createGhostReceipt,
  validateManifest,
  verifyGhostReceipt,
} from "../capslock-sdk.js";

const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[38;2;46;230;122m",
  red: "\x1b[31m",
  amber: "\x1b[33m",
};

function printHelp() {
  console.log(`${C.bold}capslock-spec${C.reset} ${C.green}${CAPSLOCK_SPEC_VERSION}${C.reset} — CAPSLOCK Open Standard CLI

${C.bold}Commands:${C.reset}
  validate <file-or-url>              Validate a local JSON file or live /.well-known/capslock.json
  init <id> <name> <url> [--out f]    Generate a compliant capslock.json manifest
  probe [endpoint]                    Probe a local overlay daemon (default: ${DEFAULT_BRIDGE_ENDPOINT})
  portal <action> <target> [arg]      Build a canonical capslock:// universal portal URI
  receipt <gameId> <seed> <player> <score> <elapsedMs>  Create a SHA-256 verifiable ghost receipt
  verify <receipt.json>               Verify a portable capslock/0.1 ghost receipt offline
`);
}

async function cmdValidate(target) {
  if (!target) {
    console.error(`${C.red}error:${C.reset} missing <file-or-url>`);
    process.exit(1);
  }
  let raw;
  let sourceLabel = target;
  if (/^https?:\/\//i.test(target)) {
    const u = new URL(target);
    const isLoopback = u.hostname === "127.0.0.1" || u.hostname === "localhost";
    if (u.protocol !== "https:" && !isLoopback) {
      console.error(`${C.red}✗${C.reset} Refusing insecure non-loopback HTTP URL: ${target}`);
      process.exit(1);
    }
    const manifestURL = u.pathname === "/" || u.pathname === ""
      ? `${u.origin}/.well-known/capslock.json`
      : target;
    sourceLabel = manifestURL;
    const res = await fetch(manifestURL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      console.error(`${C.red}✗${C.reset} HTTP ${res.status} fetching ${manifestURL}`);
      process.exit(1);
    }
    const text = await res.text();
    if (Buffer.byteLength(text, "utf8") > 65536) {
      console.error(`${C.red}✗${C.reset} Manifest exceeds 64 KiB spec limit`);
      process.exit(1);
    }
    raw = JSON.parse(text);
  } else {
    raw = JSON.parse(readFileSync(target, "utf8"));
  }

  const result = validateManifest(raw);
  if (result.ok) {
    const caps = (raw.capabilities || []).join(", ") || "none";
    console.log(`${C.green}✓ PASS${C.reset} ${sourceLabel}`);
    console.log(`  ${C.dim}spec:${C.reset} ${raw.spec}  ${C.dim}id:${C.reset} ${raw.id}  ${C.dim}mode:${C.reset} ${raw.launch.mode}`);
    console.log(`  ${C.dim}capabilities:${C.reset} ${caps}`);
    process.exit(0);
  } else {
    console.error(`${C.red}✗ FAIL${C.reset} ${sourceLabel}`);
    for (const err of result.errors) {
      console.error(`  ${C.red}•${C.reset} ${err}`);
    }
    process.exit(1);
  }
}

function cmdInit(args) {
  const positional = [];
  let outPath = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out" && args[i + 1]) {
      outPath = args[++i];
    } else {
      positional.push(args[i]);
    }
  }
  const [id, name, url] = positional;
  if (!id || !name || !url) {
    console.error(`${C.red}error:${C.reset} usage: capslock-spec init <id> <name> <https-url> [--out path]`);
    process.exit(1);
  }
  const manifest = {
    spec: CAPSLOCK_SPEC_VERSION,
    id,
    name,
    summary: `${name} — CAPSLOCK-enabled playable world`,
    launch: {
      url,
      mode: "chrome-app",
    },
    portal: `capslock://join/${id}/{roomId}`,
    capabilities: ["presence", "ghost-splits", "voice-party", "portal-join"],
    tags: ["webgpu", "multiplayer"],
  };
  const check = validateManifest(manifest);
  if (!check.ok) {
    console.error(`${C.red}✗ Invalid inputs:${C.reset}`);
    for (const e of check.errors) console.error(`  • ${e}`);
    process.exit(1);
  }
  const json = JSON.stringify(manifest, null, 2) + "\n";
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, json, "utf8");
    console.log(`${C.green}✓ Wrote${C.reset} ${outPath}`);
  } else {
    process.stdout.write(json);
  }
}

async function cmdProbe(endpoint = DEFAULT_BRIDGE_ENDPOINT) {
  const clean = endpoint.replace(/\/+$/, "");
  const t0 = performance.now();
  try {
    const res = await fetch(`${clean}/v1/spec`);
    const ms = (performance.now() - t0).toFixed(1);
    if (!res.ok) {
      console.error(`${C.red}✗${C.reset} ${clean}/v1/spec returned HTTP ${res.status}`);
      process.exit(1);
    }
    const data = await res.json();
    console.log(`${C.green}✓ LIVE${C.reset} ${data.client || "Overlay"} (${data.spec}) at ${clean} ${C.dim}(${ms}ms)${C.reset}`);
    console.log(`  ${C.dim}capabilities:${C.reset} ${(data.capabilities || []).join(", ")}`);
    if (data.sdkURL) console.log(`  ${C.dim}sdk:${C.reset} ${data.sdkURL}`);
  } catch {
    console.error(`${C.amber}○ OFFLINE${C.reset} No CAPSLOCK overlay daemon listening at ${clean}`);
    process.exit(2);
  }
}

function cmdPortal(args) {
  const [action, target, targetArg] = args;
  if (!action || !target) {
    console.error(`${C.red}error:${C.reset} usage: capslock-spec portal <join|launch|ghost|agent> <target> [arg]`);
    process.exit(1);
  }
  console.log(buildPortalURI({ action, target, targetArg }));
}

async function cmdReceipt(args) {
  const [gameId, seed, player, scoreRaw, elapsedRaw] = args;
  if (!gameId || !seed || !player || !scoreRaw || !elapsedRaw) {
    console.error(`${C.red}error:${C.reset} usage: capslock-spec receipt <gameId> <seed> <player> <score> <elapsedMs>`);
    process.exit(1);
  }
  const receipt = await createGhostReceipt({
    gameId,
    seed,
    player,
    score: Number(scoreRaw),
    elapsedMs: Number(elapsedRaw),
  });
  process.stdout.write(JSON.stringify(receipt, null, 2) + "\n");
}

async function cmdVerify(file) {
  if (!file) {
    console.error(`${C.red}error:${C.reset} missing <receipt.json>`);
    process.exit(1);
  }
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const ok = await verifyGhostReceipt(raw);
  if (ok) {
    console.log(`${C.green}✓ VERIFIED${C.reset} ${raw.gameId} · ${raw.player} · ${raw.score} pts (${raw.digest.slice(0, 20)}…)`);
    process.exit(0);
  } else {
    console.error(`${C.red}✗ INVALID RECEIPT${C.reset} Digest mismatch or unsupported spec`);
    process.exit(1);
  }
}

const [, , cmd, ...rest] = process.argv;
if (!cmd || cmd === "-h" || cmd === "--help") {
  printHelp();
  process.exit(0);
}

try {
  if (cmd === "validate") await cmdValidate(rest[0]);
  else if (cmd === "init") cmdInit(rest);
  else if (cmd === "probe") await cmdProbe(rest[0]);
  else if (cmd === "portal") cmdPortal(rest);
  else if (cmd === "receipt") await cmdReceipt(rest);
  else if (cmd === "verify") await cmdVerify(rest[0]);
  else {
    console.error(`${C.red}error:${C.reset} unknown command "${cmd}"`);
    printHelp();
    process.exit(1);
  }
} catch (err) {
  console.error(`${C.red}error:${C.reset} ${err?.message || err}`);
  process.exit(1);
}
