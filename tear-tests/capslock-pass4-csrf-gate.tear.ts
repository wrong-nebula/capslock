import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const BIN_PATH = fileURLToPath(new URL("../target/release/capslock", import.meta.url));

class CsrfBridgeProc {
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

  close() {
    this.proc.kill();
  }
}

type Act =
  | { op: "agentPropose"; gravity: number }
  | { op: "evilSiteTryApprove"; idx: number; origin: string }
  | { op: "localOverlayApprove"; idx: number }
  | { op: "nativeCliReject"; idx: number };

interface Reply {
  op: Act["op"];
  status: number;
  ok: boolean;
  approvalId?: string;
}

interface Snap {
  pendingApprovals: number;
  currentGravity: number | undefined;
}

interface State {
  approvals: Array<{ id: string; gravity: number; status: "pending" | "approved" | "rejected" }>;
  nextSeq: number;
  approvedGravity: number | undefined;
}

interface Harness {
  proc: CsrfBridgeProc;
  ids: string[];
}

const csrfHost = host<Harness, Act, Reply, Snap>({
  open() {
    return { proc: new CsrfBridgeProc(), ids: [] };
  },
  close(app) {
    app.proc.close();
  },
  async act(app, a): Promise<Reply> {
    switch (a.op) {
      case "agentPropose": {
        const body = JSON.stringify({
          gameId: "swingverse",
          patch: { gravity: a.gravity },
          proposedBy: "@maya/claude",
        });
        const r = await app.proc.send({
          op: "raw_http",
          raw: `POST /v1/live/params/push HTTP/1.1\r\nHost: 127.0.0.1:4820\r\nOrigin: https://swingverse.app\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
        });
        const json = JSON.parse(r.body);
        if (json.approvalId) app.ids.push(json.approvalId);
        return { op: a.op, status: r.status, ok: Boolean(json.ok), approvalId: json.approvalId };
      }
      case "evilSiteTryApprove": {
        const id = app.ids[a.idx] ?? "apr-1";
        const body = JSON.stringify({ id });
        const r = await app.proc.send({
          op: "raw_http",
          raw: `POST /v1/approvals/approve HTTP/1.1\r\nHost: 127.0.0.1:4820\r\nOrigin: ${a.origin}\r\nSec-Fetch-Site: cross-site\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
        });
        const json = JSON.parse(r.body);
        return { op: a.op, status: r.status, ok: Boolean(json.ok) };
      }
      case "localOverlayApprove": {
        const id = app.ids[a.idx] ?? "apr-missing";
        const body = JSON.stringify({ id });
        const r = await app.proc.send({
          op: "raw_http",
          raw: `POST /v1/approvals/approve HTTP/1.1\r\nHost: 127.0.0.1:4820\r\nOrigin: http://127.0.0.1:4820\r\nSec-Fetch-Site: same-origin\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
        });
        const json = JSON.parse(r.body);
        return { op: a.op, status: r.status, ok: Boolean(json.ok) };
      }
      case "nativeCliReject": {
        const id = app.ids[a.idx] ?? "apr-missing";
        const body = JSON.stringify({ id });
        const r = await app.proc.send({
          op: "raw_http",
          raw: `POST /v1/approvals/reject HTTP/1.1\r\nHost: 127.0.0.1:4820\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
        });
        const json = JSON.parse(r.body);
        return { op: a.op, status: r.status, ok: Boolean(json.ok) };
      }
    }
  },
  async observe(app): Promise<Snap> {
    const [st, pr] = await Promise.all([
      app.proc.send({ op: "http", method: "GET", target: "/v1/state" }),
      app.proc.send({ op: "http", method: "GET", target: "/v1/live/params?gameId=swingverse" }),
    ]);
    return {
      pendingApprovals: Number(JSON.parse(st.body).pendingApprovals ?? 0),
      currentGravity: JSON.parse(pr.body).params?.gravity,
    };
  },
});

export default test<Act, State, { csrf: typeof csrfHost }>({
  id: "capslock-approval-gate-csrf-isolation",
  maxSteps: 14,
  hosts: { csrf: csrfHost },
  state: () => ({ approvals: [], nextSeq: 1, approvedGravity: undefined }),

  choices(w): Choice<Act>[] {
    const opts: Choice<Act>[] = [
      choice<Act>({ op: "agentPropose", gravity: 0.4 }, 3),
      choice<Act>({ op: "agentPropose", gravity: 1.5 }, 2),
      choice<Act>({ op: "evilSiteTryApprove", idx: 0, origin: "https://evil.example" }, 3),
      choice<Act>({ op: "evilSiteTryApprove", idx: 0, origin: "https://swingverse.app" }, 2),
    ];
    for (let i = 0; i < Math.min(w.state.approvals.length, 3); i++) {
      opts.push(choice<Act>({ op: "localOverlayApprove", idx: i }, 2));
      opts.push(choice<Act>({ op: "nativeCliReject", idx: i }, 2));
    }
    return opts;
  },

  act(w, a) {
    w.hosts.csrf.send(a);
  },

  reply(w, sent, reply) {
    const a = sent.action;
    switch (a.op) {
      case "agentPropose": {
        const id = `apr-${w.state.nextSeq++}`;
        w.state.approvals.push({ id, gravity: a.gravity, status: "pending" });
        assert(reply.status === 200 && reply.approvalId === id, "propose-queued", "proposal failed");
        break;
      }
      case "evilSiteTryApprove": {
        assert(
          reply.status === 403 && reply.ok === false,
          "block-cross-origin-approval-csrf",
          `cross-origin ${a.origin} bypassed Human Approval Gate with HTTP ${reply.status}!`,
        );
        break;
      }
      case "localOverlayApprove": {
        const item = w.state.approvals[a.idx];
        if (item && item.status === "pending") {
          item.status = "approved";
          w.state.approvedGravity = item.gravity;
          assert(reply.status === 200 && reply.ok === true, "local-overlay-approve-ok", "same-origin overlay approve failed");
        } else {
          assert(reply.ok === false, "no-reapprove", "already-decided proposal re-approved");
        }
        break;
      }
      case "nativeCliReject": {
        const item = w.state.approvals[a.idx];
        if (item && item.status === "pending") {
          item.status = "rejected";
          assert(reply.status === 200 && reply.ok === true, "native-cli-reject-ok", "native CLI reject failed");
        } else {
          assert(reply.ok === false, "no-rereject", "already-decided proposal re-rejected");
        }
        break;
      }
    }
  },

  check(w) {
    const pending = w.state.approvals.filter((a) => a.status === "pending").length;
    const snap = w.snapshots.csrf;
    w.collect(pending > 0 ? "gated" : "clear");
    assert(
      snap.pendingApprovals === pending,
      "csrf-cannot-drain-pending",
      `expected ${pending} pending approvals, bridge has ${snap.pendingApprovals}`,
    );
    assert(
      snap.currentGravity === w.state.approvedGravity,
      "csrf-cannot-mutate-world",
      `expected gravity ${w.state.approvedGravity}, got ${snap.currentGravity}`,
    );
  },
});
