import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shiftLiveSource = readFileSync(
  fileURLToPath(new URL("../web-sdk/capslock-live.js", import.meta.url)),
  "utf8",
);

type Act =
  | { op: "autoAttach" }
  | { op: "tickClock"; deltaMs: number }
  | { op: "sendTelemetry"; score: number; state: "playing" | "finished" }
  | { op: "claySubmit"; score: number };

interface Reply {
  op: string;
  postsMade: number;
  lastPostedState: string | null;
  runsSubmittedThisAction: number;
}

interface Snap {
  totalRunsSubmitted: number;
  totalTelemetryPosted: number;
  lastTelemetryState: string | null;
  lastTelemetryScore: number | null;
  clockMs: number;
}

interface State {
  expectedClaySubmits: number;
  sawFinishedTelemetry: boolean;
  lastFinishedScore: number | null;
}

interface BridgeHarness {
  shiftLive: any;
  clay: { leaderboard: { submit: (score: number) => void } };
  clockMs: number;
  runsSubmitted: number;
  telemetryPosts: Array<{ score: number; state: string }>;
  runAction(a: Act): Promise<Reply>;
}

function createBridgeHarness(): BridgeHarness {
  let clockMs = 20; // Start early (t = 20ms < 110ms throttle window!)
  let runsSubmitted = 0;
  const telemetryPosts: Array<{ score: number; state: string }> = [];

  const clay = {
    leaderboard: {
      submit(_score: number) {
        // Original host leaderboard submit
      },
    },
  };

  const sandbox: Record<string, any> = {
    clay,
    location: { hostname: "clay.now", pathname: "/toybox", href: "https://clay.now/toybox" },
    document: {
      title: "Clay Toybox",
      querySelectorAll: () => [],
      querySelector: () => null,
      currentScript: null,
    },
    performance: { now: () => clockMs },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const mockFetch = async (url: string, init?: { body?: string }) => {
    const body = init?.body ? JSON.parse(init.body) : {};
    if (url.endsWith("/v1/live/run")) {
      runsSubmitted += 1;
      return { ok: true, json: async () => ({ ok: true, status: "Recorded" }) };
    }
    if (url.endsWith("/v1/live/telemetry")) {
      telemetryPosts.push({ score: body.score, state: body.state });
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return { ok: true, json: async () => ({ ok: true, version: 1, params: {} }) };
  };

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

  return {
    shiftLive,
    clay,
    get clockMs() {
      return clockMs;
    },
    get runsSubmitted() {
      return runsSubmitted;
    },
    telemetryPosts,
    async runAction(a: Act): Promise<Reply> {
      const runsBefore = runsSubmitted;
      const postsBefore = telemetryPosts.length;
      switch (a.op) {
        case "autoAttach":
          await shiftLive.autoAttach();
          break;
        case "tickClock":
          clockMs += a.deltaMs;
          break;
        case "sendTelemetry":
          shiftLive.telemetry({ score: a.score, elapsedMs: clockMs, state: a.state });
          // Flush promise microtasks for fetch
          await Promise.resolve();
          await Promise.resolve();
          break;
        case "claySubmit":
          clay.leaderboard.submit(a.score);
          await Promise.resolve();
          await Promise.resolve();
          break;
      }
      const last = telemetryPosts[telemetryPosts.length - 1] ?? null;
      return {
        op: a.op,
        postsMade: telemetryPosts.length - postsBefore,
        lastPostedState: last ? last.state : null,
        runsSubmittedThisAction: runsSubmitted - runsBefore,
      };
    },
  };
}

const bridgeHost = host<BridgeHarness, Act, Reply, Snap>({
  open: () => createBridgeHarness(),
  act: (app, a) => app.runAction(a),
  observe: (app) => {
    const last = app.telemetryPosts[app.telemetryPosts.length - 1] ?? null;
    return {
      totalRunsSubmitted: app.runsSubmitted,
      totalTelemetryPosted: app.telemetryPosts.length,
      lastTelemetryState: last ? last.state : null,
      lastTelemetryScore: last ? last.score : null,
      clockMs: app.clockMs,
    };
  },
});

export default test<Act, State, { bridge: typeof bridgeHost }>({
  id: "shift-sdk-bridges-and-telemetry",
  maxSteps: 12,
  hosts: { bridge: bridgeHost },
  state: () => ({ expectedClaySubmits: 0, sawFinishedTelemetry: false, lastFinishedScore: null }),
  choices(w): Choice<Act>[] {
    return [
      choice<Act>({ op: "autoAttach" }, 3),
      choice<Act>({ op: "tickClock", deltaMs: 25 }, 2),
      choice<Act>({ op: "tickClock", deltaMs: 150 }, 2),
      choice<Act>({ op: "sendTelemetry", score: 500 + w.step * 50, state: "playing" }, 2),
      choice<Act>({ op: "sendTelemetry", score: 1200 + w.step * 100, state: "finished" }, 3),
      choice<Act>({ op: "claySubmit", score: 1500 }, 3),
    ];
  },
  act(w, a) {
    if (a.op === "sendTelemetry" && a.state === "finished") {
      w.state.sawFinishedTelemetry = true;
      w.state.lastFinishedScore = a.score;
    }
    w.hosts.bridge.send(a);
  },
  reply(w, sent, reply) {
    if (sent.action.op === "claySubmit") {
      assert(
        reply.runsSubmittedThisAction <= 1,
        "no-duplicate-sdk-bridge-runs",
        `clay.leaderboard.submit triggered ${reply.runsSubmittedThisAction} submitRun() calls (double-wrapped bridge!)`,
      );
    }
    if (sent.action.op === "sendTelemetry" && sent.action.state === "finished") {
      assert(
        reply.postsMade === 1 && reply.lastPostedState === "finished",
        "terminal-telemetry-never-dropped",
        `terminal state='finished' telemetry was silently dropped by 110ms throttle!`,
      );
    }
  },
  check(w) {
    const snap = w.snapshots.bridge;
    w.collect(snap.totalRunsSubmitted > 0 ? "submitted" : "idle");
    if (w.state.sawFinishedTelemetry && w.state.lastFinishedScore !== null) {
      assert(
        snap.totalTelemetryPosted > 0,
        "telemetry-delivered",
        "finished telemetry never reached daemon",
      );
    }
  },
});
