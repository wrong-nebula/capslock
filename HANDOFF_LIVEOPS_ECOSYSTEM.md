# Handoff: Integrating Cross-Platform Live-Ops (#5), Discovery (#4) & Juice MCP (#2) into SHIFT

**Source Session:** [Web3 Gaming Platform Ideas](conversation://76675b83-130e-4384-b5d4-7f3c27cde5b3)  
**Target Session:** [AI Gaming Menubar Concept](conversation://36623131-26df-400e-b8bf-8069f3de02c7) (`ShiftOverlay`)  
**Date:** 2026-12-23

---

## 1. Ecosystem Context

We surveyed the current wave of AI/vibe-coded web-game platforms:
- **OpenGame (`opengame.io`)** — `@opengamehq/cli`, `@opengamehq/sdk`, local Studio MCP, public Game UI DB MCP (`gui.opengame.io/mcp`), multi-channel publishing + 9:16 playable ads.
- **Spawn (`spawn.co`)** — Multiplayer-first vibe-coded worlds, Spawn 7 Git repos, `/agent` collaborator tokens, JS + typed multiplayer memory + WGSL shaders, community `spawn_mcp`.
- **Clay (`clay.now`)** — Multiplayer WebGPU/Three.js remixable toybox, GitHub import with auto-exposed UI sliders/controls, `window.clay` SDK (rooms, saves, leaderboards), API/CLI/MCP visual playtesting.
- **Astrocade (`astrocade.com`)** — Consumer swipeable AI arcade feed + official **Astrocade MCP**.
- **Peers:** **Remix (`remix.gg`)** (`@remix-gg/sdk`), **Websim**, **Rosebud AI**, **Teleplay**, **PlayMix**.

**Shared reality:** Almost all of these run on web-native JS/TS + Canvas/Three.js/WebGPU, open up to external coding agents via MCP/Git, and suffer from fragmented host SDKs, weak cross-platform social/live-ops, broken discovery, and generic "AI slop" game feel.

---

## 2. Core Integration: #5 Cross-Platform Live-Ops & Async Multiplayer inside SHIFT

Integrating **#5** turns `Shift.app` from a local macOS power utility into the **"Xbox Live / Steamworks + Live-Ops Control Plane"** for both local engines (Steam/UE5) and the entire playable web (Clay, Spawn, OpenGame, Astrocade, Remix).

### Architecture: Edge Relay + Loopback Daemon (`127.0.0.1:4820`)
1. **Tiny Web Snippet (`shift-live.js`, ~2–3 KB)** + optional UE5/Godot bridge:
   - Embeddable inside any game on `clay.now`, `spawn.co`, `opengame.io`, `astrocade.com`, `remix.gg`, itch, or local dev servers.
   - Talks to local `Shift.app` (`127.0.0.1:4820`, CORS-enabled for loopback/explicit origins) when present for zero-latency HUD/overlay sync, and syncs remotely via a lightweight **Cloudflare Workers + Durable Objects** relay for cross-machine friends, global daily seeds, ghost replays, and live-pushed config.
2. **New Endpoints on `LocalMeshDaemonService.swift` (`127.0.0.1:4820`):**
   - `POST /v1/live/session` — register active game (`gameId`, `title`, `platform`, `url`, `seed`, `tunableSchema`).
   - `POST /v1/live/telemetry` — stream live run metrics (`score`, `elapsedMs`, `deltaMs`, `state`) to update `PinnedHUDView` in real time.
   - `POST /v1/live/run` — submit completed run + compact ghost payload (`seed`, `score`, `ghostHash`, `frames`) → logs to `SessionTimelineService` and syncs to edge relay.
   - `GET /v1/live/ghosts?gameId=&seed=` — return friend & AI agent ghost traces for the current seed.
   - `POST /v1/live/params/push` — push live-tunable parameter updates (`{ gameId, patch, requireApproval }`) back to active game clients + Durable Object room.
   - `POST /v1/live/challenge` — send a 1-click async ghost challenge to a friend (`friendId`, `gameId`, `seed`, `ghostHash`, `deepLink`).

### Concrete Wiring Into Existing `ShiftOverlay` Modules
- **`PinnedHUDView.swift` (Universal Micro-HUD over *any* game):**
  - Add a pinnable **Live Run / Ghost Chip** showing live Friend Ghost Delta (e.g., `-0.42s vs Maya`), Daily Seed rank, or active Squad Bracket over any browser/WebGPU/Steam/UE5 window—zero HUD code needed inside the game.
- **`FriendsPanelView.swift` (1-Click Async Ghost Challenges):**
  - Add *"Challenge to Beat Last Run"* action on friends + incoming challenge banner with 1-click deep-link launch into the exact seed racing the challenger's ghost.
- **Overlay Live-Tuning Drawer + Voice T0 (`ShiftStore+VoiceSkydive.swift`):**
  - Bring Clay's live-parameter superpower to *any* connected game: render sliders/toggles from `tunableSchema` inside SHIFT (`⌃⇧Space`), controllable via mouse, Gamepad (`GameController.framework`), or Voice T0 (*"set gravity to 0.6"*).
  - Route multi-player / live-published tuning pushes through SHIFT's existing **`[!]` Menubar Approval Gate** (`SafetyGate.swift`).
- **`AgentsPanelView.swift` + `MeshPanelView.swift` (AI Live-Ops Directors & Ghost Rivals):**
  - External agents on `:4820` can subscribe to live telemetry anomalies (*"82% of players fail jump #3"*) and submit proposed parameter hotfixes straight into the `[!]` Approval Gate—or submit AI ghost runs for squads to race.
- **`TimelinePanelView.swift` (`timeline.jsonl`):**
  - Record cross-platform PBs, daily seed streaks, ghost hashes, squad challenges, and approved live-ops patches alongside existing local OS events.

---

## 3. Synergy Hooks for #4 (Discovery) & #2 (Juice MCP)

- **#4 → `WorldsPanelView.swift`:** Expand Worlds from local Steam/UE5/Spawn bookmarks into a unified cross-platform launcher pulling curated/trending playable-web experiences across `clay.now`, `spawn.co`, `astrocade.com`, `opengame.io`, and `remix.gg` (with 1-click launch + daily seed badge).
- **#2 → `MCPConfigDiscoveryService.swift`:** Auto-discover a future "Game Feel & Juice MCP" (stylized shaders, procedural WebAudio foley, hitstop/spring juice primitives, mobile/gamepad control rigs) so agents dispatched from SHIFT's Mesh automatically build polished, non-slop games.

---

## 4. Recommended Phased Implementation Plan for SHIFT

1. **Phase 1 (Local Loopback Vertical Slice):**
   - Extend `LocalMeshDaemonService.swift` with CORS headers + `/v1/live/session`, `/v1/live/telemetry`, `/v1/live/run`, `/v1/live/params/push`.
   - Add a `LiveOpsService` + `LiveGameSession` / `GhostChallenge` / `TunableParam` models in `ShiftStore`.
   - Add the **Live Ghost/Run Chip** to `PinnedHUDView.swift` and a **Live Tuning** popover/section in the Overlay.
   - Drop a 1-file `shift-live.js` demo snippet + test HTML/Three.js page to prove live HUD delta + live slider tuning + `[!]` approval gating end-to-end.
2. **Phase 2 (Async Friends & Edge Sync):**
   - Deploy a minimal Cloudflare Worker + Durable Object relay (`rooms`, `daily-seeds`, `ghosts`, `challenges`).
   - Wire `FriendsPanelView.swift` challenge send/accept + `TimelinePanelView.swift` PB/challenge logging + Voice T0 triggers (`"challenge Maya"`, `"set <param> to <value>"`).
3. **Phase 3 (Ecosystem Expansion):**
   - Plug cross-platform playable-web catalog feeds (#4) into `WorldsPanelView.swift`.
   - Connect `clay.now` / `spawn.co` / `opengame.io` adapters to `shift-live.js`.
