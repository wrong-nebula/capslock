export interface PeerMeta {
  peerId: string;
  roomId?: string;
  name: string;
  surface: string;
  activity: string;
  publicKey?: string;
  joinedAt: number;
}

export type RelayFrameKind =
  | "chat"
  | "presence"
  | "ping"
  | "agent_relay"
  | "peers"
  | "history"
  | "heartbeat"
  | "error";

export interface RelayFrame {
  id: string;
  kind: RelayFrameKind;
  roomId: string;
  senderId: string;
  senderName: string;
  timestampMs: number;
  encrypted?: boolean;
  /** Base64 AES-GCM combined ciphertext (nonce + ct + tag) when encrypted=true */
  ciphertext?: string;
  /** Optional plaintext fallback (used only for presence/system/non-E2EE rooms) */
  body?: string;
  surface?: string;
  activity?: string;
  targetUrl?: string;
  fromAgent?: string;
  toAgent?: string;
  peers?: PeerMeta[];
  messages?: RelayFrame[];
}

export const MAX_FRAME_BYTES = 32_768;
export const MAX_STORED_MESSAGES = 200;

export function sanitizeRoomId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  if (cleaned.length < 2 || cleaned.length > 64) return null;
  return cleaned;
}

export function sanitizeShortField(raw: string | null | undefined, fallback: string, maxLen = 64): string {
  const trimmed = (raw ?? "").trim().replace(/[\r\n\t]/g, " ");
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

/**
 * Hashes a client's derived room HMAC auth token with SHA-256 so the Durable Object
 * can enforce zero-knowledge room membership (TOFU) without ever storing the token or E2EE key.
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sanitizeTargetUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().slice(0, 512);
  if (!trimmed) return undefined;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (u.username || u.password) return undefined;
  const proto = u.protocol.toLowerCase();
  if (proto === "https:" || proto === "capslock:" || proto === "steam:") {
    return u.hostname ? trimmed : undefined;
  }
  if (proto === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost")) {
    return trimmed;
  }
  return undefined;
}

export function validateIncomingFrame(rawText: string, roomId: string, peer: PeerMeta): RelayFrame | null {
  if (rawText.length === 0 || rawText.length > MAX_FRAME_BYTES) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;

  const allowedKinds: Set<string> = new Set(["chat", "presence", "ping", "agent_relay", "heartbeat"]);
  const kind = typeof parsed.kind === "string" && allowedKinds.has(parsed.kind) ? (parsed.kind as RelayFrameKind) : null;
  if (!kind) return null;

  const id =
    typeof parsed.id === "string" && parsed.id.trim().length > 0
      ? parsed.id.trim().slice(0, 64)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const encrypted = Boolean(parsed.encrypted);
  const rawCt = typeof parsed.ciphertext === "string" ? parsed.ciphertext.trim().slice(0, 24_000) : "";
  const ciphertext = rawCt.length > 0 ? rawCt : undefined;
  // Never store or forward plaintext `body` alongside an E2EE frame.
  const body = encrypted
    ? undefined
    : typeof parsed.body === "string"
      ? parsed.body.slice(0, 4_000)
      : undefined;

  if (kind === "chat") {
    if (encrypted && !ciphertext) return null;
    if (!encrypted && !ciphertext && (!body || body.trim().length === 0)) return null;
  }

  return {
    id,
    kind,
    roomId,
    senderId: peer.peerId,
    senderName: peer.name,
    timestampMs: Date.now(),
    encrypted,
    ciphertext,
    body,
    surface: typeof parsed.surface === "string" ? parsed.surface.slice(0, 32) : peer.surface,
    activity: typeof parsed.activity === "string" ? parsed.activity.slice(0, 140) : undefined,
    targetUrl: sanitizeTargetUrl(parsed.targetUrl),
    fromAgent: typeof parsed.fromAgent === "string" ? parsed.fromAgent.slice(0, 64) : undefined,
    toAgent: typeof parsed.toAgent === "string" ? parsed.toAgent.slice(0, 64) : undefined,
  };
}
