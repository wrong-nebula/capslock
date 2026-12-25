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
}
