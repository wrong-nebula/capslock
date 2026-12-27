import Foundation
import Testing
@testable import ShiftOverlay

/// Deterministic SplitMix64 PRNG so every fuzzing case is 100% reproducible.
private struct SeededRNG {
    private var state: UInt64

    init(seed: UInt64 = 0x5EED_C0DE_541F_7001) {
        self.state = seed
    }

    mutating func nextUInt64() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }

    mutating func nextInt(_ upperBound: Int) -> Int {
        guard upperBound > 0 else { return 0 }
        return Int(nextUInt64() % UInt64(upperBound))
    }

    mutating func nextFuzzString(maxLength: Int = 96) -> String {
        let alphabet: [String] = [
            "a", "Z", "0", "9", " ", "\t", "\n", "\r", "/", "\\", "\"", "'",
            "<", ">", "{", "}", "[", "]", ":", ";", "?", "&", "=", "%", "#",
            "@", ".", "..", "-", "_", "\0", "\u{0007}", "\u{001F}", "🎮", "🚀",
            "日本語", "é", "—", "shift://", "https://", "javascript:", "DELETE", "rm -rf"
        ]
        let length = nextInt(maxLength + 1)
        var out = ""
        out.reserveCapacity(length * 2)
        for _ in 0..<length {
            out += alphabet[nextInt(alphabet.count)]
        }
        return out
    }
}

@Suite("Fuzzing & Adversarial Input Hardening")
struct FuzzingTests {

    @Test("Fuzz LocalMeshDaemonService HTTP router with 300 adversarial packets")
    func fuzzDaemonHTTPRouter() async throws {
        let daemon = LocalMeshDaemonService()
        daemon.onRelay = { req in "Echo:\t\(req.from)\r\n\"\(req.message)\"" }
        daemon.onVoice = { req in "Voice:\(req.utterance)" }
        daemon.onLiveRun = { req in "Run \(req.score)" }

        var rng = SeededRNG(seed: 0xDEAD_BEEF_0001)
        let methods = ["GET", "POST", "OPTIONS", "PUT", "DELETE", "PATCH", "INVALID", ""]
        let paths = [
            "/health", "/v1/state", "/v1/relay", "/v1/agent/progress", "/v1/voice",
            "/v1/live/session", "/v1/live/telemetry", "/v1/live/run", "/v1/live/ghosts",
            "/v1/live/params", "/v1/live/params/push", "/v1/live/challenge",
            "/v1/sdk/shift-live.js", "/../../etc/passwd", "/?a=1&b=%ZZ", ""
        ]

        for i in 0..<300 {
            let raw: String
            if i % 3 == 0 {
                // Completely raw chaotic byte/string payload
                raw = rng.nextFuzzString(maxLength: 140)
            } else {
                let method = methods[rng.nextInt(methods.count)]
                let path = paths[rng.nextInt(paths.count)]
                let body = i % 5 == 0
                    ? #"{"from":"\#(rng.nextFuzzString(maxLength: 18).replacingOccurrences(of: "\"", with: ""))","to":"claude","message":"hello\nworld"}"#
                    : rng.nextFuzzString(maxLength: 120)
                raw = "\(method) \(path) HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n\(body)"
            }

            let response = await daemon.routeHTTP(raw)
            #expect(response.hasPrefix("HTTP/1.1 "))
            #expect(response.contains("Access-Control-Allow-Origin: *"))
            #expect(response.contains("Access-Control-Allow-Private-Network: true"))

            let parts = response.components(separatedBy: "\r\n\r\n")
            #expect(parts.count >= 2)
            let headers = parts[0]
            let body = parts.dropFirst().joined(separator: "\r\n\r\n")

            if headers.contains("Content-Type: application/json") {
                let jsonData = Data(body.utf8)
                let parsed = try? JSONSerialization.jsonObject(with: jsonData)
                #expect(parsed != nil, "Daemon returned invalid JSON for fuzz input #\(i): \(body)")
            }
        }
    }

