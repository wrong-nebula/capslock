import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Local HTTP Daemon (:4820) End-to-End Routes")
struct DaemonIntegrationTests {

    @Test("All daemon HTTP routes return valid status, CORS/PNA headers, and JSON payloads")
    func daemonRoutesEndToEnd() async throws {
        let daemon = LocalMeshDaemonService()
        daemon.onGetState = {
            LocalMeshDaemonService.StateResponse(
                ok: true, port: 4820, activeSurface: "spawn",
                frontmostApp: "Google Chrome", activeAgents: 2,
                pendingApprovals: 1, partySummary: "Maya · Kai"
            )
        }
        daemon.onRelay = { req in "Queued \(req.from) -> \(req.to)" }
        daemon.onProgress = { req in "Progress \(Int(req.progress * 100))%" }
        daemon.onVoice = { req in "Ran \(req.utterance)" }
        daemon.onLiveSession = { req in
            LocalMeshDaemonService.LiveParamsResponse(
                ok: true, gameId: req.gameId, version: 3, params: ["gravity": 0.85]
            )
        }
        daemon.onGetLiveParams = { gameId in
            LocalMeshDaemonService.LiveParamsResponse(
                ok: true, gameId: gameId ?? "neon", version: 3, params: ["gravity": 0.85]
            )
        }
        daemon.onGetLiveGhosts = { _, _ in
            [GhostRun(id: "g1", gameId: "neon", seed: "2026-12-24", playerName: "Maya", isAIAgent: false, score: 1500, elapsedMs: 22_000, ghostHash: "abc", checkpoints: [5000])]
        }

        // 1. CORS + Private Network Access Preflight
        let preflight = await daemon.routeHTTP("OPTIONS /v1/live/params HTTP/1.1\r\nHost: 127.0.0.1:4820\r\n\r\n")
        #expect(preflight.hasPrefix("HTTP/1.1 204 No Content"))
        #expect(preflight.contains("Access-Control-Allow-Private-Network: true"))

        // 2. GET /health
        let health = await daemon.routeHTTP("GET /health HTTP/1.1\r\nHost: 127.0.0.1:4820\r\n\r\n")
        #expect(health.hasPrefix("HTTP/1.1 200 OK"))
        #expect(health.contains("\"activeSurface\":\"spawn\""))

        // 3. GET /v1/sdk/capslock-live.js (and legacy /v1/sdk/shift-live.js alias)
        let sdk = await daemon.routeHTTP("GET /v1/sdk/capslock-live.js HTTP/1.1\r\nHost: 127.0.0.1:4820\r\n\r\n")
        #expect(sdk.hasPrefix("HTTP/1.1 200 OK"))
        #expect(sdk.contains("application/javascript"))
        #expect(sdk.contains("CapslockLive"))
        #expect(sdk.contains("meshy.land"))

        let legacySdk = await daemon.routeHTTP("GET /v1/sdk/shift-live.js HTTP/1.1\r\nHost: 127.0.0.1:4820\r\n\r\n")
        #expect(legacySdk.hasPrefix("HTTP/1.1 200 OK"))

        // 4. POST /v1/relay
        let relay = await daemon.routeHTTP("POST /v1/relay HTTP/1.1\r\n\r\n{\"from\":\"@kai/grok\",\"to\":\"@you/claude\",\"message\":\"sync\"}")
        #expect(relay.hasPrefix("HTTP/1.1 200 OK"))
        #expect(relay.contains("Queued @kai/grok -> @you/claude"))

        // 5. POST /v1/live/session + GET /v1/live/params + GET /v1/live/ghosts
        let session = await daemon.routeHTTP("POST /v1/live/session HTTP/1.1\r\n\r\n{\"gameId\":\"meshy-1\",\"title\":\"Meshy Land\"}")
        #expect(session.hasPrefix("HTTP/1.1 200 OK"))
        #expect(session.contains("\"version\":3"))

        let params = await daemon.routeHTTP("GET /v1/live/params?gameId=meshy-1 HTTP/1.1\r\n\r\n")
        #expect(params.hasPrefix("HTTP/1.1 200 OK"))
        #expect(params.contains("\"gravity\":0.85"))

        let ghosts = await daemon.routeHTTP("GET /v1/live/ghosts?gameId=neon HTTP/1.1\r\n\r\n")
        #expect(ghosts.hasPrefix("HTTP/1.1 200 OK"))
        #expect(ghosts.contains("\"playerName\":\"Maya\""))

        // 6. Malformed JSON -> 400; unknown route -> 404
        let bad = await daemon.routeHTTP("POST /v1/relay HTTP/1.1\r\n\r\n{not-json")
        #expect(bad.hasPrefix("HTTP/1.1 400 Bad Request"))

        let missing = await daemon.routeHTTP("GET /v1/does-not-exist HTTP/1.1\r\n\r\n")
        #expect(missing.hasPrefix("HTTP/1.1 404 Not Found"))
    }
}
