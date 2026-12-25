import { DurableObject } from "cloudflare:workers";
import {
  MAX_STORED_MESSAGES,
  type PeerMeta,
  type RelayFrame,
  constantTimeEqual,
  sanitizeRoomId,
  sanitizeShortField,
  sha256Hex,
  validateIncomingFrame,
} from "./protocol";
import { optimizeOpusSdp, sdpContainsVideo } from "./voice-sdp";

export interface Env {
  PARTY_ROOM: DurableObjectNamespace<PartyRoomDO>;
  VOICE_ROOM: DurableObjectNamespace<VoiceRoomDO>;
  SFU_APP_ID?: string;
  SFU_APP_TOKEN?: string;
  TURN_SERVER_APP_ID?: string;
  TURN_SERVER_APP_TOKEN?: string;
}

interface StoredRow {
  payload_json: string;
}

interface MetaRow {
  v: string;
}

/**
 * Per-room SQLite-backed Durable Object using Hibernatable WebSockets.
 * - Zero-knowledge HMAC room auth binding (TOFU): stores only SHA-256(clientHmacAuthToken)
 *   so unauthorized clients cannot join `/ws` or read `/history` while the server never sees the E2EE key.
 * - Ring-buffered SQLite history (newest 200 messages) synced automatically on join.
 */
