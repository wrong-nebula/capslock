import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { validateIncomingFrame, type PeerMeta, type RelayFrame } from "../party-relay/src/protocol.ts";

type Act =
  | { op: "sendE2EE"; ciphertext: string; accidentalPlaintext?: string }
  | { op: "sendPing"; targetUrl: string }
  | { op: "sendMalformed"; raw: string };

interface Reply {
  op: Act["op"];
  accepted: boolean;
  leakedPlaintext: boolean;
  storedTargetUrl: string | undefined;
}

interface Snap {
  storedCount: number;
  anyPlaintextLeak: boolean;
  anyUnsafeUrl: boolean;
}

interface State {
  acceptedCount: number;
}

interface Harness {
  peer: PeerMeta;
  stored: RelayFrame[];
}

const SAFE_URL_RE = /^(https:\/\/|capslock:\/\/|steam:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:[0-9]+)?(\/|$))/i;

const relayHost = host<Harness, Act, Reply, Snap>({
  open() {
    return {
      peer: {
        peerId: "peer-1",
        roomId: "room-42",
        name: "Maya",
        surface: "omarchy",
        activity: "Playing Swingverse",
        joinedAt: Date.now(),
      },
      stored: [],
    };
  },
  act(app, a): Reply {
    switch (a.op) {
      case "sendE2EE": {
        const frame = validateIncomingFrame(
          JSON.stringify({
            kind: "chat",
            encrypted: true,
            ciphertext: a.ciphertext,
            body: a.accidentalPlaintext,
          }),
          "room-42",
          app.peer,
        );
        if (frame) app.stored.push(frame);
        return {
          op: a.op,
          accepted: frame !== null,
          leakedPlaintext: Boolean(frame?.encrypted && frame?.body),
          storedTargetUrl: frame?.targetUrl,
        };
      }
      case "sendPing": {
        const frame = validateIncomingFrame(
          JSON.stringify({
            kind: "ping",
            targetUrl: a.targetUrl,
            activity: "Portal invite",
          }),
          "room-42",
          app.peer,
        );
        if (frame) app.stored.push(frame);
        return {
          op: a.op,
          accepted: frame !== null,
          leakedPlaintext: false,
          storedTargetUrl: frame?.targetUrl,
        };
      }
      case "sendMalformed": {
        const frame = validateIncomingFrame(a.raw, "room-42", app.peer);
        if (frame) app.stored.push(frame);
        return {
          op: a.op,
          accepted: frame !== null,
          leakedPlaintext: false,
          storedTargetUrl: frame?.targetUrl,
        };
      }
    }
  },
  observe(app): Snap {
    return {
      storedCount: app.stored.length,
      anyPlaintextLeak: app.stored.some((f) => f.encrypted && Boolean(f.body)),
      anyUnsafeUrl: app.stored.some((f) => f.targetUrl !== undefined && !SAFE_URL_RE.test(f.targetUrl)),
    };
  },
});

export default test<Act, State, { relay: typeof relayHost }>({
  id: "capslock-party-relay-e2ee-and-url-safety",
  maxSteps: 14,
  hosts: { relay: relayHost },
  state: () => ({ acceptedCount: 0 }),

  choices(): Choice<Act>[] {
    return [
      choice<Act>({ op: "sendE2EE", ciphertext: "Y2lwaGVydGV4dC0xMjM=", accidentalPlaintext: "secret!" }, 3),
      choice<Act>({ op: "sendE2EE", ciphertext: "", accidentalPlaintext: "fallback" }, 2),
      choice<Act>({ op: "sendPing", targetUrl: "capslock://join/swingverse/room-42" }, 2),
      choice<Act>({ op: "sendPing", targetUrl: "javascript:alert(1)" }, 2),
      choice<Act>({ op: "sendPing", targetUrl: "http://localhost.evil.com/" }, 2),
      choice<Act>({ op: "sendMalformed", raw: "{not-json" }, 1),
      choice<Act>({ op: "sendMalformed", raw: JSON.stringify({ kind: "history", body: "spoof" }) }, 1),
    ];
  },

  act(w, a) {
    w.hosts.relay.send(a);
  },

  reply(w, sent, reply) {
    if (reply.accepted) w.state.acceptedCount += 1;
    assert(!reply.leakedPlaintext, "no-e2ee-plaintext-leak", "E2EE frame retained plaintext body!");
    if (sent.action.op === "sendE2EE" && sent.action.ciphertext === "") {
      assert(!reply.accepted, "reject-empty-e2ee-ciphertext", "accepted E2EE chat frame without ciphertext!");
    }
    if (sent.action.op === "sendPing" && !SAFE_URL_RE.test(sent.action.targetUrl)) {
      assert(
        reply.storedTargetUrl === undefined,
        "strip-unsafe-target-url",
        `unsafe targetUrl survived validation: ${reply.storedTargetUrl}`,
      );
    }
  },

  check(w) {
    const snap = w.snapshots.relay;
    w.collect(snap.storedCount > 0 ? "stored" : "empty");
    assert(!snap.anyPlaintextLeak, "zero-plaintext-in-e2ee-log", "plaintext leaked into stored E2EE frames");
    assert(!snap.anyUnsafeUrl, "zero-unsafe-urls-in-log", "unsafe targetUrl entered room log");
  },
});
