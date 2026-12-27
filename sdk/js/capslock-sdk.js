/**
 * @capslock/sdk — Zero-dependency reference client for CAPSLOCK Open Overlay Protocol (capslock/0.1)
 *
 * Progressive enhancement: drop into any Three.js / WebGPU / PlayCanvas / Godot / Phaser game.
 * Silently no-ops when no local CAPSLOCK overlay daemon is running.
 */

export const CAPSLOCK_SPEC_VERSION = "capslock/0.1";
export const DEFAULT_BRIDGE_ENDPOINT = "http://127.0.0.1:1337";
/** CAPSLOCK uses 1337, or 4820 when another program has 1337. Older versions only use 4820. */
export const BRIDGE_ENDPOINTS = [DEFAULT_BRIDGE_ENDPOINT, "http://127.0.0.1:4820"];

export const VALID_CAPABILITIES = new Set([
  "presence",
  "ghost-splits",
  "live-sliders",
  "voice-party",
  "agent-mesh",
  "gamepad",
  "portal-join",
  "custom-actions",
  "receipts",
]);

export const VALID_LAUNCH_MODES = new Set([
  "chrome-app",
  "browser",
  "native",
  "deeplink",
]);

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const ACTION_ID_RE = /^[a-z0-9][a-z0-9._-]{1,47}$/;
const PORTAL_TEMPLATE_RE = /^capslock:\/\/(join|launch|ghost)\/[a-zA-Z0-9._/{}-]+$/;
const AGENT_ADDR_RE = /^@[a-z0-9_-]{1,32}\/[a-z0-9._-]{1,32}$/;
const VALID_PORTAL_ACTIONS = new Set(["launch", "join", "ghost", "agent"]);

function isSafeWebURL(raw) {
  if (typeof raw !== "string") return false;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.username || u.password || !u.hostname) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") {
    return u.hostname === "127.0.0.1" || u.hostname === "localhost";
  }
  return false;
}

function isSafeRelayURL(raw) {
  if (typeof raw !== "string") return false;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.username || u.password || !u.hostname) return false;
  if (u.protocol === "wss:") return true;
  if (u.protocol === "ws:") {
    return u.hostname === "127.0.0.1" || u.hostname === "localhost";
  }
  return false;
}

