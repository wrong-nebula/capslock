import { expect, afterAll } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { validateIncomingFrame, type PeerMeta } from "../party-relay/src/protocol.ts";
import { optimizeOpusSdp, sdpContainsVideo } from "../party-relay/src/voice-sdp.ts";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));
const OVERLAY_RS = readFileSync(
  fileURLToPath(new URL("../crates/capslock-core/src/overlay_ui.rs", import.meta.url)),
  "utf8",
);

class RustPass3Harness {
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

const rust = new RustPass3Harness();
afterAll(() => rust.close());

const PEER: PeerMeta = {
  peerId: "peer-sam",
  roomId: "squad-1",
  name: "Sam",
  surface: "desktop",
  activity: "Playing Swingverse",
  joinedAt: 1_700_000_000_000,
};

propTest(
  "Pass 3: Embedded overlay UI escapes all telemetry fields and avoids inline onclick handlers",
  property(gen.constantFrom("telemetry", "approvals", "window-open"), () => {
    // Telemetry rendering must NEVER interpolate raw unescaped t.gameId / t.checkpoint / t.state into innerHTML
    expect(OVERLAY_RS.includes("${t.gameId}")).toBe(false);
    expect(OVERLAY_RS.includes("${t.checkpoint}")).toBe(false);
    expect(OVERLAY_RS.includes("${t.state")).toBe(false);
    // Approvals must NOT use inline onclick="..." JS string interpolation
    expect(OVERLAY_RS.includes("onclick=\"decide")).toBe(false);
  }),
);

propTest(
  "Pass 3: Rust ThemePalette::to_css() prevents CSS injection from malicious Omarchy theme names",
  property(
    gen.constantFrom(
      '"; } body { background: url(https://evil.example/x); } /*',
      "tokyo\n} body { display: none; }",
      'theme\\"; color: red;',
    ),
    async (evilName) => {
      const res = await rust.call({
        op: "parse_omarchy_toml",
        name: evilName,
        raw: 'background = "#1a1b26"\naccent = "#7aa2f7"\n',
        css: true,
      });
      const css: string = res.css;
      // Only one `:root { ... }` block must exist; injected braces/semicolons/url() must never escape the string
      expect((css.match(/\{/g) || []).length).toBe(1);
      expect((css.match(/\}/g) || []).length).toBe(1);
      expect(css.includes("url(")).toBe(false);
    },
  ),
);

propTest(
  "Pass 3: Party Relay strips plaintext body on E2EE frames, requires ciphertext, and blocks unsafe targetUrl",
  property(
    gen.constantFrom(
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/passwd",
      "http://localhost.evil.com/phish",
    ),
    (badUrl) => {
      // E2EE frame with leaked plaintext body MUST strip body before storing/forwarding
      const e2eeWithLeak = validateIncomingFrame(
        JSON.stringify({
          kind: "chat",
          encrypted: true,
          ciphertext: "YWJjZGVmMTIzNDU2",
          body: "SECRET_PLAINTEXT_MUST_NOT_LEAK",
        }),
        "squad-1",
        PEER,
      );
      expect(e2eeWithLeak).not.toBeNull();
      expect(e2eeWithLeak?.body).toBeUndefined();

      // E2EE chat frame without ciphertext MUST be rejected
      const e2eeMissingCt = validateIncomingFrame(
        JSON.stringify({
          kind: "chat",
          encrypted: true,
          body: "fallback plaintext",
        }),
        "squad-1",
        PEER,
      );
      expect(e2eeMissingCt).toBeNull();

      // Ping frame with unsafe targetUrl MUST drop or reject unsafe targetUrl
      const evilPing = validateIncomingFrame(
        JSON.stringify({
          kind: "ping",
          targetUrl: badUrl,
          activity: "Join me!",
        }),
        "squad-1",
        PEER,
      );
      expect(evilPing?.targetUrl).toBeUndefined();
    },
  ),
);

propTest(
  "Pass 3: Voice SDP guards detect bare-CR m=video and never emit NaN bitrate/ptime",
  property(
    gen.constantFrom(
      "v=0\rm=video 9 UDP/TLS/RTP/SAVPF 96\r",
      "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n",
      "m=video 9 UDP/TLS/RTP/SAVPF 96",
    ),
    gen.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, -100, 0, 5000),
    (videoSdp, badNum) => {
      expect(sdpContainsVideo(videoSdp)).toBe(true);
      const audioSdp = [
        "v=0",
        "m=audio 9 UDP/TLS/RTP/SAVPF 111",
        "a=rtpmap:111 opus/48000/2",
        "a=fmtp:111 minptime=10",
      ].join("\r\n") + "\r\n";
      const out = optimizeOpusSdp(audioSdp, {
        maxBitrateKbps: badNum,
        ptimeMs: badNum,
      });
      expect(out.includes("NaN")).toBe(false);
      expect(out.includes("Infinity")).toBe(false);
    },
  ),
);
