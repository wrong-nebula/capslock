import { assert, choice, expect, host, test, type Choice } from "@anomaly/tear/mbt";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shiftLiveSource = readFileSync(
  fileURLToPath(new URL("../web-sdk/capslock-live.js", import.meta.url)),
  "utf8",
);

type Act =
  | { op: "serverPush"; gravity: number }
  | { op: "poll"; delayTicks: number }
  | { op: "proposeAndApprove"; gravity: number };

interface Reply {
  op: string;
  observedVersion: number;
  appliedVersion: number;
  clientGravity: number;
}

interface Snap {
  serverVersion: number;
  serverGravity: number;
  clientVersion: number;
  clientGravity: number;
  maxClientVersionSeen: number;
}

interface State {
  maxVersionApplied: number;
  versionGravityMap: Record<string, number>;
}

interface LiveHarness {
  shiftLive: any;
  serverVersion: number;
  serverGravity: number;
  maxClientVersionSeen: number;
  pollWithDelay(delayTicks: number): Promise<Reply>;
  serverPush(gravity: number): Reply;
  proposeAndApprove(gravity: number): Promise<Reply>;
}

function createFreshShiftLive(plantBug: boolean): LiveHarness {
  const sandbox: Record<string, any> = {
    location: { hostname: "meshy.land", pathname: "/world/arena", href: "https://meshy.land/world/arena" },
    document: {
      title: "Meshy Arena",
      querySelectorAll: () => [],
      querySelector: () => null,
      currentScript: null,
    },
    performance: { now: () => 1000 },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  let serverVersion = 1;
  let serverGravity = 0.85;
  let maxClientVersionSeen = -1;

  // Execute the REAL web-sdk/shift-live.js inside an isolated function scope
  const loader = new Function(
    "window",
    "globalThis",
    "location",
    "document",
    "performance",
    "console",
    "setInterval",
    "clearInterval",
    "fetch",
    shiftLiveSource + "\nreturn window.ShiftLive;",
  );

  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ ok: true, version: serverVersion, params: { gravity: serverGravity } }),
  });

  const shiftLive = loader(
    sandbox,
    sandbox,
    sandbox.location,
    sandbox.document,
    sandbox.performance,
    sandbox.console,
    sandbox.setInterval,
    sandbox.clearInterval,
    mockFetch,
  );

  if (plantBug) {
    // Explicit --plant-bug mode to prove the model test detects version regression even after the real fix
    shiftLive._applyParamResponse = function (data: any) {
      if (!data || typeof data.version !== "number") return;
      if (data.version === this.paramsVersion) return;
      this.paramsVersion = data.version;
      if (data.params && typeof data.params === "object") {
        this.params = { ...this.params, ...data.params };
      }
    };
  }

  // Initial sync at v1
  shiftLive._applyParamResponse({ ok: true, version: serverVersion, params: { gravity: serverGravity } });
  maxClientVersionSeen = shiftLive.paramsVersion;

  return {
    shiftLive,
    get serverVersion() {
      return serverVersion;
    },
    get serverGravity() {
      return serverGravity;
    },
    get maxClientVersionSeen() {
      return maxClientVersionSeen;
    },
    serverPush(gravity: number): Reply {
      serverVersion += 1;
      serverGravity = gravity;
      return {
        op: "serverPush",
        observedVersion: serverVersion,
        appliedVersion: shiftLive.paramsVersion,
        clientGravity: shiftLive.params.gravity,
      };
    },
    async pollWithDelay(delayTicks: number): Promise<Reply> {
      // Snapshot server payload at request time, then yield microtasks so a concurrent
      // faster poll or push can finish first (reproducing real out-of-order HTTP responses)
      const capturedVersion = serverVersion;
      const capturedGravity = serverGravity;
      for (let i = 0; i < delayTicks; i++) {
        await Promise.resolve();
      }
      shiftLive._applyParamResponse({
        ok: true,
        version: capturedVersion,
        params: { gravity: capturedGravity },
      });
      if (shiftLive.paramsVersion > maxClientVersionSeen) {
        maxClientVersionSeen = shiftLive.paramsVersion;
      }
      return {
        op: "poll",
        observedVersion: capturedVersion,
        appliedVersion: shiftLive.paramsVersion,
        clientGravity: shiftLive.params.gravity,
      };
    },
    async proposeAndApprove(gravity: number): Promise<Reply> {
      serverVersion += 1;
      serverGravity = gravity;
      const v = serverVersion;
      const g = serverGravity;
      await Promise.resolve();
      shiftLive._applyParamResponse({ ok: true, version: v, params: { gravity: g } });
      if (shiftLive.paramsVersion > maxClientVersionSeen) {
        maxClientVersionSeen = shiftLive.paramsVersion;
      }
      return {
        op: "proposeAndApprove",
        observedVersion: v,
        appliedVersion: shiftLive.paramsVersion,
        clientGravity: shiftLive.params.gravity,
      };
    },
  };
}

