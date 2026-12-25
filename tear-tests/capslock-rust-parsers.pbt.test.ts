import { expect, afterAll } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class SyncLikeRustHarness {
  private proc = spawn(BIN_PATH, ["stdio-bridge"], { stdio: ["pipe", "pipe", "ignore"] });
  private queue: Array<(line: string) => void> = [];

  constructor() {
    const rl = createInterface({ input: this.proc.stdout });
    rl.on("line", (line) => {
      const cb = this.queue.shift();
      if (cb) cb(line);
    });
  }

  call(payload: Record<string, unknown>): Promise<any> {
    return new Promise((resolve, reject) => {
      this.queue.push((line) => {
        try {
          resolve(JSON.parse(line));
        } catch (err) {
          reject(err);
        }
      });
      this.proc.stdin.write(JSON.stringify(payload) + "\n");
    });
  }

  close() {
    this.proc.kill();
  }
}

const rust = new SyncLikeRustHarness();
afterAll(() => rust.close());

propTest(
  "Rust manifest validator strictly rejects host-spoofed loopback and unsafe URL schemes",
  property(
    gen.constantFrom(
      "http://localhost.evil.com/",
      "http://127.0.0.1.attacker.io/play",
      "http://localhost@evil.com/",
      "https://",
      "http://example.com/",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/passwd",
      "ftp://swingverse.app/",
    ),
    async (badUrl) => {
      const manifest = JSON.stringify({
        spec: "capslock/0.1",
        id: "test-world",
        name: "Test World",
        launch: { url: badUrl, mode: "chrome-app" },
      });
      const res = await rust.call({ op: "validate_manifest", raw: manifest });
      expect(res.ok).toBe(false);
    },
  ),
);

propTest(
  "Rust manifest & portal validators reject host-spoofed ws://localhost.evil.com relays",
  property(
    gen.constantFrom(
      "ws://localhost.evil.com/ws",
      "ws://127.0.0.1.attacker.io/ws",
      "ws://relay.example.com/ws",
      "wss://",
      "http://127.0.0.1:4820/",
    ),
    async (badRelay) => {
      const manifest = JSON.stringify({
        spec: "capslock/0.1",
        id: "test-world",
        name: "Test World",
        launch: { url: "https://swingverse.app/", mode: "chrome-app" },
        relay: badRelay,
      });
      const res = await rust.call({ op: "validate_manifest", raw: manifest });
      expect(res.ok).toBe(false);

      const portalRes = await rust.call({
        op: "parse_portal",
        uri: `capslock://join/swingverse/room-1?relay=${encodeURIComponent(badRelay)}`,
      });
      expect(portalRes.ok).toBe(false);
    },
  ),
);

propTest(
  "Rust Omarchy colors.toml parser ignores comments and never extracts hex colors from comments",
  property(
    gen.string({ maxLength: 24 }).map((s) => s.replace(/[\r\n#"]/g, "")),
    gen.constantFrom("#ff0000", "#00ff00", "#123456", "#abcdef"),
    async (junk, commentHex) => {
      const toml = [
        `# accent = "${commentHex}"`,
        `background = "#1a1b26" # comment ${commentHex}`,
        `accent = "${junk}" # trailing comment ${commentHex}`,
      ].join("\n");
      const palette = await rust.call({ op: "parse_omarchy_toml", name: "fuzz", raw: toml });
      expect(palette.background).toBe("#1a1b26");
      // Comment hex must NEVER leak into accent when the actual value is invalid
      expect(palette.accent).not.toBe(commentHex);
      expect(/^#[0-9a-fA-F]{6}$/.test(palette.accent)).toBe(true);
    },
  ),
);

propTest(
  "Rust Steam VDF parser never crashes and extracts every valid quoted path",
  property(
    gen.array(
      gen.string({ minLength: 1, maxLength: 20 }).map((s) => "/games/" + s.replace(/["\\\r\n]/g, "x")),
      { minLength: 1, maxLength: 5 },
    ),
    async (paths) => {
      const unique = [...new Set(paths)];
      const body = unique
        .map((p, idx) => `"${idx}"\n{\n\t"path"\t\t"${p}"\n}`)
        .join("\n");
      const vdf = `"libraryfolders"\n{\n${body}\n}`;
      const res = await rust.call({ op: "parse_steam_vdf", raw: vdf });
      expect(res.paths).toEqual(unique);
    },
  ),
);
