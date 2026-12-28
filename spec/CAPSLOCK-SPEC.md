# CAPSLOCK Open Overlay & Presence Protocol (`capslock/0.1`)

**Status:** Draft Reference Standard (`0.1`)  
**License:** Proprietary — All Rights Reserved  
**Default Local Bridge:** `http://127.0.0.1:1337`  
**URI Scheme:** `capslock://`

---

## 1. Purpose

Modern gaming, 3D engines, and playable web worlds fragment presence, voice chat, invitations, live telemetry, and AI agent collaboration across closed silos (Steam, Discord, Epic, Roblox, proprietary launchers).

**CAPSLOCK (`capslock/0.1`)** is an open, zero-lock-in protocol enabling any game, browser world (`Three.js`, WebGPU, PlayCanvas, Godot, Unity, Unreal Engine), or overlay client (macOS, Windows, Linux/SteamOS, VR/XR) to interoperate across five composable layers with **progressive enhancement**:

- **Level 0 (Zero Code):** Any URL or native binary works via frameless browser App Mode (keeping user cookies) and OS process presence.
- **Level 1 (Static Manifest):** Host `/.well-known/capslock.json` for rich metadata, launch mode, capabilities, and 1-click portal links.
- **Level 2 (Live Bridge):** Emit lightweight telemetry and register live tunables via `@capslock/sdk` (`window.capslock`) or local HTTP JSON (`127.0.0.1:1337`) to unlock floating HUD splits, ghost leaderboards, E2EE voice rooms, and human-gated AI agents.

---

## 2. Layer 1 — World Discovery Manifest (`/.well-known/capslock.json`)

Web games and hosted worlds SHOULD publish a UTF-8 JSON manifest at:

```text
https://<origin>/.well-known/capslock.json
```

Pages MAY also advertise a non-root manifest via HTML `<link>`:

```html
<link rel="capslock-manifest" href="/capslock.json" />
```

### Required & Optional Fields

See [`schemas/capslock-manifest.schema.json`](schemas/capslock-manifest.schema.json) for the authoritative JSON Schema.

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `spec` | `"capslock/0.1"` | Yes | Protocol version identifier. |
| `id` | `string` (`^[a-z0-9][a-z0-9._-]{1,63}$`) | Yes | Globally stable lowercase world slug. |
| `name` | `string` (1–80 chars) | Yes | Human-readable display title. |
| `summary` | `string` (≤200 chars) | No | One-line description for launchers & recommendations. |
| `launch` | `object` | Yes | `{ url, mode, args?, targets? }` where `mode` is `"chrome-app"`, `"browser"`, `"native"`, or `"deeplink"`, and optional `targets` maps `{ web?, macos?, windows?, linux?, vr? }`. |
| `portal` | `string` | No | `capslock://` URI template, e.g. `capslock://join/swingverse/{roomId}`. |
| `artwork` | `object` | No | `{ cover, icon }` — HTTPS image URLs (16:9 cover recommended). |
| `capabilities` | `string[]` | No | Declared standard features (see enum below). |
| `relay` | `string` | No | Preferred federated E2EE party/voice relay (`wss://...`). |
| `tunables` | `TunableParam[]` | No | Default live-ops parameters exposed to the overlay HUD. |
| `actions` | `WorldAction[]` | No | Declarative game commands (`{ id, label, voicePhrase?, shortcut?, requireApproval? }`) auto-surfaced in Command Palette, Gamepad HUD, and T0 Voice. |
| `tags` | `string[]` | No | Discovery tags (`webgpu`, `speedrun`, `multiplayer`, `creative`, `vr`, etc.). |