    @Test("Fuzz shift:// invite parser & X handle importer with 300 inputs")
    func fuzzSocialParsers() {
        let service = SocialGraphPersistenceService()
        var rng = SeededRNG(seed: 0xDEAD_BEEF_0002)

        for _ in 0..<300 {
            let fuzz = rng.nextFuzzString(maxLength: 160)
            if let parsed = service.parseInviteLink(fuzz) {
                let lowered = fuzz.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                #expect(lowered.hasPrefix("capslock://") || lowered.hasPrefix("shift://"))
                #expect(!parsed.friend.id.isEmpty)
                #expect(!parsed.friend.name.isEmpty)
            }

            let imported = service.parseXHandlesImport(fuzz)
            for candidate in imported {
                let handle = candidate.xHandle ?? ""
                #expect(!handle.isEmpty)
                #expect(handle.count <= 30)
                #expect(!handle.contains("@"))
            }
        }

        // Explicitly reject dangerous non-shift schemes & verify duplicate query keys don't crash
        #expect(service.parseInviteLink("javascript:alert(1)") == nil)
        #expect(service.parseInviteLink("file:///etc/passwd") == nil)
        #expect(service.parseInviteLink("https://evil.example/friend?name=x") == nil)
        let dupes = service.parseInviteLink("shift://friend?name=Alice&name=Bob&gh=alice&gh=evil&x=good_user&steam=notasteamid")
        #expect(dupes?.friend.name == "Alice")
        #expect(dupes?.friend.githubHandle == "alice")
        #expect(dupes?.friend.xHandle == "good_user")
        #expect(dupes?.friend.steamID == nil)
    }

    @Test("Fuzz Bluesky handle normalizer, GitHub initials & platform inference")
    func fuzzSocialAndPlatformHelpers() {
        let bsky = BlueskySocialService()
        var rng = SeededRNG(seed: 0xDEAD_BEEF_0003)

        for _ in 0..<250 {
            let fuzz = rng.nextFuzzString(maxLength: 80)
            let normalized = bsky.normalizeHandle(fuzz)
            #expect(!normalized.hasPrefix("@"))

            let initials = GitHubSocialService.initials(from: fuzz)
            #expect(initials.count <= 2)

            let _ = PlayableWebDiscoveryService.inferPlatform(from: fuzz)
        }

        #expect(bsky.normalizeHandle("@alice") == "alice.bsky.social")
        #expect(bsky.normalizeHandle("https://bsky.app/profile/bob.dev") == "bob.dev")
        #expect(bsky.normalizeHandle("   ") == "")
    }

    @Test("Fuzz SafetyGate with 250 adversarial strings & secure-field invariant")
    func fuzzSafetyGate() {
        let gate = SafetyGate()
        var rng = SeededRNG(seed: 0xDEAD_BEEF_0004)

        for _ in 0..<250 {
            let text = rng.nextFuzzString(maxLength: 100)
            let secureVerdict = gate.evaluate(utterance: text, targetRole: "AXSecureTextField")
            if case .blocked = secureVerdict {
                // Invariant holds
            } else {
                Issue.record("AXSecureTextField must always be blocked for input: \(text)")
            }

            let _ = gate.evaluate(utterance: text, targetRole: nil)
        }

        if case .requireApproval = gate.evaluate(utterance: "PLEASE RM -RF /tmp/foo") {
            // Expected
        } else {
            Issue.record("Destructive token 'rm -rf' must require approval")
        }

        if case .allow = gate.evaluate(utterance: "next track") {
            // Expected
        } else {
            Issue.record("Safe utterance 'next track' should be allowed")
        }
    }

    @Test("Fuzz ShiftMotion.rubberBand mathematical bounds and NaN/zero safety")
    func fuzzRubberBandPhysics() {
        let edgeInputs: [(CGFloat, CGFloat, CGFloat)] = [
            (0, 320, 0.55),
            (100, 0, 0.55),
            (100, -50, 0.55),
            (100, 320, 0),
            (100, 320, -1),
            (.nan, 320, 0.55),
            (.infinity, 320, 0.55),
            (-.infinity, 320, 0.55),
            (1_000_000, 320, 0.55),
            (-1_000_000, 320, 0.55)
        ]

        for (overshoot, dim, c) in edgeInputs {
            let result = ShiftMotion.rubberBand(overshoot, dimension: dim, constant: c)
            #expect(result.isFinite)
            if dim > 0 {
                #expect(abs(result) <= dim)
            }
        }
    }

    @Test("Fuzz GameMediaGalleryService slug path-traversal defense")
    func fuzzMediaSlugSafety() {
        let gallery = GameMediaGalleryService()
        let nastyInputs = [
            "../../etc/passwd",
            "/System/Library/CoreServices",
            "game:name*with?bad|chars",
            "../../../Users/victim/.ssh",
            ""
        ]
        for raw in nastyInputs {
            let slug = gallery.slug(for: raw)
            #expect(!slug.contains("/"))
            #expect(!slug.contains(".."))
        }
    }
}