/**
 * Validates a /.well-known/capslock.json manifest against capslock/0.1 rules.
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { ok: false, errors: ["Manifest must be a JSON object"] };
  }
  if (manifest.spec !== CAPSLOCK_SPEC_VERSION) {
    errors.push(`Unsupported spec version: expected "${CAPSLOCK_SPEC_VERSION}"`);
  }
  if (typeof manifest.id !== "string" || !ID_RE.test(manifest.id)) {
    errors.push("Invalid id: must match ^[a-z0-9][a-z0-9._-]{1,63}$");
  }
  if (typeof manifest.name !== "string" || manifest.name.trim().length === 0 || manifest.name.length > 80) {
    errors.push("Invalid name: required string (1-80 chars)");
  }
  if (manifest.summary !== undefined && (typeof manifest.summary !== "string" || manifest.summary.length > 200)) {
    errors.push("Invalid summary: max 200 chars");
  }
  if (!manifest.launch || typeof manifest.launch !== "object") {
    errors.push("Missing required launch object");
  } else {
    if (!isSafeWebURL(manifest.launch.url)) {
      errors.push("Invalid launch.url: must use https:// (or loopback http://127.0.0.1 / localhost)");
    }
    if (!VALID_LAUNCH_MODES.has(manifest.launch.mode)) {
      errors.push(`Invalid launch.mode: "${manifest.launch.mode}"`);
    }
    if (manifest.launch.targets !== undefined) {
      if (!manifest.launch.targets || typeof manifest.launch.targets !== "object") {
        errors.push("launch.targets must be an object");
      } else if (
        manifest.launch.targets.web !== undefined &&
        !isSafeWebURL(manifest.launch.targets.web)
      ) {
        errors.push("Invalid launch.targets.web: must use https:// or loopback http://");
      }
    }
  }
  if (manifest.portal !== undefined) {
    if (typeof manifest.portal !== "string" || !PORTAL_TEMPLATE_RE.test(manifest.portal)) {
      errors.push("Invalid portal template: must start with capslock://join|launch|ghost/");
    }
  }
  if (manifest.artwork !== undefined) {
    if (!manifest.artwork || typeof manifest.artwork !== "object") {
      errors.push("Invalid artwork object");
    } else {
      for (const field of ["cover", "icon"]) {
        if (manifest.artwork[field] !== undefined && !isSafeWebURL(manifest.artwork[field])) {
          errors.push(`Invalid artwork.${field}: must use https:// or loopback http://`);
        }
      }
    }
  }
  if (manifest.capabilities !== undefined) {
    if (!Array.isArray(manifest.capabilities)) {
      errors.push("capabilities must be an array");
    } else {
      for (const cap of manifest.capabilities) {
        if (!VALID_CAPABILITIES.has(cap)) {
          errors.push(`Unknown capability: "${cap}"`);
        }
      }
    }
  }
  if (manifest.relay !== undefined) {
    if (!isSafeRelayURL(manifest.relay)) {
      errors.push("Invalid relay: must use wss:// (or loopback ws://127.0.0.1 / localhost)");
    }
  }
  if (manifest.tunables !== undefined) {
    if (!Array.isArray(manifest.tunables) || manifest.tunables.length > 32) {
      errors.push("tunables must be an array of at most 32 entries");
    } else {
      for (const t of manifest.tunables) {
        if (!t || typeof t.key !== "string" || typeof t.label !== "string" ||
            typeof t.value !== "number" || typeof t.minValue !== "number" || typeof t.maxValue !== "number" ||
            t.minValue > t.maxValue) {
          errors.push(`Invalid tunable definition: ${JSON.stringify(t)}`);
        }
      }
    }
  }
  if (manifest.actions !== undefined) {
    if (!Array.isArray(manifest.actions) || manifest.actions.length > 24) {
      errors.push("actions must be an array of at most 24 items");
    } else {
      for (const a of manifest.actions) {
        if (!a || typeof a.id !== "string" || !ACTION_ID_RE.test(a.id) || typeof a.label !== "string" || !a.label.trim() || a.label.length > 64) {
          errors.push(`Invalid action definition: ${JSON.stringify(a)}`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function canonicalReceiptString(r) {
  const cps = Array.isArray(r.checkpoints) ? r.checkpoints.join(",") : "";
  return `${CAPSLOCK_SPEC_VERSION}|${r.gameId}|${r.seed}|${r.player}|${Math.round(r.score)}|${Math.max(0, Math.round(r.elapsedMs))}|${cps}|${r.issuedAt}`;
}

/**
 * Generates a deterministic, offline-verifiable SHA-256 ghost/PB run receipt (capslock/0.1).
 */
export async function createGhostReceipt({ gameId, seed, player, score, elapsedMs, checkpoints = [], issuedAt }) {
  const rec = {
    spec: CAPSLOCK_SPEC_VERSION,
    gameId,
    seed: String(seed),
    player: String(player),
    score: Math.round(score),
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    checkpoints: checkpoints.map((n) => Math.max(0, Math.round(n))),
    issuedAt: issuedAt || new Date().toISOString(),
  };
  const digest = `sha256:${await sha256Hex(canonicalReceiptString(rec))}`;
  return { ...rec, digest };
}

/**
 * Verifies a portable capslock/0.1 GhostReceipt offline via WebCrypto SHA-256.
 */
