import Foundation
import Testing
@testable import ShiftOverlay

@Suite("CAPSLOCK Open Standard (capslock/0.1) Conformance")
struct CapslockStandardTests {
    private let service = CapslockManifestService()

    @Test("All reference example manifests in spec/examples pass strict validation")
    func referenceManifestsPassValidation() throws {
        let repoRoot = ProcessInfo.processInfo.environment["CAPSLOCK_REPO_ROOT"]
            .map { URL(fileURLWithPath: $0) }
            ?? URL(fileURLWithPath: #filePath)
                .deletingLastPathComponent()
                .deletingLastPathComponent()
                .deletingLastPathComponent()
        let examplesDir = repoRoot.appendingPathComponent("spec/examples")
        let files = try FileManager.default.contentsOfDirectory(at: examplesDir, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }

        #expect(files.count >= 4)

        for file in files {
            let data = try Data(contentsOf: file)
            let manifest = try service.decodeAndValidate(data)
            #expect(manifest.spec == CapslockStandard.specVersion)
            let entry = CapslockManifestService.toPlayableWebEntry(manifest)
            #expect(entry.title == manifest.name)
            #expect(entry.urlString == manifest.launch.url)
        }
    }

    @Test("Rejects javascript:, insecure ws:// relays, and unknown capability tokens")
    func rejectsUnsafeManifests() {
        let xssManifest = CapslockManifest(
            spec: CapslockStandard.specVersion,
            id: "evil-xss",
            name: "Evil",
            summary: nil,
            genre: nil,
            launch: .init(url: "javascript:alert(1)", mode: "chrome-app", args: nil, targets: nil),
            portal: nil,
            artwork: nil,
            capabilities: ["presence"],
            relay: nil,
            tunables: nil,
            actions: nil,
            tags: nil
        )
        #expect(throws: CapslockManifestValidationError.unsafeLaunchURL("javascript:alert(1)")) {
            try service.validate(xssManifest)
        }

        let badRelay = CapslockManifest(
            spec: CapslockStandard.specVersion,
            id: "insecure-relay",
            name: "Insecure",
            summary: nil,
            genre: nil,
            launch: .init(url: "https://swingverse.app/", mode: "chrome-app", args: nil, targets: nil),
            portal: nil,
            artwork: nil,
            capabilities: ["voice-party"],
            relay: "ws://public.example.com/ws",
            tunables: nil,
            actions: nil,
            tags: nil
        )
        #expect(throws: CapslockManifestValidationError.unsafeRelayURL("ws://public.example.com/ws")) {
            try service.validate(badRelay)
        }

