import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class RustBridgeProc {
  private proc = spawn(BIN_PATH, ["stdio-bridge"], { stdio: ["pipe", "pipe", "ignore"] });
  private pending: Array<(line: string) => void> = [];

  constructor() {
    const rl = createInterface({ input: this.proc.stdout });
    rl.on("line", (line) => {
      const resolve = this.pending.shift();
      if (resolve) resolve(line);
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
    let parsed: any = null;
    try {
      parsed = JSON.parse(res.body);
    } catch {
      parsed = null;
    }
    return { status: res.status, json: parsed };
  }

  async reset() {
    await this.send({ op: "reset" });
  }

  close() {
    this.proc.kill();
  }
}

let sharedProc: RustBridgeProc | null = null;
function getProc(): RustBridgeProc {
  if (!sharedProc) {
    sharedProc = new RustBridgeProc();
    process.on("exit", () => sharedProc?.close());
  }
  return sharedProc;
}

type Act =
  | { op: "session"; gameId: string; defaultGravity: number }
  | { op: "humanPush"; gameId: string; gravity: number }
  | { op: "agentPropose"; gameId: string; gravity: number }
  | { op: "decideApproval"; idx: number; approve: boolean }
  | { op: "enqueueAction"; gameId: string; actionId: string }
  | { op: "deltaPoll"; gameId: string }
  | { op: "checkWaybar" };

interface Reply {
  op: Act["op"];
  ok: boolean;
  unchanged?: boolean;
  version?: number;
  gravity?: number;
  actions?: string[];
  approvalId?: string;
  waybarClass?: string;
  waybarTooltip?: string;
}

interface Snap {
  pendingApprovals: number;
  waybarClass: string;
  waybarTooltip: string;
}

interface ApprovalModel {
  id: string;
  gameId: string;
  gravity: number;
  status: "pending" | "approved" | "rejected";
}

interface GameModel {
  version: number;
  gravity: number | undefined;
  lastPolledVersion: number | null;
  queuedActions: string[];
}

interface State {
  games: Record<string, GameModel>;
  approvals: ApprovalModel[];
  nextSeq: number;
}

interface Harness {
  proc: RustBridgeProc;
  lastPolled: Record<string, number>;
  approvalIds: string[];
}

function ensureGame(s: State, gameId: string): GameModel {
  if (!s.games[gameId]) {
    s.games[gameId] = { version: 0, gravity: undefined, lastPolledVersion: null, queuedActions: [] };
  }
  return s.games[gameId];
}

const rustBridgeHost = host<Harness, Act, Reply, Snap>({
  async open() {
    const proc = new RustBridgeProc();
    return { proc, lastPolled: {}, approvalIds: [] };
  },
  close(app) {
    app.proc.close();
  },
  async act(app, a): Promise<Reply> {
    switch (a.op) {
      case "session": {
        const r = await app.proc.http(
          "POST",
          "/v1/live/session",
          JSON.stringify({
            gameId: a.gameId,
            title: a.gameId,
            tunables: [{ key: "gravity", value: a.defaultGravity }],
          }),
        );
        app.lastPolled[a.gameId] = r.json.version;
        return {
          op: "session",
          ok: Boolean(r.json?.ok),
          version: r.json?.version,
          gravity: r.json?.params?.gravity,
        };
      }
      case "humanPush": {
        const r = await app.proc.http(
          "POST",
          "/v1/live/params/push",
          JSON.stringify({ gameId: a.gameId, patch: { gravity: a.gravity } }),
        );
        return {
          op: "humanPush",
          ok: Boolean(r.json?.ok),
          version: r.json?.version,
          gravity: r.json?.params?.gravity,
        };
      }
      case "agentPropose": {
        const r = await app.proc.http(
          "POST",
          "/v1/live/params/push",
          JSON.stringify({
            gameId: a.gameId,
            patch: { gravity: a.gravity },
            proposedBy: "@maya/claude",
            reason: "Low-G tuning",
          }),
        );
        if (r.json?.approvalId) app.approvalIds.push(r.json.approvalId);
        return {
          op: "agentPropose",
          ok: r.json?.status === "awaiting_approval",
          approvalId: r.json?.approvalId,
        };
      }
      case "decideApproval": {
        const id = app.approvalIds[a.idx] ?? "apr-missing";
        const endpoint = a.approve ? "/v1/approvals/approve" : "/v1/approvals/reject";
        const r = await app.proc.http("POST", endpoint, JSON.stringify({ id }));
        return { op: "decideApproval", ok: Boolean(r.json?.ok), approvalId: id };
      }
      case "enqueueAction": {
        const r = await app.proc.http(
          "POST",
          "/v1/live/action",
          JSON.stringify({ gameId: a.gameId, actionId: a.actionId }),
        );
        return { op: "enqueueAction", ok: Boolean(r.json?.ok) };
      }
      case "deltaPoll": {
        const since = app.lastPolled[a.gameId];
        const qs =
          since !== undefined
            ? `/v1/live/params?gameId=${a.gameId}&sinceVersion=${since}`
            : `/v1/live/params?gameId=${a.gameId}`;
        const r = await app.proc.http("GET", qs);
        if (!r.json?.unchanged && typeof r.json?.version === "number") {
          app.lastPolled[a.gameId] = r.json.version;
        }
        return {
          op: "deltaPoll",
          ok: Boolean(r.json?.ok),
          unchanged: Boolean(r.json?.unchanged),
          version: r.json?.version,
          gravity: r.json?.params?.gravity,
          actions: Array.isArray(r.json?.actions) ? r.json.actions.map((x: any) => x.actionId) : [],
        };
      }
      case "checkWaybar": {
        const r = await app.proc.http("GET", "/v1/waybar");
        return {
          op: "checkWaybar",
          ok: r.status === 200 && Boolean(r.json),
          waybarClass: r.json?.class,
          waybarTooltip: r.json?.tooltip,
        };
      }
    }
  },
  async observe(app): Promise<Snap> {
    const [st, wb] = await Promise.all([
      app.proc.http("GET", "/v1/state"),
      app.proc.http("GET", "/v1/waybar"),
    ]);
    return {
      pendingApprovals: Number(st.json?.pendingApprovals ?? 0),
      waybarClass: String(wb.json?.class ?? ""),
      waybarTooltip: String(wb.json?.tooltip ?? ""),
    };
  },
});

export default test<Act, State, { bridge: typeof rustBridgeHost }>({
  id: "capslock-rust-bridge-state-machine",
  maxSteps: 16,
  hosts: { bridge: rustBridgeHost },
  state: () => ({ games: {}, approvals: [], nextSeq: 1 }),

  choices(w): Choice<Act>[] {
    const list: Choice<Act>[] = [
      choice<Act>({ op: "session", gameId: "swingverse", defaultGravity: 1.0 }, 2),
      choice<Act>({ op: "session", gameId: "hexgl", defaultGravity: 0.9 }, 1),
      choice<Act>({ op: "humanPush", gameId: "swingverse", gravity: 0.75 }, 2),
      choice<Act>({ op: "humanPush", gameId: "hexgl", gravity: 1.25 }, 1),
      choice<Act>({ op: "agentPropose", gameId: "swingverse", gravity: 0.6 }, 3),
      choice<Act>({ op: "enqueueAction", gameId: "swingverse", actionId: "restart-run" }, 2),
      choice<Act>({ op: "enqueueAction", gameId: "swingverse", actionId: "spawn-orb" }, 2),
      choice<Act>({ op: "deltaPoll", gameId: "swingverse" }, 4),
      choice<Act>({ op: "deltaPoll", gameId: "hexgl" }, 2),
      choice<Act>({ op: "checkWaybar" }, 2),
    ];
    for (let idx = 0; idx < Math.min(w.state.approvals.length, 4); idx++) {
      list.push(choice<Act>({ op: "decideApproval", idx, approve: true }, 2));
      list.push(choice<Act>({ op: "decideApproval", idx, approve: false }, 2));
    }
    return list;
  },

  act(w, a) {
    w.hosts.bridge.send(a);
  },

  reply(w, sent, reply) {
    const s = w.state;
    const action = sent.action;
    switch (action.op) {
      case "session": {
        const g = ensureGame(s, action.gameId);
        if (g.gravity === undefined) {
          g.gravity = action.defaultGravity;
          g.version += 1;
        }
        g.lastPolledVersion = g.version;
        assert(reply.ok, "session-ok", "session registration failed");
        assert(
          reply.version === g.version,
          "session-version-sync",
          `expected session version ${g.version}, got ${reply.version}`,
        );
        assert(
          reply.gravity === g.gravity,
          "session-gravity-match",
          `expected gravity ${g.gravity}, got ${reply.gravity}`,
        );
        break;
      }
      case "humanPush": {
        const g = ensureGame(s, action.gameId);
        g.gravity = action.gravity;
        g.version += 1;
        assert(reply.ok, "human-push-ok", "human push failed");
        assert(
          reply.version === g.version,
          "human-push-version",
          `expected v${g.version}, got v${reply.version}`,
        );
        break;
      }
      case "agentPropose": {
        const id = `apr-${s.nextSeq++}`;
        s.approvals.push({
          id,
          gameId: action.gameId,
          gravity: action.gravity,
          status: "pending",
        });
        assert(reply.ok, "agent-propose-gated", "agent proposal was not routed to approval gate");
        assert(
          reply.approvalId === id,
          "approval-id-seq",
          `expected ${id}, got ${reply.approvalId}`,
        );
        break;
      }
      case "decideApproval": {
        const item = s.approvals[action.idx];
        if (!item || item.status !== "pending") {
          assert(
            reply.ok === false,
            "approval-exact-once",
            `re-deciding already-${item?.status ?? "missing"} approval ${item?.id} returned ok=true`,
          );
        } else {
          item.status = action.approve ? "approved" : "rejected";
          assert(reply.ok === true, "approval-decide-ok", `deciding pending ${item.id} failed`);
          if (action.approve) {
            const g = ensureGame(s, item.gameId);
            g.gravity = item.gravity;
            g.version += 1;
          }
        }
        break;
      }
      case "enqueueAction": {
        const g = ensureGame(s, action.gameId);
        if (g.queuedActions.length >= 32) g.queuedActions.shift();
        g.queuedActions.push(action.actionId);
        assert(reply.ok, "enqueue-action-ok", "enqueueAction failed");
        break;
      }
      case "deltaPoll": {
        const g = ensureGame(s, action.gameId);
        const expectedUnchanged = g.lastPolledVersion === g.version && g.queuedActions.length === 0;
        assert(reply.ok, "delta-poll-ok", "deltaPoll failed");
        assert(
          Boolean(reply.unchanged) === expectedUnchanged,
          "delta-unchanged-exact",
          `expected unchanged=${expectedUnchanged}, got ${reply.unchanged} (lastPolled=${g.lastPolledVersion}, serverV=${g.version}, actions=${g.queuedActions.length})`,
        );
        if (!expectedUnchanged) {
          assert(
            reply.version === g.version,
            "delta-version-exact",
            `expected v${g.version}, got v${reply.version}`,
          );
          assert(
            reply.gravity === g.gravity,
            "delta-gravity-exact",
            `expected gravity ${g.gravity}, got ${reply.gravity}`,
          );
          assert(
            JSON.stringify(reply.actions) === JSON.stringify(g.queuedActions),
            "delta-actions-fifo",
            `expected actions ${JSON.stringify(g.queuedActions)}, got ${JSON.stringify(reply.actions)}`,
          );
          g.queuedActions = [];
          g.lastPolledVersion = g.version;
        }
        break;
      }
      case "checkWaybar": {
        assert(reply.ok, "waybar-ok", "waybar endpoint failed");
        assert(
          !reply.waybarTooltip?.includes("\\n"),
          "waybar-tooltip-real-newlines",
          `waybar tooltip has literal double-escaped \\n: ${reply.waybarTooltip}`,
        );
        break;
      }
    }
  },

  check(w) {
    const pendingModel = w.state.approvals.filter((a) => a.status === "pending").length;
    const snap = w.snapshots.bridge;
    w.collect(pendingModel > 0 ? "approval-gated" : "clear");
    assert(
      snap.pendingApprovals === pendingModel,
      "pending-approval-count-match",
      `model pending=${pendingModel}, rust bridge pending=${snap.pendingApprovals}`,
    );
    if (pendingModel > 0) {
      assert(
        snap.waybarClass === "warning",
        "waybar-warning-when-gated",
        `expected waybar class=warning with ${pendingModel} pending approvals, got ${snap.waybarClass}`,
      );
    }
    assert(
      !snap.waybarTooltip.includes("\\n"),
      "waybar-tooltip-no-double-escape",
      `waybar tooltip contains literal backslash-n: ${snap.waybarTooltip}`,
    );
  },
});