export async function verifyGhostReceipt(receipt) {
  if (!receipt || receipt.spec !== CAPSLOCK_SPEC_VERSION || typeof receipt.digest !== "string") {
    return false;
  }
  if (!receipt.digest.startsWith("sha256:")) return false;
  const textFields = [receipt.gameId, receipt.seed, receipt.player, receipt.issuedAt];
  for (const f of textFields) {
    if (typeof f !== "string" || f.length === 0 || /[|\r\n]/.test(f)) {
      return false;
    }
  }
  const expected = `sha256:${await sha256Hex(canonicalReceiptString(receipt))}`;
  if (expected.length !== receipt.digest.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ receipt.digest.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Validates a cross-vendor AI Agent Proposal (must enforce requireApproval === true).
 */
export function validateAgentProposal(proposal) {
  const errors = [];
  if (!proposal || typeof proposal !== "object") {
    return { ok: false, errors: ["Proposal must be an object"] };
  }
  if (proposal.spec !== CAPSLOCK_SPEC_VERSION) {
    errors.push(`Invalid spec: expected "${CAPSLOCK_SPEC_VERSION}"`);
  }
  if (typeof proposal.from !== "string" || !AGENT_ADDR_RE.test(proposal.from)) {
    errors.push("Invalid from agent address (expected @handle/agent)");
  }
  if (typeof proposal.to !== "string" || !AGENT_ADDR_RE.test(proposal.to)) {
    errors.push("Invalid to agent address (expected @handle/agent)");
  }
  if (typeof proposal.worldId !== "string" || !ID_RE.test(proposal.worldId)) {
    errors.push("Invalid worldId");
  }
  if (typeof proposal.summary !== "string" || proposal.summary.trim().length === 0 || proposal.summary.length > 160) {
    errors.push("Invalid summary (1-160 chars)");
  }
  if (proposal.requireApproval !== true) {
    errors.push("Cross-vendor agent proposals MUST set requireApproval: true");
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Builds a capslock:// universal portal URI.
 */
export function buildPortalURI({ action, target, targetArg, params = {} }) {
  const safeAction = encodeURIComponent(action);
  const safeTarget = encodeURIComponent(target);
  let base = `capslock://${safeAction}/${safeTarget}`;
  if (targetArg) base += `/${encodeURIComponent(targetArg)}`;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).length > 0) {
      qs.set(k, String(v));
    }
  }
  const q = qs.toString();
  return q ? `${base}?${q}` : base;
}

/**
 * Parses a capslock:// (or legacy shift://) portal URI.
 */
export function parsePortalURI(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "capslock:" && u.protocol !== "shift:") return null;
  const action = u.hostname.toLowerCase();
  if (!VALID_PORTAL_ACTIONS.has(action)) return null;
  let segments;
  try {
    segments = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments.length === 0) return null;
  const params = {};
  for (const [k, v] of u.searchParams.entries()) {
    params[k] = v;
  }
  if (params.relay !== undefined && !isSafeRelayURL(params.relay)) {
    return null;
  }
  return {
    scheme: u.protocol.replace(":", ""),
    action,
    target: segments[0],
    targetArg: segments[1] || null,
    params,
  };
}

/**
 * Reference CAPSLOCK Live Bridge Client (`capslock/0.1`).
 */
export class CapslockClient {
  constructor(opts = {}) {
    this.endpoint = (opts.endpoint || DEFAULT_BRIDGE_ENDPOINT).replace(/\/+$/, "");
    this._searchesPorts = !opts.endpoint;
    this._endpointKnown = !this._searchesPorts;
    this.fetchImpl = opts.fetch || opts.fetchImpl || globalThis.fetch?.bind(globalThis);
    this.connected = false;
    this.gameId = opts.gameId || "";
    this.paramsVersion = -1;
    this.params = {};
    this.minTelemetryIntervalMs = typeof opts.minTelemetryIntervalMs === "number" ? opts.minTelemetryIntervalMs : 80;
    this._lastTelemetrySentAt = -Infinity;
    this._lastCheckpoint = undefined;
    this._offlineUntil = 0;
    this._offlineBackoffMs = 1000;
    this._pollTimer = null;
    this._pollMs = 300;
    this._visHandler = null;
    this._paramListeners = new Set();
    this._actionListeners = new Set();
  }

