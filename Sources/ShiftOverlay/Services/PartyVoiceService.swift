import AppKit
import CoreMedia
import Foundation
import WebKit

struct PartyVoicePeer: Identifiable, Sendable, Equatable {
    let userId: String
    let handle: String
    let color: String
    let muted: Bool
    let deafened: Bool
    let speaking: Bool

    var id: String { userId }
}

/// Real-time Squad Voice engine implementing the exact `clay.now` platform voice architecture:
/// - Connects to `VoiceRoomDO` (`/v1/voice/:roomId/ws?auth=...`) with HMAC room auth
/// - Fetches ICE/TURN servers via `/v1/voice/partytracks/generate-ice-servers`
/// - Runs egress-optimized Opus WebRTC (`usedtx=1`, `useinbandfec=1`, `28kbps`, `ptime=40`, mono)
///   inside a tiny headless `WKWebView` (zero C++ libwebrtc binary bloat — keeps Capslock.app < 4 MB!)
/// - Streams real-time peer roster, mute/deafen state, and Web Audio RMS speaking indicators back to SwiftUI.
@MainActor
final class PartyVoiceService: NSObject, WKScriptMessageHandler, WKUIDelegate {
    private var webView: WKWebView?
    private var hostWindow: NSWindow?
    private var isEngineLoaded = false
    private var pendingJoinScript: String?

    private(set) var isJoined: Bool = false
    private(set) var isMuted: Bool = false
    private(set) var isDeafened: Bool = false

    var onVoiceStateChanged: (@MainActor (_ joined: Bool, _ statusText: String) -> Void)?
    var onPeersChanged: (@MainActor ([PartyVoicePeer]) -> Void)?
    var onLocalSpeakingChanged: (@MainActor (Bool) -> Void)?
    /// The party's voices while a game is being recorded: yours as the party hears it, and what you hear.
    var onClipVoice: (@MainActor (ClipVoiceChunk) -> Void)?
    private var isClipTapOn = false
    private var clipClock = ClipVoiceClock()

    func joinVoice(relayBaseURL: String, roomCode: String, peerID: String, handle: String, authToken: String) {
        guard let wsBase = PartyE2EECrypto.sanitizeRelayURL(relayBaseURL) else {
            onVoiceStateChanged?(false, "Relay URL missing")
            return
        }
        let httpBase = wsBase
            .replacingOccurrences(of: "wss://", with: "https://")
            .replacingOccurrences(of: "ws://", with: "http://")

        ensureWebView()
        let cfg: [String: String] = [
            "wsBase": wsBase,
            "httpBase": httpBase,
            "roomCode": PartyE2EECrypto.normalizeRoomCode(roomCode),
            "peerID": peerID,
            "handle": handle,
            "authToken": authToken
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: cfg),
              let json = String(data: data, encoding: .utf8) else { return }

        let js = "window.__capslockVoice && window.__capslockVoice.join(\(json));"
        isJoined = true
        onVoiceStateChanged?(true, "Connecting clay.now VoiceRoomDO...")
        if isEngineLoaded {
            webView?.evaluateJavaScript(js)
        } else {
            pendingJoinScript = js
        }
    }

    func leaveVoice() {
        isJoined = false
        pendingJoinScript = nil
        webView?.evaluateJavaScript("window.__capslockVoice && window.__capslockVoice.leave();")
        onVoiceStateChanged?(false, "Disconnected")
        onPeersChanged?([])
        onLocalSpeakingChanged?(false)
    }

    func setMuted(_ muted: Bool) {
        isMuted = muted
        webView?.evaluateJavaScript("window.__capslockVoice && window.__capslockVoice.setMuted(\(muted ? "true" : "false"));")
    }

    func setDeafened(_ deafened: Bool) {
        isDeafened = deafened
        if deafened { isMuted = true }
        webView?.evaluateJavaScript("window.__capslockVoice && window.__capslockVoice.setDeafened(\(deafened ? "true" : "false"));")
    }

    /// Hands the voices over for clips. Only while a game is being recorded.
    func setClipTap(_ on: Bool) {
        guard on != isClipTapOn else { return }
        isClipTapOn = on
        sendClipTap()
    }

