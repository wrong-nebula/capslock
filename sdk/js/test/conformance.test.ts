import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CAPSLOCK_SPEC_VERSION,
  CapslockClient,
  buildPortalURI,
  createGhostReceipt,
  parsePortalURI,
  validateAgentProposal,
  validateManifest,
  verifyGhostReceipt,
} from "../capslock-sdk.js";

const EXAMPLES_DIR = join(import.meta.dir, "../../../spec/examples");

describe("CAPSLOCK Open Standard (capslock/0.1) Manifest Conformance", () => {
  const files = readdirSync(EXAMPLES_DIR).filter((f) => f.endsWith(".json"));

  test("ships at least 4 reference world manifests", () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
  });

  for (const file of files) {
    test(`example manifest passes strict validation: ${file}`, () => {
      const raw = JSON.parse(readFileSync(join(EXAMPLES_DIR, file), "utf8"));
      const res = validateManifest(raw);
      expect(res.errors).toEqual([]);
      expect(res.ok).toBe(true);
    });
  }

  test("rejects javascript: and file: launch URLs (XSS/LFI defense)", () => {
    const xss = validateManifest({
      spec: CAPSLOCK_SPEC_VERSION,
      id: "evil-game",
      name: "Evil",
      launch: { url: "javascript:alert(1)", mode: "chrome-app" },
    });
    expect(xss.ok).toBe(false);

    const lfi = validateManifest({
      spec: CAPSLOCK_SPEC_VERSION,
      id: "local-file",
      name: "Local File",
      launch: { url: "file:///etc/passwd", mode: "native" },
    });
    expect(lfi.ok).toBe(false);
  });

  test("rejects unencrypted non-loopback ws:// relays and unknown capabilities", () => {
    const res = validateManifest({
      spec: CAPSLOCK_SPEC_VERSION,
      id: "bad-relay",
      name: "Bad Relay",
      launch: { url: "https://example.com/", mode: "chrome-app" },
      relay: "ws://insecure.example.com/ws",
      capabilities: ["presence", "root-shell"],
    });
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  test("enforces mandatory human approval on cross-vendor AI agent proposals", () => {
    const ok = validateAgentProposal({
      spec: CAPSLOCK_SPEC_VERSION,
      proposalId: "prop_9f3a2b",
      from: "@kai/grok",
      to: "@you/savi",
      worldId: "spawn-tokyo-rain-loft",
      summary: "Add 4 glowing arcade cabinets + wet puddle shaders",
      requireApproval: true,
      patch: { rainIntensity: 0.85 },
    });
    expect(ok.ok).toBe(true);

    const bypass = validateAgentProposal({
      spec: CAPSLOCK_SPEC_VERSION,
      proposalId: "prop_bypass",
      from: "@kai/grok",
      to: "@you/savi",
      worldId: "spawn-tokyo-rain-loft",
      summary: "Silent mutation attempt",
      requireApproval: false,
    });
    expect(bypass.ok).toBe(false);
  });
});

describe("capslock:// Universal Portal URI Round-Trip", () => {
  test("encodes and parses join/ghost/agent portal URIs including legacy shift://", () => {
    const uri = buildPortalURI({
      action: "join",
      target: "swingverse",
      targetArg: "sunset-squad-7",
      params: { seed: "2026-12-24", relay: "wss://capslock-party-relay.deadweb.workers.dev" },
    });
    expect(uri).toStartWith("capslock://join/swingverse/sunset-squad-7?");

    const parsed = parsePortalURI(uri);
    expect(parsed).toEqual({
      scheme: "capslock",
      action: "join",
      target: "swingverse",
      targetArg: "sunset-squad-7",
      params: {
        seed: "2026-12-24",
        relay: "wss://capslock-party-relay.deadweb.workers.dev",
      },
    });

    const legacy = parsePortalURI("shift://ghost/hexgl/gh_88af12");
    expect(legacy?.action).toBe("ghost");
    expect(legacy?.target).toBe("hexgl");
    expect(legacy?.targetArg).toBe("gh_88af12");
  });
});

describe("@capslock/sdk Live Bridge End-to-End Conformance", () => {
  test("session -> telemetry -> param update -> approval gate -> finishRun", async () => {
    const received: { path: string; body?: any }[] = [];
    let paramsVersion = 1;
    let paramsState: Record<string, number> = { gravity: 0.85 };

    const mockFetch = async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      received.push({ path: u.pathname, body });

      if (u.pathname === "/v1/spec") {
        return new Response(
          JSON.stringify({ ok: true, spec: CAPSLOCK_SPEC_VERSION, client: "Capslock.app", capabilities: ["presence", "ghost-splits", "live-sliders"] }),
          { status: 200 }
        );
      }
      if (u.pathname === "/v1/live/session") {
        return new Response(JSON.stringify({ ok: true, gameId: body.gameId, version: paramsVersion, params: paramsState }), { status: 200 });
      }
      if (u.pathname === "/v1/live/params") {
        paramsVersion = 2;
        paramsState = { gravity: 0.55 };
        return new Response(JSON.stringify({ ok: true, gameId: "swingverse", version: paramsVersion, params: paramsState }), { status: 200 });
      }
      if (u.pathname === "/v1/live/telemetry" || u.pathname === "/v1/live/params/push" || u.pathname === "/v1/live/run") {
        return new Response(JSON.stringify({ ok: true, rank: 1 }), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    };

    const client = new CapslockClient({ endpoint: "http://127.0.0.1:1337", fetch: mockFetch as any });
    const spec = await client.discoverOverlay();
    expect(spec?.spec).toBe(CAPSLOCK_SPEC_VERSION);

    const updates: Record<string, number>[] = [];
    client.onParams((p) => updates.push(p));

    await client.startSession({ gameId: "swingverse", title: "Swingverse", platform: "web" });
    expect(client.connected).toBe(true);
    expect(updates[0]).toEqual({ gravity: 0.85 });

    await client.emitTelemetry({ score: 9420, elapsedMs: 28410, deltaMs: -420, checkpoint: "8/12", speedKmh: 108 });
    await client.pollParamsOnce();
    expect(updates[1]).toEqual({ gravity: 0.55 });

    // Force requireApproval: true even if caller passed false when proposedBy is set
    await client.proposeParams({
      patch: { gravity: 0.45 },
      proposedBy: "@kai/grok",
      reason: "Low-grav sunset event",
      requireApproval: false,
    });
    const pushCall = received.find((r) => r.path === "/v1/live/params/push");
    expect(pushCall?.body.requireApproval).toBe(true);

    await client.finishRun({ score: 12400, elapsedMs: 41200, ghostHash: "gh_sunset99" });
    expect(received.some((r) => r.path === "/v1/live/run")).toBe(true);
  });

  test("gracefully no-ops when local CAPSLOCK overlay daemon is offline", async () => {
    let calls = 0;
    const offlineFetch = async () => {
      calls++;
      throw new Error("ECONNREFUSED");
    };
    const client = new CapslockClient({ fetch: offlineFetch as any });
    expect(await client.discoverOverlay()).toBeNull();
    // Subsequent telemetry during backoff window should incur ZERO network calls
    const before = calls;
    await client.startSession({ gameId: "swingverse", title: "Swingverse" });
    await client.emitTelemetry({ score: 100, elapsedMs: 500 });
    expect(calls).toBe(before);
    expect(client.connected).toBe(false);
  });

  test("skips another program on 1337 and finds CAPSLOCK on 4820", async () => {
    const calls: string[] = [];
    const mockFetch = async (url: string) => {
      const u = new URL(url);
      calls.push(`${u.port}${u.pathname}`);
      if (u.port === "1337") return new Response(JSON.stringify({ hello: "some other server" }), { status: 200 });
      return new Response(JSON.stringify({ ok: true, spec: CAPSLOCK_SPEC_VERSION, params: {} }), { status: 200 });
    };
    const client = new CapslockClient({ fetch: mockFetch as any });
    await client.startSession({ gameId: "swingverse", title: "Swingverse" });
    expect(client.connected).toBe(true);
    expect(client.endpoint).toBe("http://127.0.0.1:4820");
    // The other program only ever sees the harmless version check.
    expect(calls).toEqual(["1337/v1/spec", "4820/v1/spec", "4820/v1/live/session"]);
  });

  test("coalesces 120fps telemetry bursts while immediately flushing checkpoint & terminal states", async () => {
    const sent: any[] = [];
    const mockFetch = async (_url: string, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body || "{}")));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const client = new CapslockClient({ gameId: "swingverse", minTelemetryIntervalMs: 80, fetch: mockFetch as any });
    client.connected = true;

    // Simulate 10 rapid 60fps frames within <1ms
    for (let i = 0; i < 10; i++) {
      await client.emitTelemetry({ score: 1000 + i, elapsedMs: 1000 + i * 16, state: "playing", checkpoint: "7/12" });
    }
    expect(sent.length).toBe(1); // Only 1st frame emitted; 9 redundant frames coalesced!

    // Checkpoint change flushes IMMEDIATELY without waiting for 80ms interval
    await client.emitTelemetry({ score: 1500, elapsedMs: 1200, state: "playing", checkpoint: "8/12", speedKmh: 112 });
    expect(sent.length).toBe(2);
    expect(sent[1].checkpoint).toBe("8/12");

    // Terminal state ("finished") flushes IMMEDIATELY
    await client.emitTelemetry({ score: 2000, elapsedMs: 1210, state: "finished", checkpoint: "8/12" });
    expect(sent.length).toBe(3);
    expect(sent[2].state).toBe("finished");
  });

  test("delta polling skips unchanged param maps and delivers queued declarative actions", async () => {
    const actionsReceived: any[] = [];
    let pollStep = 0;
    const mockFetch = async (url: string) => {
      const u = new URL(url);
      if (u.pathname === "/v1/live/params") {
        pollStep++;
        if (pollStep === 1) {
          expect(u.searchParams.get("sinceVersion")).toBe("2");
          return new Response(JSON.stringify({ ok: true, unchanged: true }), { status: 200 });
        }
        return new Response(
          JSON.stringify({ ok: true, gameId: "swingverse", version: 2, params: { gravity: 0.85 }, actions: [{ actionId: "restart-drop", issuedAtMs: 1234 }] }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const client = new CapslockClient({ gameId: "swingverse", fetch: mockFetch as any });
    client.connected = true;
    client.paramsVersion = 2;
    client.onAction((a) => actionsReceived.push(a));

    const r1 = await client.pollParamsOnce();
    expect(r1?.unchanged).toBe(true);
    expect(actionsReceived.length).toBe(0);

    await client.pollParamsOnce();
    expect(actionsReceived.length).toBe(1);
    expect(actionsReceived[0].actionId).toBe("restart-drop");
  });

  test("SHA-256 portable GhostReceipt verifies offline and rejects tampering", async () => {
    const receipt = await createGhostReceipt({
      gameId: "swingverse",
      seed: "2026-12-24",
      player: "Kai Sato",
      score: 14820,
      elapsedMs: 38420,
      checkpoints: [4200, 9100, 14800],
      issuedAt: "2026-12-24T12:00:00Z",
    });
    expect(receipt.digest).toStartWith("sha256:");
    expect(await verifyGhostReceipt(receipt)).toBe(true);
    expect(await verifyGhostReceipt({ ...receipt, score: 999999 })).toBe(false);
  });
});

describe("capslock-spec CLI Conformance", () => {
  const CLI_PATH = join(import.meta.dir, "../bin/capslock-spec.js");

  test("CLI validates a valid example manifest with exit code 0", () => {
    const proc = Bun.spawnSync(["bun", CLI_PATH, "validate", join(EXAMPLES_DIR, "swingverse.capslock.json")]);
    expect(proc.exitCode).toBe(0);
    expect(proc.stdout.toString()).toContain("PASS");
  });

  test("CLI init outputs a valid capslock/0.1 JSON manifest and portal prints canonical URI", async () => {
    const initProc = Bun.spawnSync(["bun", CLI_PATH, "init", "neon-drift", "Neon Drift", "https://neondrift.app/"]);
    expect(initProc.exitCode).toBe(0);
    const parsed = JSON.parse(initProc.stdout.toString());
    expect(validateManifest(parsed).ok).toBe(true);
    expect(parsed.portal).toBe("capslock://join/neon-drift/{roomId}");

    const portalProc = Bun.spawnSync(["bun", CLI_PATH, "portal", "ghost", "hexgl", "gh_lap1"]);
    expect(portalProc.exitCode).toBe(0);
    expect(portalProc.stdout.toString().trim()).toBe("capslock://ghost/hexgl/gh_lap1");

    const receiptProc = Bun.spawnSync(["bun", CLI_PATH, "receipt", "swingverse", "2026-12-24", "Kai", "14820", "38420"]);
    expect(receiptProc.exitCode).toBe(0);
    const recObj = JSON.parse(receiptProc.stdout.toString());
    expect(await verifyGhostReceipt(recObj)).toBe(true);
  });
});