  async _request(path, init = {}, { bypassBackoff = false } = {}) {
    if (!this.fetchImpl) return null;
    const now = Date.now();
    if (!bypassBackoff && !this.connected && now < this._offlineUntil) {
      return null;
    }
    try {
      if (!this._endpointKnown && !this.connected) await this._findEndpoint();
      const res = await this.fetchImpl(`${this.endpoint}${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", ...(init.headers || {}) },
      });
      if (!res.ok) return null;
      this._offlineUntil = 0;
      this._offlineBackoffMs = 1000;
      return await res.json();
    } catch {
      this.connected = false;
      if (this._searchesPorts) this._endpointKnown = false;
      this._offlineUntil = Date.now() + this._offlineBackoffMs;
      this._offlineBackoffMs = Math.min(10000, this._offlineBackoffMs * 2);
      return null;
    }
  }

  /** Finds the port CAPSLOCK is on, checking that it really is CAPSLOCK before sending anything. */
  async _findEndpoint() {
    for (const endpoint of BRIDGE_ENDPOINTS) {
      try {
        const res = await this.fetchImpl(`${endpoint}/v1/spec`);
        const spec = res.ok ? await res.json() : null;
        if (spec && String(spec.spec).startsWith("capslock/")) {
          this.endpoint = endpoint;
          this._endpointKnown = true;
          return;
        }
      } catch {}
    }
    throw new Error("CAPSLOCK is not running");
  }

  /** Probes the local overlay daemon's /v1/spec endpoint. */
  async discoverOverlay() {
    const data = await this._request("/v1/spec", { method: "GET" }, { bypassBackoff: true });
    if (data && data.spec === CAPSLOCK_SPEC_VERSION) {
      this.connected = true;
      return data;
    }
    this.connected = false;
    return null;
  }

  /** Registers an active game session & optional live-ops tunables. */
  async startSession({ gameId, title, platform = "web", url, seed, tunables = [], pollMs = 0 }) {
    this.gameId = gameId;
    const payload = {
      gameId,
      title,
      platform,
      url: url || (typeof location !== "undefined" ? location.href : undefined),
      seed: seed || new Date().toISOString().slice(0, 10),
      tunables,
    };
    const res = await this._request("/v1/live/session", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (res && res.ok) {
      this.connected = true;
      this._applyParams(res);
      if (pollMs > 0) this.startPolling(pollMs);
      return res;
    }
    this.connected = false;
    return null;
  }

  /**
   * Emits live telemetry (score, elapsedMs, ghost deltaMs, checkpoint, speedKmh).
   * Coalesces high-frequency 60/120fps game loops cleanly (default 80ms = 12.5Hz) while
   * immediately flushing on checkpoint changes or non-playing states (finished/paused).
   */
  async emitTelemetry({ score, elapsedMs, deltaMs, state = "playing", rivalName, checkpoint, speedKmh }) {
    if (!this.gameId) return null;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const isPriority = state !== "playing" || (checkpoint !== undefined && checkpoint !== this._lastCheckpoint);
    if (!isPriority && this.minTelemetryIntervalMs > 0 && now - this._lastTelemetrySentAt < this.minTelemetryIntervalMs) {
      return null;
    }
    this._lastTelemetrySentAt = now;
    if (checkpoint !== undefined) this._lastCheckpoint = checkpoint;

    return this._request("/v1/live/telemetry", {
      method: "POST",
      body: JSON.stringify({
        gameId: this.gameId,
        score: Number.isFinite(score) ? Math.round(score) : 0,
        elapsedMs: Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : 0,
        deltaMs: Number.isFinite(deltaMs) ? Math.round(deltaMs) : undefined,
        state,
        rivalName,
        checkpoint,
        speedKmh: Number.isFinite(speedKmh) ? speedKmh : undefined,
      }),
    });
  }

  /** Records a completed run with keepalive:true so closing a tab never drops a PB receipt. */
  async finishRun({ score, elapsedMs, seed, playerName, ghostHash, checkpoints = [] }) {
    if (!this.gameId) return null;
    return this._request(
      "/v1/live/run",
      {
        method: "POST",
        keepalive: true,
        body: JSON.stringify({
          gameId: this.gameId,
          seed,
          playerName,
          score: Math.round(score),
          elapsedMs: Math.max(0, Math.round(elapsedMs)),
          ghostHash,
          checkpoints,
        }),
      },
      { bypassBackoff: true }
    );
  }

  /** Fetches stored ghosts for async racing (supports both Swift array and Rust `{ ghosts }` formats). */
  async listGhosts({ gameId = this.gameId, seed } = {}) {
    const qs = new URLSearchParams();
    if (gameId) qs.set("gameId", gameId);
    if (seed) qs.set("seed", seed);
    const data = await this._request(`/v1/live/ghosts?${qs.toString()}`, { method: "GET" });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.ghosts)) return data.ghosts;
    return [];
  }

  /** Proposes a tunable parameter patch; always forces requireApproval when proposedBy is set. */
  async proposeParams({ patch, proposedBy, reason, requireApproval }) {
    if (!this.gameId) return null;
    const mustApprove = proposedBy ? true : Boolean(requireApproval);
    return this._request("/v1/live/params/push", {
      method: "POST",
      body: JSON.stringify({
        gameId: this.gameId,
        patch,
        proposedBy,
        reason,
        requireApproval: mustApprove,
      }),
    });
  }

  /** Publishes structured rich presence (world, activity, party size, joinable portalURI). */
  async emitPresence({ world, activity, partySize, partyMax, joinable = true, portalURI }) {
    if (!this.gameId) return null;
    return this._request("/v1/live/presence", {
      method: "POST",
      body: JSON.stringify({
        gameId: this.gameId,
        world,
        activity,
        partySize,
        partyMax,
        joinable,
        portalURI,
      }),
    });
  }

  /** Dispatches a declarative world action (from HUD, Voice T0, or Gamepad) into the overlay bridge. */
  async dispatchAction({ actionId, payload }) {
    if (!this.gameId || !actionId) return null;
    return this._request("/v1/live/action", {
      method: "POST",
      body: JSON.stringify({ gameId: this.gameId, actionId, payload }),
    });
  }

  /** Subscribes to incoming declarative world actions triggered from CAPSLOCK HUD, Voice, or Gamepad. */
  onAction(cb) {
    this._actionListeners.add(cb);
    return () => this._actionListeners.delete(cb);
  }

  /** Subscribes to live parameter updates approved in the CAPSLOCK HUD. */
  onParams(cb) {
    this._paramListeners.add(cb);
    return () => this._paramListeners.delete(cb);
  }

  /** Delta-aware poll: passes sinceVersion to avoid transferring unchanged param maps. */
  async pollParamsOnce() {
    if (!this.gameId) return null;
    const qs = `gameId=${encodeURIComponent(this.gameId)}&sinceVersion=${this.paramsVersion}`;
    const res = await this._request(`/v1/live/params?${qs}`, { method: "GET" });
    if (res && res.ok) {
      this.connected = true;
      if (!res.unchanged) {
        this._applyParams(res);
      }
      if (Array.isArray(res.actions) && res.actions.length > 0) {
        for (const act of res.actions) {
          for (const cb of this._actionListeners) {
            try {
              cb(act);
            } catch {}
          }
        }
      }
      return res;
    }
    return null;
  }

  /** Visibility-aware polling: automatically pauses in hidden tabs (0% background CPU) and resumes on focus. */
  startPolling(pollMs = 300) {
    this.stopPolling();
    this._pollMs = Math.max(100, pollMs);
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      this.pollParamsOnce();
    };
    this._pollTimer = setInterval(tick, this._pollMs);
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      this._visHandler = () => {
        if (!document.hidden) this.pollParamsOnce();
      };
      document.addEventListener("visibilitychange", this._visHandler);
    }
  }

  stopPolling() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    if (this._visHandler && typeof document !== "undefined" && typeof document.removeEventListener === "function") {
      document.removeEventListener("visibilitychange", this._visHandler);
      this._visHandler = null;
    }
  }

  _applyParams(res) {
    if (typeof res.version === "number" && res.version !== this.paramsVersion && res.params) {
      this.paramsVersion = res.version;
      this.params = { ...this.params, ...res.params };
      for (const cb of this._paramListeners) {
        try {
          cb({ ...this.params }, this.paramsVersion);
        } catch {}
      }
    }
  }
}

export function createCapslockClient(opts) {
  return new CapslockClient(opts);
}

// Auto-expose `window.capslock` when loaded in a browser environment without clobbering existing instance
if (typeof globalThis !== "undefined" && typeof globalThis.window !== "undefined" && !globalThis.window.capslock) {
  globalThis.window.capslock = new CapslockClient();
}