        let badCap = CapslockManifest(
            spec: CapslockStandard.specVersion,
            id: "bad-cap",
            name: "Bad Cap",
            summary: nil,
            genre: nil,
            launch: .init(url: "https://swingverse.app/", mode: "chrome-app", args: nil, targets: nil),
            portal: nil,
            artwork: nil,
            capabilities: ["presence", "shell-exec"],
            relay: nil,
            tunables: nil,
            actions: nil,
            tags: nil
        )
        #expect(throws: CapslockManifestValidationError.unknownCapability("shell-exec")) {
            try service.validate(badCap)
        }
    }

    @Test("Universal capslock:// portal URI round-trips with legacy shift:// support")
    func portalURIRoundTrip() {
        let built = CapslockPortalURI.build(
            action: "join",
            target: "swingverse",
            targetArg: "sunset-squad-7",
            params: ["seed": "2026-12-24", "relay": "wss://capslock-party-relay.deadweb.workers.dev"]
        )
        let parsed = CapslockPortalURI.parse(built)
        #expect(parsed?.scheme == "capslock")
        #expect(parsed?.action == "join")
        #expect(parsed?.target == "swingverse")
        #expect(parsed?.targetArg == "sunset-squad-7")
        #expect(parsed?.params["seed"] == "2026-12-24")

        let legacy = CapslockPortalURI.parse("shift://ghost/hexgl/gh_fast99")
        #expect(legacy?.scheme == "shift")
        #expect(legacy?.action == "ghost")
        #expect(legacy?.target == "hexgl")
        #expect(legacy?.targetArg == "gh_fast99")

        #expect(CapslockPortalURI.parse("https://swingverse.app/") == nil)
    }

    @Test("Local daemon advertises capslock/0.1 conformance on GET /v1/spec")
    func localDaemonAdvertisesSpec() async throws {
        let daemon = LocalMeshDaemonService()
        let rawResp = await daemon.routeHTTP("GET /v1/spec HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n")
        #expect(rawResp.hasPrefix("HTTP/1.1 200 OK"))
        let body = rawResp.components(separatedBy: "\r\n\r\n").last ?? ""
        let decoded = try JSONDecoder().decode(LocalMeshDaemonService.SpecResponse.self, from: Data(body.utf8))
        #expect(decoded.ok == true)
        #expect(decoded.spec == CapslockStandard.specVersion)
        #expect(decoded.client == "Capslock.app")
        #expect(decoded.capabilities.contains("ghost-splits"))
        #expect(decoded.capabilities.contains("agent-mesh"))
    }

    @Test("Local daemon accepts capslock/0.1 checkpoint and speedKmh telemetry fields")
    func localDaemonAcceptsCheckpointAndSpeedTelemetry() async {
        let daemon = LocalMeshDaemonService()
        final class Box: @unchecked Sendable {
            var checkpoint: String?
            var speed: Double?
        }
        let box = Box()
        daemon.onLiveTelemetry = { req in
            box.checkpoint = req.checkpoint
            box.speed = req.speedKmh
        }
        let payload = #"{"gameId":"swingverse","score":9420,"elapsedMs":28410,"deltaMs":-420,"state":"playing","checkpoint":"8/12","speedKmh":108.4}"#
        let rawReq = "POST /v1/live/telemetry HTTP/1.1\r\nHost: 127.0.0.1:1337\r\nContent-Type: application/json\r\n\r\n\(payload)"
        let rawResp = await daemon.routeHTTP(rawReq)
        #expect(rawResp.hasPrefix("HTTP/1.1 200 OK"))
        #expect(box.checkpoint == "8/12")
        #expect(box.speed == 108.4)
    }

    @Test("Fast-path HTTP router handles 1,000 loopback telemetry & spec packets cleanly under budget")
    func fastPathRouterThroughput() async {
        let daemon = LocalMeshDaemonService()
        let specReq = "GET /v1/spec HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n"
        let telReq = "POST /v1/live/telemetry HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n{\"gameId\":\"swingverse\",\"score\":100,\"elapsedMs\":1000}"

        let start = CFAbsoluteTimeGetCurrent()
        for i in 0..<500 {
            let r1 = await daemon.routeHTTP(specReq)
            let r2 = await daemon.routeHTTP(telReq)
            if i == 0 {
                #expect(r1.hasPrefix("HTTP/1.1 200 OK"))
                #expect(r2.hasPrefix("HTTP/1.1 200 OK"))
            }
        }
        let elapsedMs = (CFAbsoluteTimeGetCurrent() - start) * 1000.0
        #expect(elapsedMs < 500.0, "1,000 routed packets should complete well under 500ms (got \(elapsedMs)ms)")
    }

    @Test("Delta params polling returns zero-alloc unchanged response and drains queued world actions")
    func deltaParamsAndActionQueue() async throws {
        let daemon = LocalMeshDaemonService()
        daemon.onGetLiveParams = { gameId in
            LocalMeshDaemonService.LiveParamsResponse(
                ok: true,
                gameId: gameId ?? "swingverse",
                version: 3,
                params: ["gravity": 0.85]
            )
        }

        // Unchanged version with no queued actions -> compact unchanged response
        let unchangedResp = await daemon.routeHTTP("GET /v1/live/params?gameId=swingverse&sinceVersion=3 HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n")
        #expect(unchangedResp.contains(#"{"ok":true,"unchanged":true}"#))

        // Enqueue a declarative game action via POST /v1/live/action
        let actReq = "POST /v1/live/action HTTP/1.1\r\nHost: 127.0.0.1:1337\r\nContent-Type: application/json\r\n\r\n{\"gameId\":\"swingverse\",\"actionId\":\"restart-drop\"}"
        let actResp = await daemon.routeHTTP(actReq)
        #expect(actResp.hasPrefix("HTTP/1.1 200 OK"))

        // Next poll with same sinceVersion MUST deliver the queued action and then drain
        let withActionResp = await daemon.routeHTTP("GET /v1/live/params?gameId=swingverse&sinceVersion=3 HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n")
        let body = withActionResp.components(separatedBy: "\r\n\r\n").last ?? ""
        let decoded = try JSONDecoder().decode(LocalMeshDaemonService.LiveParamsResponse.self, from: Data(body.utf8))
        #expect(decoded.actions?.first?.actionId == "restart-drop")

        // Subsequent poll returns unchanged again
        let drainedResp = await daemon.routeHTTP("GET /v1/live/params?gameId=swingverse&sinceVersion=3 HTTP/1.1\r\nHost: 127.0.0.1:1337\r\n\r\n")
        #expect(drainedResp.contains(#"{"ok":true,"unchanged":true}"#))
    }

    @Test("CryptoKit SHA-256 GhostReceipt verifies offline and rejects tampering")
    func ghostReceiptVerification() {
        let receipt = CapslockGhostReceipt.create(
            gameId: "swingverse",
            seed: "2026-12-24",
            player: "Kai Sato",
            score: 14820,
            elapsedMs: 38420,
            checkpoints: [4200, 9100, 14800],
            issuedAt: "2026-12-24T12:00:00Z"
        )
        #expect(receipt.digest.hasPrefix("sha256:"))
        #expect(receipt.verify() == true)

        let tampered = CapslockGhostReceipt(
            spec: receipt.spec,
            gameId: receipt.gameId,
            seed: receipt.seed,
            player: receipt.player,
            score: 999999,
            elapsedMs: receipt.elapsedMs,
            checkpoints: receipt.checkpoints,
            issuedAt: receipt.issuedAt,
            digest: receipt.digest
        )
        #expect(tampered.verify() == false)
    }
}
