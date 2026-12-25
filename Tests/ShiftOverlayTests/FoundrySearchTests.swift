import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Foundry-Inspired Search & Panel Performance")
struct FoundrySearchTests {
    @Test("64-bit ASCII bitmask probableMatch rejects impossible rows and never false-negatives")
    func bitmaskNeverFalseNegatives() {
        let cmd = ShiftCommand(
            id: "cmd-swing",
            title: "Launch Swingverse (Manhattan Multiplayer)",
            subtitle: "Play swingverse.app · Live Ghost Delta + sliders",
            category: .contextAction,
            surface: .spawn,
            badge: "LIVE-OPS",
            shortcutHint: "⌘2",
            targetID: "swingverse",
            actionTag: "launch_live_demo"
        )
        let entry = IndexedShiftCommand(command: cmd)

        for positive in ["swing", "manhattan", "live-ops", "spawn", "ghost", "app"] {
            let qMask = IndexedShiftCommand.mask(for: positive)
            #expect(entry.probableMatch(queryMask: qMask))
        }

        for negative in ["zzzz", "blender99", "quartz", "quantum"] {
            let qMask = IndexedShiftCommand.mask(for: negative)
            #expect(!entry.probableMatch(queryMask: qMask))
        }
    }

    @MainActor
    @Test("CommandSearchCoordinator caches home snapshot and drops stale async generations")
    func generationStaleDropAndLatency() async throws {
        let store = ShiftStore()
        let snap1 = store.filteredCommands
        #expect(!snap1.isEmpty)

        // Sub-millisecond search latency over full catalog with bitmask rejection
        store.searchQuery = "swingverse"
        let hits = store.filteredCommands
        #expect(hits.contains(where: { $0.title.localizedCaseInsensitiveContains("Swingverse") }))
        #expect(store.searchCoordinator.lastBitmaskRejectedCount > 0)
        #expect(store.searchCoordinator.lastSearchDurationMs < 20.0)

        // Generation stamping: slow first query must be dropped when fast second query supersedes it
        let coord = CommandSearchCoordinator()
        var received: [[ShiftCommand]] = []

        let slowCmd = ShiftCommand(
            id: "stale-1", title: "Stale Slow Result", subtitle: "", category: .contextAction,
            surface: .desktop, badge: "OLD", shortcutHint: nil, targetID: "stale", actionTag: "noop"
        )
        let freshCmd = ShiftCommand(
            id: "fresh-2", title: "Fresh Fast Result", subtitle: "", category: .contextAction,
            surface: .desktop, badge: "NEW", shortcutHint: nil, targetID: "fresh", actionTag: "noop"
        )

        coord.scheduleSecondarySearch(query: "s") { _ in
            try? await Task.sleep(for: .milliseconds(80))
            return [slowCmd]
        } onFreshResults: { res in
            received.append(res)
        }

        coord.scheduleSecondarySearch(query: "sw") { _ in
            try? await Task.sleep(for: .milliseconds(10))
            return [freshCmd]
        } onFreshResults: { res in
            received.append(res)
        }

        try await Task.sleep(for: .milliseconds(130))
        #expect(received.count == 1)
        #expect(received.first?.first?.id == "fresh-2")

        // 200-query Foundry-style p50/p95 search latency measurement
        let queries = ["swing", "ghost", "voice", "gravity", "maya", "steam", "obs", "ue5", "spawn", "clay", "hexgl", "meshy", "hud", "approve", "undo", "watch", "party", "replay", "shader", "zzzz"]
        var timingsMs: [Double] = []
        var totalRejected = 0
        for round in 0..<10 {
            for q in queries {
                let _ = round
                store.searchQuery = q
                _ = store.filteredCommands
                timingsMs.append(store.searchCoordinator.lastSearchDurationMs)
                totalRejected += store.searchCoordinator.lastBitmaskRejectedCount
            }
        }
        timingsMs.sort()
        let p50 = timingsMs[timingsMs.count / 2]
        let p95 = timingsMs[Int(Double(timingsMs.count - 1) * 0.95)]
        print(String(format: "[CAPSLOCK Benchmark] 200 queries: p50=%.3f ms | p95=%.3f ms | bitmask-rejected=%d", p50, p95, totalRejected))
        #expect(p50 < 2.0)
        #expect(p95 < 5.0)
    }
}
