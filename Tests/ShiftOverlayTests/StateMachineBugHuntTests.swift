import Foundation
import Testing
@testable import ShiftOverlay

@Suite("State Machine & Concurrency Invariants (Pass 2 Bug Hunt)")
struct StateMachineBugHuntTests {

    @Test("approveRelayEvent and denyRelayEvent are idempotent and refuse transitions once resolved")
    @MainActor
    func relayApprovalStateMachineTransitions() throws {
        let store = ShiftStore()
        store.relayEvents.removeAll()
        store.sendMeshRelay(fromAgentID: "kai_grok", toAgentID: "claude_duet", message: "Test approval guard")

        let event = try #require(store.relayEvents.first)
        #expect(event.status == .awaitingApproval)

        // Deny once -> status becomes .denied
        store.denyRelayEvent(event.id)
        #expect(store.relayEvents.first?.status == .denied)

        // Attempting to approve an already-denied relay MUST be rejected!
        store.approveRelayEvent(event.id)
        #expect(store.relayEvents.first?.status == .denied, "Denied relay must never flip back to approved")
    }

    @Test("applyLiveParamPatch rejects NaN/Infinity values and skips version bump on empty/unknown patches")
    @MainActor
    func liveOpsPatchSanitization() throws {
        let store = ShiftStore()
        let beforeVersion = store.liveParamsVersion
        let beforeGravity = try #require(store.activeLiveSession.tunables.first(where: { $0.key == "gravity" })?.value)

        // Unknown keys must NOT increment liveParamsVersion
        store.applyLiveParamPatch(["nonexistent_key": 42.0], source: "Fuzz")
        #expect(store.liveParamsVersion == beforeVersion)

        // NaN and Infinity must be ignored without corrupting the parameter
        store.applyLiveParamPatch(["gravity": Double.nan, "speed": Double.infinity], source: "Fuzz")
        let afterGravity = try #require(store.activeLiveSession.tunables.first(where: { $0.key == "gravity" })?.value)
        #expect(afterGravity == beforeGravity)
        #expect(store.liveParamsVersion == beforeVersion)
    }

    @Test("onLiveRun ranks runs per gameId rather than across unrelated games")
    @MainActor
    func perGameGhostRanking() throws {
        let store = ShiftStore()
        // Seed a high score in an unrelated game
        store.ghostRuns = [
            GhostRun(
                id: "other-1", gameId: "neon-dash-demo", seed: "2026-12-24",
                playerName: "Maya", isAIAgent: false, score: 9999, elapsedMs: 12_000,
                ghostHash: "gh_other", checkpoints: []
            )
        ]

        let onRun = try #require(store.localDaemon.onLiveRun)
        _ = onRun(
            LocalMeshDaemonService.LiveRunRequest(
                gameId: "meshy-arena",
                seed: "2026-12-24",
                playerName: "You",
                score: 420,
                elapsedMs: 18_000,
                ghostHash: "gh_meshy_1",
                checkpoints: []
            )
        )

        // 420 pts is the #1 score in meshy-arena (unrelated neon-dash 9999 must not push it to #2!)
        #expect(store.activeLiveSession.dailyRank == 1)
    }

    @Test("PlaytimeTrackerService flushes elapsed playtime before overwriting an active session on re-launch")
    @MainActor
    func playtimeFlushOnRelaunch() {
        let tracker = PlaytimeTrackerService()
        var recordedDeltas: [Double] = []
        tracker.onPlaytimeDelta = { _, delta in
            recordedDeltas.append(delta)
        }

        // Start a session and backdate its flush timestamp to simulate 5m played before relaunch
        tracker.startSession(gameID: "meshy-1", title: "Meshy Land", filePath: nil, isWeb: true)
        tracker.backdateActiveSessionForTesting(gameID: "meshy-1", secondsAgo: 300)

        // Re-launching the same game must flush the 5 minutes instead of silently losing them!
        tracker.startSession(gameID: "meshy-1", title: "Meshy Land", filePath: nil, isWeb: true)
        #expect(recordedDeltas.reduce(0, +) >= 4.5)
    }
}
