export const CAPSLOCK_SPEC_VERSION: "capslock/0.1";
export const DEFAULT_BRIDGE_ENDPOINT: string;

export type CapslockCapability =
  | "presence"
  | "ghost-splits"
  | "live-sliders"
  | "voice-party"
  | "agent-mesh"
  | "gamepad"
  | "portal-join"
  | "custom-actions"
  | "receipts";

export interface WorldAction {
  id: string;
  label: string;
  voicePhrase?: string;
  shortcut?: string;
  requireApproval?: boolean;
}

export interface GhostReceipt {
  spec: "capslock/0.1";
  gameId: string;
  seed: string;
  player: string;
  score: number;
  elapsedMs: number;
  checkpoints: number[];
  issuedAt: string;
  digest: string;
}

export type CapslockLaunchMode = "chrome-app" | "browser" | "native" | "deeplink";

export interface TunableParam {
  key: string;
  label: string;
  value: number;
  minValue: number;
  maxValue: number;
  step?: number;
  unit?: string;
}

export interface CapslockManifest {
  spec: "capslock/0.1";
  id: string;
  name: string;
  summary?: string;
  genre?: string;
  launch: {
    url: string;
    mode: CapslockLaunchMode;
    args?: string[];
    targets?: {
      web?: string;
      macos?: string;
      windows?: string;
      linux?: string;
      vr?: string;
    };
  };
  portal?: string;
  artwork?: {
    cover?: string;
    icon?: string;
  };
  capabilities?: CapslockCapability[];
  relay?: string;
  tunables?: TunableParam[];
  actions?: WorldAction[];
  tags?: string[];
}

export interface AgentProposal {
  spec: "capslock/0.1";
  proposalId: string;
  from: string;
  to: string;
  worldId: string;
  summary: string;
  reason?: string;
  requireApproval: true;
  patch?: Record<string, number>;
}

export interface ParsedPortalURI {
  scheme: string;
  action: string;
  target: string;
  targetArg: string | null;
  params: Record<string, string>;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validateManifest(manifest: unknown): ValidationResult;
export function validateAgentProposal(proposal: unknown): ValidationResult;
export function createGhostReceipt(input: {
  gameId: string;
  seed: string;
  player: string;
  score: number;
  elapsedMs: number;
  checkpoints?: number[];
  issuedAt?: string;
}): Promise<GhostReceipt>;
export function verifyGhostReceipt(receipt: GhostReceipt): Promise<boolean>;
export function buildPortalURI(input: {
  action: "join" | "launch" | "ghost" | "agent";
  target: string;
  targetArg?: string;
  params?: Record<string, string | number | undefined>;
}): string;
export function parsePortalURI(raw: string): ParsedPortalURI | null;

export class CapslockClient {
  endpoint: string;
  connected: boolean;
  gameId: string;
  paramsVersion: number;
  params: Record<string, number>;

  constructor(opts?: { endpoint?: string; gameId?: string; minTelemetryIntervalMs?: number; fetch?: typeof fetch });
  discoverOverlay(): Promise<{ ok: boolean; spec: string; client: string; capabilities: string[] } | null>;
  startSession(opts: {
    gameId: string;
    title: string;
    platform?: string;
    url?: string;
    seed?: string;
    tunables?: TunableParam[];
    pollMs?: number;
  }): Promise<{ ok: boolean; gameId: string; version: number; params: Record<string, number> } | null>;
  emitTelemetry(opts: {
    score: number;
    elapsedMs: number;
    deltaMs?: number;
    state?: "idle" | "playing" | "paused" | "finished";
    rivalName?: string;
    checkpoint?: string;
    speedKmh?: number;
  }): Promise<unknown>;
  finishRun(opts: {
    score: number;
    elapsedMs: number;
    seed?: string;
    playerName?: string;
    ghostHash?: string;
    checkpoints?: number[];
  }): Promise<unknown>;
  listGhosts(opts?: { gameId?: string; seed?: string }): Promise<unknown[]>;
  proposeParams(opts: {
    patch: Record<string, number>;
    proposedBy?: string;
    reason?: string;
    requireApproval?: boolean;
  }): Promise<unknown>;
  emitPresence(opts: {
    world: string;
    activity: string;
    partySize?: number;
    partyMax?: number;
    joinable?: boolean;
    portalURI?: string;
  }): Promise<unknown>;
  dispatchAction(opts: { actionId: string; payload?: Record<string, unknown> }): Promise<unknown>;
  onAction(cb: (action: { actionId: string; payload?: Record<string, unknown>; issuedAtMs?: number }) => void): () => void;
  onParams(cb: (params: Record<string, number>, version: number) => void): () => void;
  pollParamsOnce(): Promise<{ ok: boolean; unchanged?: boolean; gameId?: string; version?: number; params?: Record<string, number>; actions?: unknown[] } | null>;
  startPolling(pollMs?: number): void;
  stopPolling(): void;
}

export function createCapslockClient(opts?: { endpoint?: string; gameId?: string; fetch?: typeof fetch }): CapslockClient;

declare global {
  interface Window {
    capslock?: CapslockClient;
  }
}
