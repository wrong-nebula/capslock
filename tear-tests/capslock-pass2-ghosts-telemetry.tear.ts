import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { CapslockClient, verifyGhostReceipt } from "../sdk/js/capslock-sdk.js";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class RustProc {
  private proc = spawn(BIN_PATH, ["stdio-bridge"], { stdio: ["pipe", "pipe", "ignore"] });
  private pending: Array<(line: string) => void> = [];

  constructor() {
    const rl = createInterface({ input: this.proc.stdout });
    rl.on("line", (line) => {
      const cb = this.pending.shift();
      if (cb) cb(line);
    });
  }

  send(payload: Record<string, unknown>): Promise<any> {
    return new Promise((resolve, reject) => {
      this.pending.push((line) => {
        try {
          resolve(JSON.parse(line));
        } catch (err) {
          reject(err);
        }
      });
      this.proc.stdin.write(JSON.stringify(payload) + "\n");
    });
  }

  async http(method: string, target: string, body = ""): Promise<{ status: number; json: any }> {
    const res = await this.send({ op: "http", method, target, body });
    return { status: res.status, json: res.body ? JSON.parse(res.body) : null };
  }

  close() {
    this.proc.kill();
  }
}

type Act =
  | { op: "finishRun"; gameId: string; seed: string; score: number; elapsedMs: number }
  | { op: "listGhostsViaSDK"; gameId: string; seed: string }
  | { op: "emptyPush"; gameId: string };

interface Reply {
  op: Act["op"];
  status: number;
  rank?: number;
  receiptVerified?: boolean;
  ghostCount?: number;
  topScore?: number | null;
}

interface Snap {
  totalRuns: number;
}

interface RunRec {
  score: number;
  elapsedMs: number;
}

interface State {
  runsByBucket: Record<string, RunRec[]>;
  totalRuns: number;
}

interface Harness {
  proc: RustProc;
  sdk: CapslockClient;
  totalRuns: number;
}

const interopHost = host<Harness, Act, Reply, Snap>({
  open() {
    const proc = new RustProc();
    // Wire real @capslock/sdk directly into the real compiled Rust bridge!
    const sdk = new CapslockClient({
      endpoint: "http://127.0.0.1:4820",
      fetchImpl: (async (url: string, init?: any) => {
        const u = new URL(url);
        const r = await proc.http(init?.method || "GET", u.pathname + u.search, init?.body || "");
        return {
          ok: r.status >= 200 && r.status < 300,
          status: r.status,
          json: async () => r.json,
        };
      }) as any,
    });
    return { proc, sdk, totalRuns: 0 };
  },
  close(app) {
    app.proc.close();
  },
  async act(app, a): Promise<Reply> {
    switch (a.op) {
      case "finishRun": {
        app.sdk.gameId = a.gameId;
        const r = await app.sdk.finishRun({
          score: a.score,
          elapsedMs: a.elapsedMs,
          seed: a.seed,
          playerName: "sam",
          checkpoints: [Math.floor(a.elapsedMs / 2), a.elapsedMs],
        });
        app.totalRuns += 1;
        const verified = r?.receipt ? await verifyGhostReceipt(r.receipt) : false;
        return {
          op: "finishRun",
          status: r?.ok ? 200 : 500,
          rank: r?.rank,
          receiptVerified: verified,
        };
      }
      case "listGhostsViaSDK": {
        const list = await app.sdk.listGhosts({ gameId: a.gameId, seed: a.seed });
        return {
          op: "listGhostsViaSDK",
          status: 200,
          ghostCount: list.length,
          topScore: list.length > 0 ? list[0].score : null,
        };
      }
      case "emptyPush": {
        const r = await app.proc.http(
          "POST",
          "/v1/live/params/push",
          JSON.stringify({ gameId: a.gameId, patch: {} }),
        );
        return { op: "emptyPush", status: r.status };
      }
    }
  },
  observe(app): Snap {
    return { totalRuns: app.totalRuns };
  },
});

export default test<Act, State, { interop: typeof interopHost }>({
  id: "capslock-sdk-rust-ghosts-and-seed-ranking",
  maxSteps: 14,
  hosts: { interop: interopHost },
  state: () => ({ runsByBucket: {}, totalRuns: 0 }),

  choices(): Choice<Act>[] {
    return [
      choice<Act>({ op: "finishRun", gameId: "swingverse", seed: "seed-a", score: 12000, elapsedMs: 38000 }, 2),
      choice<Act>({ op: "finishRun", gameId: "swingverse", seed: "seed-a", score: 8500, elapsedMs: 44000 }, 2),
      choice<Act>({ op: "finishRun", gameId: "swingverse", seed: "seed-b", score: 4000, elapsedMs: 52000 }, 3),
      choice<Act>({ op: "finishRun", gameId: "hexgl", seed: "seed-a", score: 20000, elapsedMs: 30000 }, 2),
      choice<Act>({ op: "listGhostsViaSDK", gameId: "swingverse", seed: "seed-a" }, 3),
      choice<Act>({ op: "listGhostsViaSDK", gameId: "swingverse", seed: "seed-b" }, 3),
      choice<Act>({ op: "emptyPush", gameId: "swingverse" }, 1),
    ];
  },

  act(w, a) {
    w.hosts.interop.send(a);
  },

  reply(w, sent, reply) {
    const a = sent.action;
    switch (a.op) {
      case "finishRun": {
        const key = `${a.gameId}::${a.seed}`;
        const bucket = (w.state.runsByBucket[key] ||= []);
        bucket.push({ score: a.score, elapsedMs: a.elapsedMs });
        bucket.sort((x, y) => y.score - x.score || x.elapsedMs - y.elapsedMs);
        w.state.totalRuns += 1;
        const expectedRank =
          bucket.findIndex((r) => r.score === a.score && r.elapsedMs === a.elapsedMs) + 1;
        assert(
          reply.receiptVerified === true,
          "cross-lang-receipt-verified",
          "Rust-emitted GhostReceipt failed WebCrypto verification in @capslock/sdk",
        );
        assert(
          reply.rank === expectedRank,
          "rank-isolated-per-seed",
          `expected seed-scoped rank ${expectedRank} for ${key}, got ${reply.rank}`,
        );
        break;
      }
      case "listGhostsViaSDK": {
        const key = `${a.gameId}::${a.seed}`;
        const bucket = w.state.runsByBucket[key] || [];
        assert(
          reply.ghostCount === bucket.length,
          "sdk-list-ghosts-reads-rust-daemon",
          `@capslock/sdk listGhosts() returned ${reply.ghostCount} for ${key}, expected ${bucket.length}`,
        );
        if (bucket.length > 0) {
          assert(
            reply.topScore === bucket[0].score,
            "sdk-list-ghosts-sorted",
            `expected top score ${bucket[0].score}, got ${reply.topScore}`,
          );
        }
        break;
      }
      case "emptyPush": {
        assert(
          reply.status === 400,
          "reject-empty-param-patch",
          `empty param patch returned HTTP ${reply.status} instead of 400`,
        );
        break;
      }
    }
  },

  check(w) {
    w.collect(w.state.totalRuns > 0 ? "has-ghosts" : "empty");
    assert(w.snapshots.interop.totalRuns === w.state.totalRuns, "run-count-sync", "run count mismatch");
  },
});