export class PartyRoomDO extends DurableObject<Env> {
  private roomId = "lobby";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_messages (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT UNIQUE NOT NULL,
          kind TEXT NOT NULL,
          ts INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE INDEX IF NOT EXISTS idx_room_messages_seq ON room_messages(seq DESC)
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        )
      `);
    });
  }

  private async verifyOrBindAuth(authToken: string | null, allowBind: boolean): Promise<boolean> {
    const clean = (authToken ?? "").trim();
    const existing = this.ctx.storage.sql
      .exec<MetaRow>("SELECT v FROM room_meta WHERE k = 'auth_hash'")
      .toArray()[0]?.v;

    if (!existing) {
      if (!clean) return false;
      if (allowBind) {
        const hash = await sha256Hex(clean);
        this.ctx.storage.sql.exec("INSERT OR IGNORE INTO room_meta (k, v) VALUES ('auth_hash', ?)", hash);
        return true;
      }
      return false;
    }

    if (!clean) return false;
    const candidateHash = await sha256Hex(clean);
    return constantTimeEqual(existing, candidateHash);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const authToken = url.searchParams.get("auth") ?? request.headers.get("X-Capslock-Auth");

    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader?.toLowerCase() !== "websocket") {
      return Response.json({ ok: false, error: "Expected WebSocket upgrade" }, { status: 426 });
    }

    const authorized = await this.verifyOrBindAuth(authToken, true);
    if (!authorized) {
      return Response.json({ ok: false, error: "unauthorized_room_token" }, { status: 401 });
    }

    const parsedRoom = sanitizeRoomId(url.searchParams.get("room")) ?? "lobby";
    this.roomId = parsedRoom;

    const peer: PeerMeta = {
      peerId: sanitizeShortField(url.searchParams.get("peer"), crypto.randomUUID(), 64),
      roomId: parsedRoom,
      name: sanitizeShortField(url.searchParams.get("name"), "Player", 48),
      surface: sanitizeShortField(url.searchParams.get("surface"), "desktop", 24),
      activity: sanitizeShortField(url.searchParams.get("activity"), "Online in CAPSLOCK", 120),
      publicKey: sanitizeShortField(url.searchParams.get("pubkey"), "", 128) || undefined,
      joinedAt: Date.now(),
    };

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server, [peer.peerId]);
    server.serializeAttachment(peer);

    const recent = this.getRecentMessages(50);
    server.send(
      JSON.stringify({
        id: `hist-${Date.now()}`,
        kind: "history",
        roomId: this.roomId,
        senderId: "relay",
        senderName: "CAPSLOCK Relay",
        timestampMs: Date.now(),
        messages: recent,
        peers: this.collectPeers(),
      } satisfies RelayFrame)
    );

    this.broadcastPeers();
    console.log(JSON.stringify({ event: "peer_joined", roomId: this.roomId, peerId: peer.peerId }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const rawText = typeof message === "string" ? message : new TextDecoder().decode(message);
    const peer = (ws.deserializeAttachment() as PeerMeta | null) ?? {
      peerId: "unknown",
      roomId: this.roomId,
      name: "Player",
      surface: "desktop",
      activity: "Online",
      joinedAt: Date.now(),
    };
    const activeRoomId = peer.roomId ?? this.roomId;
    this.roomId = activeRoomId;

    const frame = validateIncomingFrame(rawText, activeRoomId, peer);
    if (!frame) {
      ws.send(
        JSON.stringify({
          id: `err-${Date.now()}`,
          kind: "error",
          roomId: activeRoomId,
          senderId: "relay",
          senderName: "CAPSLOCK Relay",
          timestampMs: Date.now(),
          body: "Invalid or oversized frame",
        } satisfies RelayFrame)
      );
      return;
    }

    if (frame.kind === "heartbeat") return;

    if (frame.kind === "presence") {
      const updatedPeer: PeerMeta = {
        ...peer,
        surface: frame.surface ?? peer.surface,
        activity: frame.activity ?? peer.activity,
      };
      ws.serializeAttachment(updatedPeer);
      this.broadcastPeers();
      return;
    }

    if (frame.kind === "chat" || frame.kind === "ping" || frame.kind === "agent_relay") {
      this.persistMessage(frame);
    }

    const encoded = JSON.stringify(frame);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(encoded);
      } catch {
        // Ignore stale sockets
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    try { ws.close(); } catch {}
    this.broadcastPeers();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try { ws.close(); } catch {}
    this.broadcastPeers();
  }

  async getAuthorizedHistory(authToken: string | null, limit = 50): Promise<{ ok: boolean; messages: RelayFrame[] }> {
    const existing = this.ctx.storage.sql
      .exec<MetaRow>("SELECT v FROM room_meta WHERE k = 'auth_hash'")
      .toArray()[0]?.v;
    if (!existing) {
      return { ok: true, messages: [] };
    }
    const ok = await this.verifyOrBindAuth(authToken, false);
    if (!ok) {
      return { ok: false, messages: [] };
    }
    return { ok: true, messages: this.getRecentMessages(limit) };
  }

  getRecentMessages(limit = 50): RelayFrame[] {
    const clamped = Math.min(Math.max(limit, 1), MAX_STORED_MESSAGES);
    const rows = this.ctx.storage.sql
      .exec<StoredRow>("SELECT payload_json FROM room_messages ORDER BY seq DESC LIMIT ?", clamped)
      .toArray();
    return rows
      .reverse()
      .map((row) => {
        try { return JSON.parse(row.payload_json) as RelayFrame; } catch { return null; }
      })
      .filter((x): x is RelayFrame => x !== null);
  }

  private persistMessage(frame: RelayFrame): void {
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO room_messages (id, kind, ts, payload_json) VALUES (?, ?, ?, ?)",
      frame.id,
      frame.kind,
      frame.timestampMs,
      JSON.stringify(frame)
    );
    this.ctx.storage.sql.exec(
      "DELETE FROM room_messages WHERE seq NOT IN (SELECT seq FROM room_messages ORDER BY seq DESC LIMIT ?)",
      MAX_STORED_MESSAGES
    );
  }

  private collectPeers(): PeerMeta[] {
    const map = new Map<string, PeerMeta>();
    for (const socket of this.ctx.getWebSockets()) {
      const meta = socket.deserializeAttachment() as PeerMeta | null;
      if (meta?.peerId) map.set(meta.peerId, meta);
    }
    return Array.from(map.values());
  }

  private broadcastPeers(): void {
    const frame: RelayFrame = {
      id: `peers-${Date.now()}`,
      kind: "peers",
      roomId: this.roomId,
      senderId: "relay",
      senderName: "CAPSLOCK Relay",
      timestampMs: Date.now(),
      peers: this.collectPeers(),
    };
    const encoded = JSON.stringify(frame);
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(encoded); } catch {}
    }
  }
}

// ============================================================================
// VoiceRoomDO — clay.now Platform Voice Architecture (Hibernatable WebSockets)
// - Duplicate-session eviction per userId
// - Default-mute past 8 peers, active-speaker culling past 12 peers
// - Supports both Cloudflare Realtime SFU track announcements (PartyTracks)
//   AND direct WebRTC P2P offer/answer/ICE signaling with Opus SDP optimization
// ============================================================================

interface VoiceSocketAttachment {
  roomKey: string;
  userId: string;
  handle: string;
  color: string;
  sessionId: string | null;
  audioTrackName: string | null;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  lastSpokeAt: number;
  joinedAt: number;
  lastMsgMs: number;
}

const VOICE_MAX_PEERS = 24;
const VOICE_DEFAULT_MUTE_THRESHOLD = 8;
const VOICE_ACTIVE_SPEAKER_CULL_THRESHOLD = 12;
const VOICE_ACTIVE_SPEAKER_LIMIT = 8;
const VOICE_MIN_MSG_INTERVAL_MS = 40;
const VOICE_MAX_MESSAGE_BYTES = 16_384;
const VOICE_COLORS = ["#2ee67a", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185", "#34d399"];

function pickVoiceColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  return VOICE_COLORS[Math.abs(hash) % VOICE_COLORS.length];
}

function toPublicVoicePeer(att: VoiceSocketAttachment) {
  return {
    userId: att.userId,
    handle: att.handle,
    color: att.color,
    sessionId: att.sessionId,
    audioTrackName: att.audioTrackName,
    muted: att.muted,
    deafened: att.deafened,
    speaking: att.speaking,
    lastSpokeAt: att.lastSpokeAt,
  };
}

export class VoiceRoomDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS voice_meta (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        )
      `);
    });
  }

  private async verifyOrBindAuth(authToken: string | null): Promise<boolean> {
    const clean = (authToken ?? "").trim();
    if (!clean) return false;
    const existing = this.ctx.storage.sql
      .exec<MetaRow>("SELECT v FROM voice_meta WHERE k = 'auth_hash'")
      .toArray()[0]?.v;
    const hash = await sha256Hex(clean);
    if (!existing) {
      this.ctx.storage.sql.exec("INSERT OR IGNORE INTO voice_meta (k, v) VALUES ('auth_hash', ?)", hash);
      return true;
    }
    return constantTimeEqual(existing, hash);
  }

  getStatus() {
    const peers = this.collectPeers();
    return { count: peers.length, peers };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const authToken = url.searchParams.get("auth") ?? request.headers.get("X-Capslock-Auth");
    const ok = await this.verifyOrBindAuth(authToken);
    if (!ok) {
      return Response.json({ ok: false, error: "unauthorized_voice_token" }, { status: 401 });
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({ ok: true, ...this.getStatus() });
    }

    const roomKey = sanitizeRoomId(url.searchParams.get("room")) ?? "capslock-squad";
    const userId = sanitizeShortField(url.searchParams.get("peer"), crypto.randomUUID(), 64);
    const handle = sanitizeShortField(url.searchParams.get("name"), "Player", 48);

    // Duplicate-session eviction (single active voice session per userId/room)
    const existingSockets = this.ctx.getWebSockets();
    let evictedSelf = false;
    for (const oldWs of existingSockets) {
      const oldAtt = oldWs.deserializeAttachment() as VoiceSocketAttachment | null;
      if (oldAtt && oldAtt.userId === userId) {
        evictedSelf = true;
        try { oldWs.close(4009, "replaced_by_new_session"); } catch {}
      }
    }

    const activeCount = existingSockets.length - (evictedSelf ? 1 : 0);
    if (activeCount >= VOICE_MAX_PEERS) {
      return Response.json({ ok: false, error: "room_full", maxPeers: VOICE_MAX_PEERS }, { status: 403 });
    }

    const now = Date.now();
    const attachment: VoiceSocketAttachment = {
      roomKey,
      userId,
      handle,
      color: pickVoiceColor(userId),
      sessionId: null,
      audioTrackName: null,
      muted: activeCount >= VOICE_DEFAULT_MUTE_THRESHOLD,
      deafened: false,
      speaking: false,
      lastSpokeAt: 0,
      joinedAt: now,
      lastMsgMs: 0,
    };

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [`u:${userId}`]);
    server.serializeAttachment(attachment);

    const peers = this.collectPeers();
    const selfPeer = toPublicVoicePeer(attachment);
    const activeSpeakers = this.computeActiveSpeakers(peers);

    this.send(server, {
      t: "voice_init",
      roomKey,
      self: selfPeer,
      peers,
      activeSpeakers,
      sfuEnabled: Boolean(this.env.SFU_APP_ID && this.env.SFU_APP_TOKEN),
      opusPreset: { maxBitrateKbps: 28, ptimeMs: 40, stereo: false },
    });

    this.broadcastExcept(server, { t: "voice_peer_join", peer: selfPeer });
    if (activeSpeakers !== null) {
      this.broadcastExcept(server, { t: "voice_active_speakers", activeSpeakers });
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || message.length > VOICE_MAX_MESSAGE_BYTES) return;
    const att = ws.deserializeAttachment() as VoiceSocketAttachment | null;
    if (!att) return;

    const now = Date.now();
    if (now - att.lastMsgMs < VOICE_MIN_MSG_INTERVAL_MS) return;
    att.lastMsgMs = now;

    let evt: Record<string, unknown>;
    try {
      evt = JSON.parse(message) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (evt.t) {
      case "announce_track": {
        att.sessionId = typeof evt.sessionId === "string" ? evt.sessionId.slice(0, 128) : null;
        att.audioTrackName = typeof evt.trackName === "string" ? evt.trackName.slice(0, 128) : null;
        ws.serializeAttachment(att);
        this.broadcast({ t: "voice_peer_update", peer: toPublicVoicePeer(att) });
        this.maybeBroadcastActiveSpeakers();
        break;
      }
      case "unpublish_track": {
        att.sessionId = null;
        att.audioTrackName = null;
        att.speaking = false;
        ws.serializeAttachment(att);
        this.broadcast({ t: "voice_peer_update", peer: toPublicVoicePeer(att) });
        this.maybeBroadcastActiveSpeakers();
        break;
      }
      case "set_state": {
        let changed = false;
        if (typeof evt.muted === "boolean" && evt.muted !== att.muted) {
          att.muted = evt.muted;
          if (att.muted) att.speaking = false;
          changed = true;
        }
        if (typeof evt.deafened === "boolean" && evt.deafened !== att.deafened) {
          att.deafened = evt.deafened;
          if (att.deafened) {
            att.muted = true;
            att.speaking = false;
          }
          changed = true;
        }
        if (typeof evt.speaking === "boolean") {
          const nextSpeaking = att.muted ? false : evt.speaking;
          if (nextSpeaking !== att.speaking) {
            att.speaking = nextSpeaking;
            if (nextSpeaking) att.lastSpokeAt = now;
            changed = true;
          }
        }
        ws.serializeAttachment(att);
        if (changed) {
          this.broadcast({ t: "voice_peer_update", peer: toPublicVoicePeer(att) });
          this.maybeBroadcastActiveSpeakers();
        }
        break;
      }
      case "voice_offer":
      case "voice_answer": {
        const targetId = typeof evt.to === "string" ? evt.to : "";
        const rawSdp = typeof evt.sdp === "string" ? evt.sdp : "";
        if (!targetId || !rawSdp || sdpContainsVideo(rawSdp)) {
          this.send(ws, { t: "voice_error", code: "invalid_or_video_sdp" });
          return;
        }
        const optimizedSdp = optimizeOpusSdp(rawSdp, { maxBitrateKbps: 28, ptimeMs: 40, stereo: false });
        this.sendToUser(targetId, {
          t: evt.t,
          from: att.userId,
          sdp: optimizedSdp,
        });
        break;
      }
      case "voice_ice": {
        const targetId = typeof evt.to === "string" ? evt.to : "";
        if (!targetId || !evt.candidate) return;
        this.sendToUser(targetId, {
          t: "voice_ice",
          from: att.userId,
          candidate: evt.candidate,
        });
        break;
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as VoiceSocketAttachment | null;
    try { ws.close(); } catch {}
    if (att) {
      this.broadcastExcept(ws, { t: "voice_peer_leave", userId: att.userId });
      this.maybeBroadcastActiveSpeakers();
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  private collectPeers() {
    const peers: Array<ReturnType<typeof toPublicVoicePeer>> = [];
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as VoiceSocketAttachment | null;
      if (att) peers.push(toPublicVoicePeer(att));
    }
    return peers;
  }

  private computeActiveSpeakers(peers: Array<ReturnType<typeof toPublicVoicePeer>>): string[] | null {
    if (peers.length <= VOICE_ACTIVE_SPEAKER_CULL_THRESHOLD) return null;
    return peers
      .filter((p) => !p.muted)
      .sort((a, b) => (b.speaking ? 1 : 0) - (a.speaking ? 1 : 0) || b.lastSpokeAt - a.lastSpokeAt)
      .slice(0, VOICE_ACTIVE_SPEAKER_LIMIT)
      .map((p) => p.userId);
  }

  private maybeBroadcastActiveSpeakers(): void {
    const active = this.computeActiveSpeakers(this.collectPeers());
    if (active !== null) {
      this.broadcast({ t: "voice_active_speakers", activeSpeakers: active });
    }
  }

  private send(ws: WebSocket, payload: unknown): void {
    try { ws.send(JSON.stringify(payload)); } catch {}
  }

  private broadcast(payload: unknown): void {
    const encoded = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      try { sock.send(encoded); } catch {}
    }
  }

  private broadcastExcept(skip: WebSocket, payload: unknown): void {
    const encoded = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === skip) continue;
      try { sock.send(encoded); } catch {}
    }
  }

  private sendToUser(userId: string, payload: unknown): void {
    const encoded = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets(`u:${userId}`)) {
      try { sock.send(encoded); } catch {}
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Capslock-Auth",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/health") {
      return Response.json(
        {
          ok: true,
          spec: "capslock/0.1",
          service: "capslock-party-relay",
          version: 2,
          auth: "hmac-tofu",
          voice: "clay-voice-room-do",
          sfuConfigured: Boolean(env.SFU_APP_ID && env.SFU_APP_TOKEN),
        },
        { headers: corsHeaders }
      );
    }

    if (url.pathname === "/v1/spec" || url.pathname === "/.well-known/capslock.json") {
      return Response.json(
        {
          ok: true,
          spec: "capslock/0.1",
          role: "federated-relay",
          service: "capslock-party-relay",
          auth: "hmac-tofu",
          encryption: "aes-256-gcm-client-e2ee",
          voice: {
            codec: "opus",
            maxBitrateKbps: 28,
            videoAllowed: false,
            sfuConfigured: Boolean(env.SFU_APP_ID && env.SFU_APP_TOKEN),
          },
          endpoints: {
            partyRoomWS: "/v1/room/{roomId}/ws",
            partyRoomHistory: "/v1/room/{roomId}/history",
            voiceRoomWS: "/v1/voice/{roomId}/ws",
            voicePartyTracks: "/v1/voice/partytracks",
          },
        },
        { headers: { ...corsHeaders, "Cache-Control": "public, max-age=300" } }
      );
    }

    // 1. Party Chat / Presence / Ping / A2A Relay WebSocket
    const wsMatch = url.pathname.match(/^\/v1\/room\/([^/]+)\/ws$/);
    if (wsMatch) {
      const roomId = sanitizeRoomId(decodeURIComponent(wsMatch[1]));
      if (!roomId) return Response.json({ ok: false, error: "Invalid roomId" }, { status: 400, headers: corsHeaders });
      const stub = env.PARTY_ROOM.getByName(roomId);
      const forwardURL = new URL(request.url);
      forwardURL.searchParams.set("room", roomId);
      return stub.fetch(new Request(forwardURL.toString(), request));
    }

    // 2. Authenticated Room History (requires derived room HMAC token)
    const histMatch = url.pathname.match(/^\/v1\/room\/([^/]+)\/history$/);
    if (histMatch && request.method === "GET") {
      const roomId = sanitizeRoomId(decodeURIComponent(histMatch[1]));
      if (!roomId) return Response.json({ ok: false, error: "Invalid roomId" }, { status: 400, headers: corsHeaders });
      const authToken = url.searchParams.get("auth") ?? request.headers.get("X-Capslock-Auth");
      const stub = env.PARTY_ROOM.getByName(roomId);
      const res = await stub.getAuthorizedHistory(authToken, 50);
      if (!res.ok) {
        return Response.json({ ok: false, error: "unauthorized_room_token" }, { status: 401, headers: corsHeaders });
      }
      return Response.json({ ok: true, roomId, messages: res.messages }, { headers: corsHeaders });
    }

    // 3. clay.now VoiceRoomDO WebSocket & Status
    const voiceWsMatch = url.pathname.match(/^\/v1\/voice\/([^/]+)\/(ws|status)$/);
    if (voiceWsMatch) {
      const roomId = sanitizeRoomId(decodeURIComponent(voiceWsMatch[1]));
      if (!roomId) return Response.json({ ok: false, error: "Invalid roomId" }, { status: 400, headers: corsHeaders });
      const stub = env.VOICE_ROOM.getByName(roomId);
      const forwardURL = new URL(request.url);
      forwardURL.searchParams.set("room", roomId);
      return stub.fetch(new Request(forwardURL.toString(), request));
    }

    // 4. clay.now PartyTracks / Cloudflare Realtime SFU + ICE/TURN proxy
    if (url.pathname.startsWith("/v1/voice/partytracks")) {
      const prefix = "/v1/voice/partytracks";
      const realtimeApiBaseUrl = "https://rtc.live.cloudflare.com/v1";
      if (url.pathname === `${prefix}/generate-ice-servers`) {
        if (env.TURN_SERVER_APP_ID && env.TURN_SERVER_APP_TOKEN) {
          const turnRes = await fetch(
            `${realtimeApiBaseUrl}/turn/keys/${env.TURN_SERVER_APP_ID}/credentials/generate-ice-servers`,
            {
              method: "POST",
              body: JSON.stringify({ ttl: 86_400 }),
              headers: {
                Authorization: `Bearer ${env.TURN_SERVER_APP_TOKEN}`,
                "Content-Type": "application/json",
              },
            }
          );
          return new Response(turnRes.body, { status: turnRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        return Response.json(
          { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] }] },
          { headers: corsHeaders }
        );
      }

      if (!env.SFU_APP_ID || !env.SFU_APP_TOKEN) {
        return Response.json({ ok: false, error: "sfu_not_configured" }, { status: 503, headers: corsHeaders });
      }

      const subPath = url.pathname.slice(prefix.length);
      const targetUrl = `${realtimeApiBaseUrl}/apps/${env.SFU_APP_ID}${subPath}${url.search}`;
      let bodyText: string | undefined;
      if (request.method !== "GET" && request.method !== "HEAD") {
        bodyText = await request.text();
        // Apply clay.now audio-only guard + Opus SDP optimization on SFU session offers
        try {
          const parsed = JSON.parse(bodyText) as { sessionDescription?: { sdp?: string } };
          if (parsed.sessionDescription?.sdp) {
            if (sdpContainsVideo(parsed.sessionDescription.sdp)) {
              return Response.json({ ok: false, error: "video_not_allowed" }, { status: 400, headers: corsHeaders });
            }
            parsed.sessionDescription.sdp = optimizeOpusSdp(parsed.sessionDescription.sdp, {
              maxBitrateKbps: 28,
              ptimeMs: 40,
              stereo: false,
            });
            bodyText = JSON.stringify(parsed);
          }
        } catch {
          // Non-JSON payload passthrough
        }
      }

      const sfuRes = await fetch(targetUrl, {
        method: request.method,
        headers: {
          Authorization: `Bearer ${env.SFU_APP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: bodyText,
      });
      return new Response(sfuRes.body, {
        status: sfuRes.status,
        headers: { ...corsHeaders, "Content-Type": sfuRes.headers.get("Content-Type") ?? "application/json" },
      });
    }

    return Response.json({ ok: false, error: "Not found" }, { status: 404, headers: corsHeaders });
  },
};
