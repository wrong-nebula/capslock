import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Recommendation Engine & Library Stats")
struct RecommendationAndLibraryTests {

    @Test("Backward-compatible decoding of legacy GameLibraryStats JSON")
    func legacyLibraryStatsDecoding() throws {
        let legacyJSON = """
        {
          "gameID": "disc-meshy-land",
          "isFavorite": true,
          "launchCount": 4
        }
        """
        let data = Data(legacyJSON.utf8)
        let decoded = try JSONDecoder().decode(GameLibraryStats.self, from: data)
        #expect(decoded.gameID == "disc-meshy-land")
        #expect(decoded.isFavorite == true)
        #expect(decoded.launchCount == 4)
        #expect(decoded.playMinutes == 0)
        #expect(decoded.preferAppWindow == true)
        #expect(decoded.enableMetalHUD == false)
        #expect(decoded.preferredAudioOutputUID == nil)
        #expect(decoded.playtimeLabel == "<1m")
    }

    @Test("Playtime formatting across minute and hour boundaries")
    func playtimeFormatting() {
        #expect(GameLibraryStats(gameID: "a", launchCount: 0, playMinutes: 0).playtimeLabel == "0m")
        #expect(GameLibraryStats(gameID: "b", launchCount: 1, playMinutes: 0.2).playtimeLabel == "<1m")
        #expect(GameLibraryStats(gameID: "c", launchCount: 2, playMinutes: 42.4).playtimeLabel == "42m")
        #expect(GameLibraryStats(gameID: "d", launchCount: 5, playMinutes: 150).playtimeLabel == "2.5h")
    }

    @Test("Recommendation engine enforces MMR diversity, dismissals, and friend-build boost")
    func recommendationRankingInvariants() throws {
        let engine = WorldRecommendationEngine()
        let webEntries = [
            PlayableWebEntry(
                id: "clay-1", title: "Clay One", subtitle: "Sub", platform: .clay,
                genre: "WebGPU", urlString: "https://clay.now/1", hasDailySeed: true,
                activePlayers: 50, isUserPinned: false, tags: ["webgpu", "creative"], juiceScore: 95
            ),
            PlayableWebEntry(
                id: "clay-2", title: "Clay Two", subtitle: "Sub", platform: .clay,
                genre: "WebGPU", urlString: "https://clay.now/2", hasDailySeed: true,
                activePlayers: 45, isUserPinned: false, tags: ["webgpu", "creative"], juiceScore: 94
            ),
            PlayableWebEntry(
                id: "meshy-1", title: "Meshy World", subtitle: "Sub", platform: .meshy,
                genre: "3D Web", urlString: "https://meshy.land/", hasDailySeed: false,
                activePlayers: 120, isUserPinned: false, tags: ["webgpu", "friend-build"], juiceScore: 92
            ),
            PlayableWebEntry(
                id: "dismissed-1", title: "Skipped Game", subtitle: "Sub", platform: .spawn,
                genre: "Arena", urlString: "https://spawn.co", hasDailySeed: true,
                activePlayers: 999, isUserPinned: false, tags: ["arcade"], juiceScore: 99
            )
        ]

        var taste = TasteProfile.initial
        taste.dismissedIDs.insert("dismissed-1")

        let ctx = WorldRecommendationEngine.Context(
            mood: .auto,
            activeSurface: .desktop,
            hasGamepadConnected: false,
            friends: [],
            challenges: [],
            taste: taste,
            hourOfDay: 20
        )

        let ranked = engine.rank(webEntries: webEntries, localExperiences: [], context: ctx, limit: 3)
        #expect(ranked.count == 3)
        #expect(!ranked.contains(where: { $0.id == "dismissed-1" }))

        let top = try #require(ranked.first)
        #expect(top.id == "meshy-1")
        #expect(top.primaryReason.contains("GitHub/X mutual"))
    }

    @Test("Platform inference covers all supported playable web & cloud hosts", arguments: [
        ("https://meshy.land/world/1", WebGamePlatform.meshy),
        ("https://clay.now/lab", WebGamePlatform.clay),
        ("https://spawn.co/room/abc", WebGamePlatform.spawn),
        ("https://opengame.io/drift", WebGamePlatform.opengame),
        ("https://astrocade.com/play", WebGamePlatform.astrocade),
        ("https://remix.gg/bracket", WebGamePlatform.remix),
        ("https://dev.itch.io/hyper-cube", WebGamePlatform.itch),
        ("https://play.rosebud.ai/games/1", WebGamePlatform.rosebud),
        ("https://app.spline.design/community", WebGamePlatform.spline),
        ("https://www.spatial.io/s/hub", WebGamePlatform.spatial),
        ("https://huggingface.co/spaces/foo/bar", WebGamePlatform.hfSpaces),
        ("https://www.xbox.com/play", WebGamePlatform.cloud),
        ("https://play.geforcenow.com/mall", WebGamePlatform.cloud),
        ("https://swingverse.app/", WebGamePlatform.web),
        ("https://claude.ai/artifact/abc", WebGamePlatform.web),
        ("http://localhost:5173/", WebGamePlatform.local),
        ("file:///tmp/demo.html", WebGamePlatform.local)
    ])
    func platformInference(url: String, expected: WebGamePlatform) {
        #expect(PlayableWebDiscoveryService.inferPlatform(from: url) == expected)
    }
}
