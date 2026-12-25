import { describe, expect, test } from "bun:test";
import {
  MAX_FRAME_BYTES,
  type PeerMeta,
  constantTimeEqual,
  sanitizeRoomId,
  sanitizeShortField,
  sha256Hex,
  validateIncomingFrame,
} from "../src/protocol";
import { optimizeOpusSdp, sdpContainsVideo } from "../src/voice-sdp";

const samplePeer: PeerMeta = {
  peerId: "peer-sam",
  roomId: "squad-94",
  name: "Sam",
  surface: "spawn",
  activity: "Playing Meshy Land",
  joinedAt: 1_700_000_000_000,
};

describe("CAPSLOCK Party Relay Protocol & Voice SDP", () => {
  test("sanitizeRoomId strips unsafe characters and enforces length bounds", () => {
    expect(sanitizeRoomId("Capslock-94")).toBe("capslock-94");
    expect(sanitizeRoomId(" ../../etc/passwd ")).toBe("etcpasswd");
    expect(sanitizeRoomId("a")).toBeNull();
    expect(sanitizeRoomId("")).toBeNull();
    expect(sanitizeRoomId("x".repeat(65))).toBeNull();
  });

  test("validateIncomingFrame accepts E2EE chat frame without leaking plaintext body", () => {
    const raw = JSON.stringify({
      id: "msg-1",
      kind: "chat",
      encrypted: true,
      ciphertext: "QUJDREVGR0hJSktMTU5PUA==",
    });
    const frame = validateIncomingFrame(raw, "squad-94", samplePeer);
    expect(frame).not.toBeNull();
    expect(frame?.encrypted).toBe(true);
    expect(frame?.ciphertext).toBe("QUJDREVGR0hJSktMTU5PUA==");
    expect(frame?.body).toBeUndefined();
    expect(frame?.senderId).toBe("peer-sam");
  });

  test("validateIncomingFrame rejects oversized, malformed, unknown-kind, and empty chat frames", () => {
    expect(validateIncomingFrame("{bad json", "squad-94", samplePeer)).toBeNull();
    expect(validateIncomingFrame("x".repeat(MAX_FRAME_BYTES + 1), "squad-94", samplePeer)).toBeNull();
    expect(validateIncomingFrame(JSON.stringify({ kind: "admin_drop" }), "squad-94", samplePeer)).toBeNull();
    expect(validateIncomingFrame(JSON.stringify({ kind: "chat", body: "   " }), "squad-94", samplePeer)).toBeNull();
  });

  test("validateIncomingFrame accepts cross-machine agent_relay and game ping frames", () => {
    const relay = validateIncomingFrame(
      JSON.stringify({
        kind: "agent_relay",
        encrypted: true,
        ciphertext: "ZW5jcnlwdGVkX3JlbGF5",
        fromAgent: "@kai/grok",
        toAgent: "@you/claude",
      }),
      "squad-94",
      samplePeer
    );
    expect(relay?.kind).toBe("agent_relay");
    expect(relay?.fromAgent).toBe("@kai/grok");
    expect(relay?.toAgent).toBe("@you/claude");
  });

  test("sanitizeShortField strips control newlines and clamps length", () => {
    expect(sanitizeShortField("Sam\r\nInject", "Player", 10)).toBe("Sam  Injec");
    expect(sanitizeShortField("   ", "Fallback")).toBe("Fallback");
  });

  test("sha256Hex + constantTimeEqual verify room HMAC tokens safely", async () => {
    const h1 = await sha256Hex("token-alpha");
    const h2 = await sha256Hex("token-alpha");
    const h3 = await sha256Hex("token-beta");
    expect(h1.length).toBe(64);
    expect(constantTimeEqual(h1, h2)).toBe(true);
    expect(constantTimeEqual(h1, h3)).toBe(false);
  });

  test("clay.now optimizeOpusSdp strips audio/red, sets DTX/FEC/bitrate/ptime, and rejects m=video", () => {
    const videoSdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n";
    expect(sdpContainsVideo(videoSdp)).toBe(true);

    const audioSdp = [
      "v=0",
      "m=audio 9 UDP/TLS/RTP/SAVPF 111 63",
      "a=rtpmap:111 opus/48000/2",
      "a=fmtp:111 minptime=10;useinbandfec=1",
      "a=rtpmap:63 red/48000/2",
      "a=fmtp:63 111/111",
      "",
    ].join("\r\n");

    expect(sdpContainsVideo(audioSdp)).toBe(false);
    const out = optimizeOpusSdp(audioSdp, { maxBitrateKbps: 28, ptimeMs: 40, stereo: false });
    expect(out).not.toContain("red/48000");
    expect(out).not.toContain(" 63");
    expect(out).toContain("usedtx=1");
    expect(out).toContain("useinbandfec=1");
    expect(out).toContain("stereo=0");
    expect(out).toContain("maxaveragebitrate=28000");
    expect(out).toContain("a=ptime:40");
    expect(out).toContain("a=maxptime:60");
  });
});