const shiftHost = host<LiveHarness, Act, Reply, Snap>({
  open: (ctx) => createFreshShiftLive(ctx.bug === "stale-version-overwrite"),
  act: (app, a) => {
    switch (a.op) {
      case "serverPush":
        return app.serverPush(a.gravity);
      case "poll":
        return app.pollWithDelay(a.delayTicks);
      case "proposeAndApprove":
        return app.proposeAndApprove(a.gravity);
    }
  },
  observe: (app) => ({
    serverVersion: app.serverVersion,
    serverGravity: app.serverGravity,
    clientVersion: app.shiftLive.paramsVersion,
    clientGravity: app.shiftLive.params.gravity,
    maxClientVersionSeen: app.maxClientVersionSeen,
  }),
});

export default test<Act, State, { shift: typeof shiftHost }>({
  id: "shift-live-param-sync",
  bug: "stale-version-overwrite",
  maxSteps: 12,
  concurrency: 2,
  hosts: { shift: shiftHost },
  state: () => ({ maxVersionApplied: 1, versionGravityMap: { "1": 0.85 } }),
  choices(): Choice<Act>[] {
    return [
      choice<Act>({ op: "serverPush", gravity: 0.45 }, 2),
      choice<Act>({ op: "serverPush", gravity: 1.35 }, 2),
      choice<Act>({ op: "poll", delayTicks: 0 }, 2),
      choice<Act>({ op: "poll", delayTicks: 3 }, 3),
      choice<Act>({ op: "proposeAndApprove", gravity: 0.6 }, 2),
    ];
  },
  act(w, a) {
    if (a.op === "serverPush" || a.op === "proposeAndApprove") {
      const nextV = w.snapshots.shift.serverVersion + 1;
      w.state.versionGravityMap[String(nextV)] = a.gravity;
    }
    w.hosts.shift.send(a);
  },
  reply(w, _sent, reply) {
    if (reply.appliedVersion > w.state.maxVersionApplied) {
      w.state.maxVersionApplied = reply.appliedVersion;
    }
    assert(
      reply.appliedVersion >= w.state.maxVersionApplied,
      "version-never-regresses",
      `client paramsVersion regressed to v${reply.appliedVersion} after already reaching v${w.state.maxVersionApplied}`,
    );
  },
  check(w) {
    const snap = w.snapshots.shift;
    w.collect(snap.clientVersion === snap.serverVersion ? "synced" : "behind");
    assert(
      snap.clientVersion >= w.state.maxVersionApplied,
      "monotonic-client-version",
      `client v${snap.clientVersion} < max applied v${w.state.maxVersionApplied}`,
    );
    assert(
      snap.clientVersion <= snap.serverVersion,
      "client-not-ahead-of-server",
      `client v${snap.clientVersion} exceeded server v${snap.serverVersion}`,
    );
    assert(
      snap.clientVersion === snap.maxClientVersionSeen,
      "no-stale-overwrite",
      `stale poll overwrote client version: now v${snap.clientVersion}, max seen v${snap.maxClientVersionSeen}`,
    );
  },
});
