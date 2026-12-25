import Foundation
import Testing
@testable import ShiftOverlay

@Suite("GlideCore Embedded Integration & Conflict-Free Coexistence")
struct GlideIntegrationTests {

    @Test("Zero-token screen watcher grammar parses visual-finish, OCR-action, and cancel phrases")
    func watcherCommandParsing() throws {
        let buildWatch = try #require(GlideBridgeService.parseWatchCommand("tell me when UE5 finishes baking shaders"))
        #expect(buildWatch.trigger == .visuallyFinished)
        #expect(buildWatch.followUpCommand == nil)

        let lobbyWatch = try #require(GlideBridgeService.parseWatchCommand("click Join when Maya's lobby opens"))
        #expect(lobbyWatch.followUpCommand == "click Join")

        #expect(GlideBridgeService.isCancelWatchersCommand("stop watching"))
        #expect(GlideBridgeService.isCancelWatchersCommand("cancel watchers"))
        #expect(!GlideBridgeService.isCancelWatchersCommand("play swingverse"))
    }

    @Test("Multi-step ActionJournal rewind command detection")
    func rewindCommandParsing() {
        #expect(GlideBridgeService.isRewindCommand("undo all of that"))
        #expect(GlideBridgeService.isRewindCommand("rewind that"))
        #expect(GlideBridgeService.isRewindCommand("undo last task"))
        #expect(!GlideBridgeService.isRewindCommand("open steam"))
    }

    @Test("ShiftStore routes watcher setup and cancellation at T0 with 0 tokens and refreshes custom vocab")
    @MainActor
    func storeWatcherAndCustomVocab() {
        let store = ShiftStore()
        store.refreshGlideCustomVocabulary()
        #expect(store.glideVoiceUpgrades.vocabCount >= 8)

        store.processVoiceUtterance("ping me when UE5 finishes baking shaders")
        #expect(store.lastExecutedTier == .t0Grammar)
        #expect(store.activeWatcherSummary != nil)

        store.processVoiceUtterance("stop watching")
        #expect(store.activeWatcherSummary == nil)
    }

    @Test("Command frecency ranking, hard-stop arrow bounds, and per-game HUD opacity cycling")
    @MainActor
    func frecencyAndHUDOpacity() throws {
        let store = ShiftStore()
        let commands = store.filteredCommands
        #expect(commands.count >= 3)

        // Hard-stop at top & bottom (no wrap-around overshoot)
        store.selectFirstCommand()
        let firstID = store.selectedCommandID
        store.selectPreviousCommand()
        #expect(store.selectedCommandID == firstID)

        store.selectLastCommand()
        let lastID = store.selectedCommandID
        store.selectNextCommand()
        #expect(store.selectedCommandID == lastID)

        // Frecency boosts a frequently-used command into frecentTopCommands and resets cleanly
        let target = try #require(commands.last)
        store.recordCommandFrecency(id: target.id)
        store.recordCommandFrecency(id: target.id)
        #expect(store.frecencyScore(for: target.id) > 1.0)
        #expect(store.frecentTopCommands.contains(where: { $0.id == target.id }))
        store.resetCommandFrecency(id: target.id)
        #expect(store.frecencyScore(for: target.id) == 0)

        // Per-game HUD opacity cycles 1.0 -> 0.85 -> 0.65 -> 1.0 independently per game/surface
        store.hudPins = HUDPinSettings()
        store.setSurfaceFocus(.unreal)
        #expect(store.activeHUDOpacity == 1.0)
        store.cycleActiveHUDOpacity()
        #expect(abs(store.activeHUDOpacity - 0.85) < 0.001)
        store.cycleActiveHUDOpacity()
        #expect(abs(store.activeHUDOpacity - 0.65) < 0.001)
        store.setSurfaceFocus(.steam)
        #expect(store.activeHUDOpacity == 1.0)
    }
}