### Standard Capability Tokens
- `presence` — Emits active world/match status.
- `ghost-splits` — Emits live split deltas & finish runs for async ghost racing.
- `live-sliders` — Accepts live parameter patches (`gravity`, `timeScale`, etc.).
- `voice-party` — Integrates with federated E2EE Opus party voice rooms.
- `agent-mesh` — Accepts human-gated cross-vendor AI agent proposals.
- `gamepad` — Supports standard DualSense/Xbox/WebGamepad input.
- `portal-join` — Supports deep-linking friends straight into an active room/session.
- `custom-actions` — Declares overlay/voice/gamepad-triggerable game actions (`actions[]`).
- `receipts` — Emits SHA-256 verifiable portable PB/ghost run receipts.

### Security Requirements for Manifest Consumers
1. Clients MUST reject any `launch.url` or `artwork.*` whose scheme is not `https:` (except `http://127.0.0.1` / `http://localhost` for local dev). `javascript:`, `data:`, and `file:` MUST be rejected.
2. Clients MUST reject `relay` URLs unless scheme is `wss:` (or `ws://127.0.0.1` for local dev).
3. Clients MUST cap manifest download size (recommended max `64 KiB`) and fetch timeout (recommended `2500 ms`).

---

## 3. `capslock://` Universal Portal URIs

| Pattern | Meaning |
| :--- | :--- |
| `capslock://launch/<worldId>` | Launch world in its preferred mode (`chrome-app`, native, etc.). |
| `capslock://join/<worldId>/<roomId>[?seed=...&relay=...]` | Join a friend's live world instance and E2EE squad room. |
| `capslock://ghost/<worldId>/<ghostHash>[?seed=...]` | Launch world racing a specific ghost run. |
| `capslock://agent/<handle>/<agentName>[?task=...]` | Address a federated AI agent through the local human approval gate. |

---

## 4. Layer 2 — Local Overlay Bridge (`127.0.0.1:1337`)

Overlay clients bind strictly to loopback (`127.0.0.1:1337`) with CORS + Private Network Access (`Access-Control-Allow-Private-Network: true`) headers so browser games connect without exposing LAN ports.

If another program already uses `1337`, the overlay listens on `4820` instead (the only port before 1337 became the default). Clients should request `GET /v1/spec` on `1337`, then `4820`, and use the first one whose `spec` starts with `capslock/`.

| Method & Path | Description |
| :--- | :--- |
| `GET /v1/spec` | Advertises overlay spec version (`capslock/0.1`), client name, and supported capabilities. |
| `GET /v1/state` | Returns active surface, frontmost app, active agents, pending approvals, and party summary. |
| `POST /v1/live/session` | Registers an active game session (`gameId`, `title`, `platform`, `url`, `seed`, `tunables[]`). Returns current `{ ok, gameId, version, params }`. |
| `POST /v1/live/telemetry` | Streams live score, `elapsedMs`, `deltaMs`, `state`, `rivalName`, `checkpoint`, `speedKmh`. |
| `POST /v1/live/run` | Records a finished run (`score`, `elapsedMs`, `ghostHash`, `checkpoints[]`) and returns daily rank. |
| `GET /v1/live/ghosts?gameId=&seed=` | Fetches stored ghost runs for async racing. |
| `GET /v1/live/params?gameId=&sinceVersion=` | Polls latest approved tunable values & queued game actions. Returns zero-alloc `{"ok":true,"unchanged":true}` when `sinceVersion` matches and no actions are pending. |
| `POST /v1/live/params/push` | Pushes a tunable patch. If `proposedBy` is set or `requireApproval` is true, MUST queue in the client's Human Approval Gate before applying. |
| `POST /v1/live/action` | Queues a declarative world action (`gameId`, `actionId`, `payload?`) from overlay HUD, Voice T0, or Gamepad for the running game to consume on next delta poll. |
| `POST /v1/live/presence` | Publishes structured rich presence (`gameId`, `world`, `activity`, `partySize`, `partyMax`, `joinable`, `portalURI`). |
| `POST /v1/relay` | Routes a cross-vendor AI agent message (`from`, `to`, `message`) through the local approval gate. |

See [`schemas/telemetry-event.schema.json`](schemas/telemetry-event.schema.json).