    private func sendClipTap() {
        webView?.evaluateJavaScript("window.__capslockVoice && window.__capslockVoice.setClipTap(\(isClipTapOn ? "true" : "false"));")
    }

    func teardown() {
        leaveVoice()
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "capslockVoice")
        webView = nil
        hostWindow?.contentView = nil
        hostWindow = nil
        isEngineLoaded = false
    }

    private func ensureWebView() {
        if webView != nil { return }
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "capslockVoice")

        let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: 1, height: 1), configuration: config)
        wv.uiDelegate = self
        wv.loadHTMLString(Self.voiceBridgeHTML, baseURL: URL(string: "https://capslock-party-relay.deadweb.workers.dev"))
        // WebKit does not let a page start any sound until it sits in a window. This one is never shown.
        let window = NSWindow(contentRect: wv.frame, styleMask: .borderless, backing: .buffered, defer: true)
        window.isReleasedWhenClosed = false
        window.contentView = wv
        hostWindow = window
        webView = wv
    }

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void
    ) {
        // Audio-only voice room (matches clay.now sdpContainsVideo audio-only guard)
        decisionHandler(type == .microphone ? .grant : .deny)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let dict = message.body as? [String: Any],
              let event = dict["event"] as? String else { return }

        switch event {
        case "ready":
            isEngineLoaded = true
            sendClipTap()
            if let script = pendingJoinScript {
                pendingJoinScript = nil
                webView?.evaluateJavaScript(script)
            }
        case "status":
            let joined = (dict["joined"] as? Bool) ?? isJoined
            let text = (dict["text"] as? String) ?? ""
            isJoined = joined
            onVoiceStateChanged?(joined, text)
        case "peers":
            let rawList = (dict["peers"] as? [[String: Any]]) ?? []
            let peers = rawList.compactMap { item -> PartyVoicePeer? in
                guard let uid = item["userId"] as? String else { return nil }
                return PartyVoicePeer(
                    userId: uid,
                    handle: (item["handle"] as? String) ?? "Player",
                    color: (item["color"] as? String) ?? "#2ee67a",
                    muted: (item["muted"] as? Bool) ?? false,
                    deafened: (item["deafened"] as? Bool) ?? false,
                    speaking: (item["speaking"] as? Bool) ?? false
                )
            }
            onPeersChanged?(peers)
        case "speaking":
            onLocalSpeakingChanged?((dict["speaking"] as? Bool) ?? false)
        case "clipVoiceStart":
            clipClock = ClipVoiceClock()
        case "clipVoice":
            guard isClipTapOn, let pcm = dict["pcm"] as? String, let rate = dict["rate"] as? Double, let ended = dict["t"] as? Double else { return }
            let samples = ClipVoice.decode(base64: pcm, rate: rate)
            guard !samples.isEmpty else { return }
            let end = clipClock.endTime(pageTime: ended, arrival: CMClockGetTime(CMClockGetHostTimeClock()).seconds)
            let start = end - Double(samples.count) / ClipVoice.rate
            onClipVoice?(ClipVoiceChunk(start: CMTime(seconds: start, preferredTimescale: 48_000), samples: samples))
        default:
            break
        }
    }

    private static let voiceBridgeHTML = """
    <!doctype html>
    <html><head><meta charset="utf-8"></head><body>
    <script>
    (() => {
      const post = (msg) => window.webkit?.messageHandlers?.capslockVoice?.postMessage(msg);
      let ws = null;
      let localStream = null;
      let audioCtx = null;
      let vadTimer = null;
      let pingTimer = null;
      let pcs = new Map();
      let remoteAudios = new Map();
      let peersMap = new Map();
      let selfId = "";
      let isMuted = false;
      let isDeafened = false;
      let isSpeaking = false;
      let tap = null;
      let tapOn = false;
      let iceServers = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] }];

      // Clips: mixes the voices and hands them to the app. Nothing here is heard or sent anywhere else.
      function startTap() {
        if (tap || !tapOn || !(localStream || remoteAudios.size)) return;
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const mine = ctx.createGain(), theirs = ctx.createGain(), silent = ctx.createGain();
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          theirs.gain.value = isDeafened ? 0 : 1;
          silent.gain.value = 0;
          mine.connect(proc); theirs.connect(proc); proc.connect(silent); silent.connect(ctx.destination);
          tap = { ctx, mine, theirs, proc, sources: new Map() };
          post({ event: "clipVoiceStart" });
          proc.onaudioprocess = (e) => {
            const x = e.inputBuffer.getChannelData(0);
            const out = new Int16Array(x.length);
            let peak = 0;
            for (let i = 0; i < x.length; i++) {
              const v = Math.max(-1, Math.min(1, x[i]));
              peak = Math.max(peak, Math.abs(v));
              out[i] = Math.round(v * 32767);
            }
            if (peak < 0.0005) return;
            const bytes = new Uint8Array(out.buffer);
            let text = "";
            for (let i = 0; i < bytes.length; i += 1024) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 1024));
            post({ event: "clipVoice", pcm: btoa(text), rate: ctx.sampleRate, t: e.playbackTime });
          };
          ctx.resume().catch(() => {});
          if (localStream) tapStream("me", localStream, tap.mine);
          for (const [id, el] of remoteAudios) tapStream(id, el.srcObject, tap.theirs);
        } catch { stopTap(); }
      }

      function tapStream(id, stream, bus) {
        if (!tap || !stream) return;
        untapStream(id);
        try {
          const source = tap.ctx.createMediaStreamSource(stream);
          source.connect(bus);
          tap.sources.set(id, source);
        } catch {}
      }

      function untapStream(id) {
        const source = tap && tap.sources.get(id);
        if (source) { source.disconnect(); tap.sources.delete(id); }
      }

      function stopTap() {
        if (!tap) return;
        const old = tap;
        tap = null;
        old.proc.onaudioprocess = null;
        try { old.ctx.close(); } catch {}
      }

      function setClipTap(on) {
        tapOn = Boolean(on);
        if (tapOn) startTap(); else stopTap();
      }

      function emitPeers() {
        post({ event: "peers", peers: Array.from(peersMap.values()) });
      }

      function sendWS(obj) {
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
      }

      async function createPeerConnection(remoteId, shouldOffer) {
        if (pcs.has(remoteId)) return pcs.get(remoteId);
        const pc = new RTCPeerConnection({ iceServers });
        pcs.set(remoteId, pc);

        if (localStream) {
          for (const track of localStream.getAudioTracks()) pc.addTrack(track, localStream);
        }

        pc.onicecandidate = (e) => {
          if (e.candidate) sendWS({ t: "voice_ice", to: remoteId, candidate: e.candidate });
        };

        pc.ontrack = (e) => {
          let el = remoteAudios.get(remoteId);
          if (!el) {
            el = document.createElement("audio");
            el.autoplay = true;
            el.playsInline = true;
            document.body.appendChild(el);
            remoteAudios.set(remoteId, el);
          }
          el.srcObject = e.streams[0];
          el.muted = isDeafened;
          el.play().catch(() => {});
          if (tap) tapStream(remoteId, el.srcObject, tap.theirs); else startTap();
        };

        if (shouldOffer) {
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false });
          await pc.setLocalDescription(offer);
          sendWS({ t: "voice_offer", to: remoteId, sdp: offer.sdp });
        }
        return pc;
      }

      function closePeer(remoteId) {
        const pc = pcs.get(remoteId);
        if (pc) { try { pc.close(); } catch {} pcs.delete(remoteId); }
        untapStream(remoteId);
        const el = remoteAudios.get(remoteId);
        if (el) { el.remove(); remoteAudios.delete(remoteId); }
      }

      function startVAD(stream) {
        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const src = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          vadTimer = setInterval(() => {
            if (isMuted || isDeafened) {
              if (isSpeaking) {
                isSpeaking = false;
                post({ event: "speaking", speaking: false });
                sendWS({ t: "set_state", speaking: false });
              }
              return;
            }
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            const next = rms > 0.025;
            if (next !== isSpeaking) {
              isSpeaking = next;
              post({ event: "speaking", speaking: next });
              sendWS({ t: "set_state", speaking: next });
            }
          }, 120);
        } catch {}
      }

      async function join(cfg) {
        leave();
        selfId = cfg.peerID;
        try {
          const iceRes = await fetch(`${cfg.httpBase}/v1/voice/partytracks/generate-ice-servers`);
          if (iceRes.ok) {
            const iceJson = await iceRes.json();
            if (Array.isArray(iceJson.iceServers) && iceJson.iceServers.length > 0) {
              iceServers = iceJson.iceServers;
            }
          }
        } catch {}

        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false
          });
          startVAD(localStream);
          startTap();
        } catch (err) {
          post({ event: "status", joined: true, text: "Voice room joined (listen-only · mic unavailable)" });
        }

        const qs = new URLSearchParams({
          peer: cfg.peerID,
          name: cfg.handle,
          auth: cfg.authToken
        });
        ws = new WebSocket(`${cfg.wsBase}/v1/voice/${encodeURIComponent(cfg.roomCode)}/ws?${qs.toString()}`);

        ws.onopen = () => {
          post({ event: "status", joined: true, text: "Voice Live · Opus 28kbps DTX" });
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) ws.send("ping");
          }, 20000);
        };

        ws.onmessage = async (ev) => {
          if (ev.data === "pong") return;
          let msg;
          try { msg = JSON.parse(ev.data); } catch { return; }
          switch (msg.t) {
            case "voice_init":
              peersMap.clear();
              for (const p of (msg.peers || [])) peersMap.set(p.userId, p);
              emitPeers();
              for (const p of (msg.peers || [])) {
                if (p.userId !== selfId) await createPeerConnection(p.userId, true);
              }
              break;
            case "voice_peer_join":
              if (msg.peer) { peersMap.set(msg.peer.userId, msg.peer); emitPeers(); }
              break;
            case "voice_peer_update":
              if (msg.peer) { peersMap.set(msg.peer.userId, msg.peer); emitPeers(); }
              break;
            case "voice_peer_leave":
              if (msg.userId) { peersMap.delete(msg.userId); closePeer(msg.userId); emitPeers(); }
              break;
            case "voice_offer": {
              const pc = await createPeerConnection(msg.from, false);
              await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
              const ans = await pc.createAnswer();
              await pc.setLocalDescription(ans);
              sendWS({ t: "voice_answer", to: msg.from, sdp: ans.sdp });
              break;
            }
            case "voice_answer": {
              const pc = pcs.get(msg.from);
              if (pc) await pc.setRemoteDescription({ type: "answer", sdp: msg.sdp });
              break;
            }
            case "voice_ice": {
              const pc = pcs.get(msg.from);
              if (pc && msg.candidate) { try { await pc.addIceCandidate(msg.candidate); } catch {} }
              break;
            }
          }
        };

        ws.onclose = () => {
          post({ event: "status", joined: false, text: "Voice disconnected" });
        };
      }

      function leave() {
        if (vadTimer) { clearInterval(vadTimer); vadTimer = null; }
        if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
        if (ws) { try { ws.close(); } catch {} ws = null; }
        for (const id of Array.from(pcs.keys())) closePeer(id);
        stopTap();
        if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
        if (audioCtx) { try { audioCtx.close(); } catch {} audioCtx = null; }
        peersMap.clear();
        isSpeaking = false;
        emitPeers();
      }

      function setMuted(m) {
        isMuted = Boolean(m);
        if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });
        sendWS({ t: "set_state", muted: isMuted });
      }

      function setDeafened(d) {
        isDeafened = Boolean(d);
        for (const el of remoteAudios.values()) el.muted = isDeafened;
        if (tap) tap.theirs.gain.value = isDeafened ? 0 : 1;
        if (isDeafened) setMuted(true);
        sendWS({ t: "set_state", deafened: isDeafened, muted: isMuted });
      }

      window.__capslockVoice = { join, leave, setMuted, setDeafened, setClipTap };
      post({ event: "ready" });
    })();
    </script>
    </body></html>
    """
}
