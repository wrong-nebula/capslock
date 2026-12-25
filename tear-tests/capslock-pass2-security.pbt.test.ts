import { expect, afterAll } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import {
  createGhostReceipt,
  verifyGhostReceipt,
  parsePortalURI,
  validateManifest,
} from "../sdk/js/capslock-sdk.js";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class RustFuzzHarness {
  private proc = spawn(BIN_PATH, ["stdio-bridge"], { stdio: ["pipe", "pipe", "ignore"] });
  private queue: Array<{ resolve: (line: string) => void; reject: (err: Error) => void }> = [];

  constructor() {
    const rl = createInterface({ input: this.proc.stdout });
    rl.on("line", (line) => {
      const cb = this.queue.shift();
      if (cb) cb.resolve(line);
    });
    this.proc.on("exit", (code, sig) => {
      while (this.queue.length > 0) {
        this.queue.shift()?.reject(new Error(`capslock stdio-bridge exited (code=${code}, sig=${sig})`));
      }
    });
  }

  call(payload: Record<string, unknown>): Promise<any> {
    return new Promise((resolve, reject) => {
      this.queue.push({
        resolve: (line) => {
          try {
            resolve(JSON.parse(line));
          } catch (err) {
            reject(err);
          }
        },
        reject,
      });
      this.proc.stdin.write(JSON.stringify(payload) + "\n");
    });
  }

  close() {
    this.proc.kill();
  }
}

const rust = new RustFuzzHarness();
afterAll(() => rust.close());

propTest(
  "Pass 2: Rust HTTP framer survives hostile Content-Length (usize::MAX) and malformed headers without crashing",
  property(
    gen.constantFrom(
      "POST /v1/live/telemetry HTTP/1.1\r\nContent-Length: 18446744073709551615\r\n\r\n{}",
      "POST /v1/live/telemetry HTTP/1.1\r\nContent-Length: 999999999999999\r\n\r\n{}",
      "POST /v1/live/telemetry HTTP/1.1\r\nContent-Length: -5\r\n\r\n{}",
      "GARBAGE_NO_CRLF",
      "   \r\n\r\n",
      "POST /v1/live/action HTTP/1.1\r\nContent-Length: 500000\r\n\r\n{\"gameId\":\"a\",\"actionId\":\"b\"}",
    ),
    async (rawReq) => {
      const res = await rust.call({ op: "raw_http", raw: rawReq });
      expect(res.ok).toBe(true);
      expect(res.status).toBe(400);
    },
  ),
);

propTest(
  "Pass 2: Rust bridge rejects unsafe portalURI in /v1/live/presence and empty gameId/actionId",
  property(
    gen.constantFrom(
      "javascript:alert(1)",
      "data:text/html,boom",
      "http://localhost.evil.com/",
      "capslock://join/swingverse/r1?relay=ws://evil.com/ws",
    ),
    async (badPortal) => {
      const pres = await rust.call({
        op: "http",
        method: "POST",
        target: "/v1/live/presence",
        body: JSON.stringify({
          gameId: "swingverse",
          world: "Sunset",
          activity: "Racing",
          portalURI: badPortal,
        }),
      });
      expect(pres.status).toBe(400);

      const emptyAct = await rust.call({
        op: "http",
        method: "POST",
        target: "/v1/live/action",
        body: JSON.stringify({ gameId: "", actionId: "" }),
      });
      expect(emptyAct.status).toBe(400);

      const emptyPatch = await rust.call({
        op: "http",
        method: "POST",
        target: "/v1/live/params/push",
        body: JSON.stringify({ gameId: "swingverse", patch: {} }),
      });
      expect(emptyPatch.status).toBe(400);
    },
  ),
);

propTest(
  "Pass 2: GhostReceipt rejects pipe-delimiter smuggling across both Rust and JS WebCrypto",
  property(
    gen.constantFrom("swing|verse", "daily|sam", "sam|9999", "2026-12-25T00:00:00Z|evil"),
    async (poison) => {
      // Craft a receipt with a pipe inside seed or player and a matching SHA-256 digest
      const poisoned = await createGhostReceipt({
        gameId: "swingverse",
        seed: poison,
        player: "sam",
        score: 100,
        elapsedMs: 5000,
        checkpoints: [2500, 5000],
        issuedAt: "2026-12-25T00:00:00Z",
      });
      // Neither JS nor Rust should accept a delimiter-smuggled receipt as valid
      const jsOk = await verifyGhostReceipt(poisoned);
      const rustRes = await rust.call({ op: "verify_receipt", receipt: poisoned });
      expect(jsOk).toBe(false);
      expect(rustRes.ok).toBe(false);
    },
  ),
);

propTest(
  "Pass 2: JS parsePortalURI never throws on malformed percent-encoding and rejects unknown actions/unsafe relays",
  property(
    gen.constantFrom(
      "capslock://join/swingverse/%E0%A4%A",
      "capslock://join/swingverse/%ZZ",
      "capslock://evil/swingverse/room",
      "capslock://join/swingverse/room?relay=ws://evil.com/ws",
      "capslock://join/swingverse/room?relay=ws://localhost.evil.com/ws",
      "javascript:alert(1)",
    ),
    (uri) => {
      let parsed: any = "THREW";
      try {
        parsed = parsePortalURI(uri);
      } catch {
        parsed = "THREW";
      }
      expect(parsed).toBeNull();
    },
  ),
);

propTest(
  "Pass 2: JS validateManifest rejects empty-host https:// and wss:// URLs",
  property(
    gen.constantFrom("https://", "https:///", "https://user@evil.com/", "http://localhost.evil.com/"),
    (badUrl) => {
      const r = validateManifest({
        spec: "capslock/0.1",
        id: "test-world",
        name: "Test World",
        launch: { url: badUrl, mode: "chrome-app" },
      });
      expect(r.ok).toBe(false);
    },
  ),
);

propTest(
  "Pass 2: Rust JSON parser round-trips arbitrary Unicode, quotes, escapes, and nested structures",
  property(
    gen.record({
      title: gen.string({ maxLength: 40 }),
      score: gen.int({ min: -100000, max: 100000 }),
      flag: gen.bool(),
      tags: gen.array(gen.string({ maxLength: 16 }), { maxLength: 5 }),
    }),
    async (obj) => {
      const raw = JSON.stringify(obj);
      const res = await rust.call({ op: "json_roundtrip", raw });
      expect(res.ok).toBe(true);
      expect(JSON.parse(res.encoded)).toEqual(obj);
    },
  ),
);