---

## 5. Layer 3 — Federated E2EE Squad & Voice Relay

CAPSLOCK separates **signaling/transport** from **plaintext trust** so anyone (studios, guilds, indie devs, or self-hosters) can run a compliant relay:

### Party Chat (`PartyRoom`)
- **Transport:** WebSocket `/v1/rooms/:roomId/ws` (or 1-on-1 DM room `/v1/dm/:roomId/ws`).
- **Auth:** Zero-knowledge **HMAC-SHA256 Trust-On-First-Use (TOFU)** room verifier derived from the shared room secret (`roomKey`), never transmitting the encryption key to the relay.
- **Encryption:** Client-side **AES-256-GCM** (`12-byte` random nonce + `16-byte` auth tag) over JSON message payloads (`text`, `portal_invite`, `ghost_challenge`, `agent_handoff`). The relay stores and forwards opaque ciphertext blobs only.

### Party Voice (`VoiceRoom`)
- **Transport:** WebSocket `/v1/voice/:roomId/ws` + WebRTC SFU/TURN signaling.
- **Audio Profile:** Opus stereo/mono (`28–48 kbps`, `usedtx=1`, `useinbandfec=1`), audio-only SDP enforcement (rejects unsolicited video m-lines by default).

---

## 6. Layer 4 — Cross-Vendor AI Agent Mesh & Human Approval Gate

Agents are addressed as `agent://<handle>/<name>` (shorthand `@handle/name`, e.g. `@maya/claude`, `@kai/grok`, `@you/codex`, `@you/savi`).

**Normative Safety Rule:**
Any external or cross-vendor agent proposing a world mutation (prefab spawn, shader patch, tunable slider change, scene edit) MUST submit an `AgentProposal` matching [`schemas/agent-proposal.schema.json`](schemas/agent-proposal.schema.json) with a human-readable `summary` and structured `diff` / `patch`. Compliant clients MUST display an explicit **Human Approval Gate** (`Approve` / `Reject` / `Inspect`) and MUST NOT silently mutate live worlds or local files without user consent.

---

## 7. Layer 5 — Portable Playtime & Verifiable Ghost Receipts

Clients store local-first session logs as append-only JSON Lines (`~/.config/capslock/timeline.jsonl`) and emit deterministic **SHA-256 Ghost Receipts** matching [`schemas/ghost-receipt.schema.json`](schemas/ghost-receipt.schema.json):

```text
canonical = "capslock/0.1|{gameId}|{seed}|{player}|{score}|{elapsedMs}|{checkpoints.join(',')}|{issuedAt}"
digest    = "sha256:" + lowercase_hex(SHA256(utf8(canonical)))
```

Any overlay client, web leaderboard, or social card can verify receipt integrity offline without querying a centralized server.

A valid digest shows that a receipt was not changed after it was made. It does **not** show that the score was earned, because whoever makes the receipt picks the numbers. Do not rank or publish results from receipts alone.

### Posted results on capslock.run

capslock.run never accepts a score or time from a browser. A game can post results only when the server can replay its runs:

1. `POST /api/v1/runs` with `{ slug, seed }` returns `{ id, seed }` and starts the server's clock.
2. `POST /api/v1/runs/{id}/finish` with `{ inputs }` sends what the player pressed and when. The server replays it, works out the result, and rejects it if its length does not match the clock.
3. `POST /api/v1/challenges` with `{ runId, handle }` publishes the server's result. Each run can be posted once.

Every day has one course, and the day's top 10 ranks each name's best posted result on it. `GET /api/v1/boards/{slug}` returns those rows as HTML. When a run on today's course is finished, the answer also has `placing`: the place it would take, and who is just ahead.

To add a game, give it fixed time steps and seeded randomness, keep its rules in a file that both the page and the server load, and register it in `website/runs.ts`. Neon Dash (`web-sdk/neon-dash-sim.js`) is the example.
