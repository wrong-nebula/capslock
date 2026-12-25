import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { CapslockClient } from "../sdk/js/capslock-sdk.js";

type Act =
  | { op: "setVisibility"; hidden: boolean }
  | { op: "setOffline"; offline: boolean }
  | { op: "serverBump"; gravity: number }
  | { op: "serverQueueAction"; actionId: string }
  | { op: "tickPoll" };

interface Reply {
  op: Act["op"];
  polled: boolean;
  clientVersion: number;
  clientGravity: number | undefined;
  deliveredActions: string[];
}

interface Snap {
  hidden: boolean;
  offline: boolean;
  serverVersion: number;
  clientVersion: number;
  clientGravity: number | undefined;
}

interface State {
  hidden: boolean;
  offline: boolean;
  serverVersion: number;
  serverGravity: number;
  serverActions: string[];
  clientVersion: number;
  clientGravity: number | undefined;
}

interface Harness {
  client: CapslockClient;
  hidden: boolean;
  offline: boolean;
  serverVersion: number;
  serverGravity: number;
  serverActions: string[];
  fetchCount: number;
  deliveredSinceTick: string[];
}

const sdkHost = host<Harness, Act, Reply, Snap>({
  async open() {
    const h: Harness = {
      client: null as unknown as CapslockClient,
      hidden: false,
      offline: false,
      serverVersion: 1,
      serverGravity: 1.0,
      serverActions: [],
      fetchCount: 0,
      deliveredSinceTick: [],
    };
    const fakeFetch = async (url: string) => {
      h.fetchCount += 1;
      if (h.offline) throw new Error("ECONNREFUSED");
      const parsed = new URL(url);
      const since = parsed.searchParams.get("sinceVersion");
      if (since !== null && Number(since) === h.serverVersion && h.serverActions.length === 0) {
        return { ok: true, json: async () => ({ ok: true, unchanged: true }) };
      }
      const drained = h.serverActions.splice(0, h.serverActions.length);
      return {
        ok: true,
        json: async () => ({
          ok: true,
          gameId: "swingverse",
          version: h.serverVersion,
          params: { gravity: h.serverGravity },
          actions: drained.map((id) => ({ actionId: id, issuedAtMs: Date.now() })),
        }),
      };
    };
    h.client = new CapslockClient({
      fetchImpl: fakeFetch as any,
    });
    h.client.gameId = "swingverse";
    h.client.onAction((a: any) => h.deliveredSinceTick.push(a.actionId));
    await h.client.pollParamsOnce();
    return h;
  },
  async act(app, a): Promise<Reply> {
    switch (a.op) {
      case "setVisibility":
        app.hidden = a.hidden;
        return {
          op: a.op,
          polled: false,
          clientVersion: app.client.paramsVersion,
          clientGravity: app.client.params.gravity,
          deliveredActions: [],
        };
      case "setOffline":
        app.offline = a.offline;
        return {
          op: a.op,
          polled: false,
          clientVersion: app.client.paramsVersion,
          clientGravity: app.client.params.gravity,
          deliveredActions: [],
        };
      case "serverBump":
        app.serverVersion += 1;
        app.serverGravity = a.gravity;
        return {
          op: a.op,
          polled: false,
          clientVersion: app.client.paramsVersion,
          clientGravity: app.client.params.gravity,
          deliveredActions: [],
        };
      case "serverQueueAction":
        app.serverActions.push(a.actionId);
        return {
          op: a.op,
          polled: false,
          clientVersion: app.client.paramsVersion,
          clientGravity: app.client.params.gravity,
          deliveredActions: [],
        };
      case "tickPoll": {
        const before = app.fetchCount;
        app.deliveredSinceTick = [];
        if (!app.hidden) {
          await app.client.pollParamsOnce();
        }
        return {
          op: a.op,
          polled: app.fetchCount > before,
          clientVersion: app.client.paramsVersion,
          clientGravity: app.client.params.gravity,
          deliveredActions: [...app.deliveredSinceTick],
        };
      }
    }
  },
  observe(app): Snap {
    return {
      hidden: app.hidden,
      offline: app.offline,
      serverVersion: app.serverVersion,
      clientVersion: app.client.paramsVersion,
      clientGravity: app.client.params.gravity,
    };
  },
});

export default test<Act, State, { sdk: typeof sdkHost }>({
  id: "capslock-sdk-delta-visibility-and-actions",
  maxSteps: 14,
  hosts: { sdk: sdkHost },
  state: () => ({
    hidden: false,
    offline: false,
    serverVersion: 1,
    serverGravity: 1.0,
    serverActions: [],
    clientVersion: 1,
    clientGravity: 1.0,
  }),

  choices(): Choice<Act>[] {
    return [
      choice<Act>({ op: "setVisibility", hidden: true }, 1),
      choice<Act>({ op: "setVisibility", hidden: false }, 2),
      choice<Act>({ op: "setOffline", offline: true }, 1),
      choice<Act>({ op: "setOffline", offline: false }, 2),
      choice<Act>({ op: "serverBump", gravity: 0.7 }, 2),
      choice<Act>({ op: "serverBump", gravity: 1.3 }, 2),
      choice<Act>({ op: "serverQueueAction", actionId: "restart-run" }, 2),
      choice<Act>({ op: "serverQueueAction", actionId: "spawn-orb" }, 2),
      choice<Act>({ op: "tickPoll" }, 4),
    ];
  },

  act(w, a) {
    w.hosts.sdk.send(a);
  },

  reply(w, sent, reply) {
    const s = w.state;
    const action = sent.action;
    switch (action.op) {
      case "setVisibility":
        s.hidden = action.hidden;
        break;
      case "setOffline":
        s.offline = action.offline;
        break;
      case "serverBump":
        s.serverVersion += 1;
        s.serverGravity = action.gravity;
        break;
      case "serverQueueAction":
        s.serverActions.push(action.actionId);
        break;
      case "tickPoll":
        if (s.hidden) {
          assert(!reply.polled, "no-poll-when-hidden", "polled while tab was hidden");
          assert(reply.deliveredActions.length === 0, "no-actions-when-hidden", "unexpected actions while hidden");
        } else if (!s.offline) {
          if (reply.polled) {
            assert(
              reply.clientVersion === s.serverVersion,
              "sdk-version-caught-up",
              `expected v${s.serverVersion}, got v${reply.clientVersion}`,
            );
            assert(
              reply.clientGravity === s.serverGravity,
              "sdk-gravity-caught-up",
              `expected gravity ${s.serverGravity}, got ${reply.clientGravity}`,
            );
            assert(
              JSON.stringify(reply.deliveredActions) === JSON.stringify(s.serverActions),
              "sdk-actions-exact-fifo",
              `expected ${JSON.stringify(s.serverActions)}, got ${JSON.stringify(reply.deliveredActions)}`,
            );
            s.clientVersion = s.serverVersion;
            s.clientGravity = s.serverGravity;
            s.serverActions = [];
          }
        }
        break;
    }
  },

  check(w) {
    const snap = w.snapshots.sdk;
    w.collect(snap.hidden ? "tab-hidden" : snap.offline ? "bridge-offline" : "synced");
    assert(
      snap.clientVersion <= snap.serverVersion,
      "client-never-ahead",
      `client v${snap.clientVersion} > server v${snap.serverVersion}`,
    );
  },
});
