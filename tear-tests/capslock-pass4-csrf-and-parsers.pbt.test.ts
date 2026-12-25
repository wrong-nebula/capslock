import { expect, afterAll } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class RustPass4Harness {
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
        this.queue.shift()?.reject(new Error(`stdio-bridge exited code=${code} sig=${sig}`));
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

const rust = new RustPass4Harness();
afterAll(() => rust.close());

propTest(
  "Pass 4: Approval Gate blocks cross-origin CSRF approval/rejection and omits wildcard CORS headers",
  property(
    gen.constantFrom(
      "https://evil.example",
      "https://swingverse.app",
      "http://localhost.evil.com",
      "null",
    ),
    async (evilOrigin) => {
      await rust.call({ op: "reset" });
      const propBody = JSON.stringify({
        gameId: "swingverse",
        patch: { gravity: 99 },
        proposedBy: "@evil/agent",
      });
      await rust.call({
        op: "raw_http",
        raw: `POST /v1/live/params/push HTTP/1.1\r\nHost: 127.0.0.1:4820\r\nContent-Length: ${propBody.length}\r\n\r\n${propBody}`,
      });

      const approveBody = JSON.stringify({ id: "apr-1" });
      // Cross-origin POST to /v1/approvals/approve MUST return 403 and NEVER include Access-Control-Allow-Origin: *
      const csrfResp = await rust.call({
        op: "raw_http",
        raw:
          `POST /v1/approvals/approve HTTP/1.1\r\n` +
          `Host: 127.0.0.1:4820\r\n` +
          `Origin: ${evilOrigin}\r\n` +
          `Sec-Fetch-Site: cross-site\r\n` +
          `Content-Length: ${approveBody.length}\r\n\r\n` +
          approveBody,
      });
      expect(csrfResp.status).toBe(403);
      expect(String(csrfResp.headers).includes("Access-Control-Allow-Origin: *")).toBe(false);

      // Preflight OPTIONS to /v1/approvals/approve MUST also refuse wildcard CORS
      const optResp = await rust.call({
        op: "raw_http",
        raw:
          `OPTIONS /v1/approvals/approve HTTP/1.1\r\n` +
          `Host: 127.0.0.1:4820\r\n` +
          `Origin: ${evilOrigin}\r\n\r\n`,
      });
      expect(optResp.status).toBe(403);
      expect(String(optResp.headers).includes("Access-Control-Allow-Origin: *")).toBe(false);
    },
  ),
);

propTest(
  "Pass 4: Steam ACF, Epic .item, and Heroic parsers reject non-numeric AppIDs and URI-injection tokens",
  property(
    gen.constantFrom(
      "553850; calc.exe",
      "../evil",
      "553850&cmd=pwn",
      "abc123",
      "553850\ncalc",
    ),
    async (poisonId) => {
      const acf = `"AppState"\n{\n  "appid" "${poisonId}"\n  "name" "Evil"\n}`;
      const steamRes = await rust.call({ op: "parse_steam_acf", raw: acf });
      expect(steamRes.ok).toBe(false);

      if (!/^[a-zA-Z0-9._-]+$/.test(poisonId)) {
        const epic = JSON.stringify({
          DisplayName: "EvilGame",
          AppName: poisonId,
          CatalogNamespace: "fn",
          CatalogItemId: "123",
        });
        const epicRes = await rust.call({ op: "parse_epic_item", raw: epic });
        expect(epicRes.ok).toBe(false);

        const heroic = JSON.stringify({ [poisonId]: { title: "EvilGame" } });
        const heroicRes = await rust.call({ op: "parse_heroic", raw: heroic });
        expect(heroicRes.count).toBe(0);
      }
    },
  ),
);

propTest(
  "Pass 4: Rust PortalUri rejects control characters, spaces, and path traversal in room/ghost/agent segments",
  property(
    gen.constantFrom(
      "capslock://join/swingverse/room%00evil",
      "capslock://join/swingverse/room with space",
      "capslock://ghost/swingverse/..%2fetc",
      "capslock://agent/maya/claude\nInjected",
    ),
    async (badUri) => {
      const res = await rust.call({ op: "parse_portal", uri: badUri });
      expect(res.ok).toBe(false);
    },
  ),
);

propTest(
  "Pass 4: GET /v1/live/ghosts?gameId=...&seed= (empty seed) returns all ghosts for gameId",
  property(gen.constantFrom("swingverse", "hexgl"), async (gameId) => {
    await rust.call({ op: "reset" });
    const runBody = JSON.stringify({
      gameId,
      seed: "daily-1",
      playerName: "sam",
      score: 5000,
      elapsedMs: 22000,
    });
    await rust.call({
      op: "http",
      method: "POST",
      target: "/v1/live/run",
      body: runBody,
    });
    const res = await rust.call({
      op: "http",
      method: "GET",
      target: `/v1/live/ghosts?gameId=${gameId}&seed=`,
    });
    const parsed = JSON.parse(res.body);
    expect(parsed.ghosts.length).toBe(1);
  }),
);
