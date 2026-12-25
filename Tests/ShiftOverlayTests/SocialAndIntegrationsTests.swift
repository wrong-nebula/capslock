import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Social Connectors & Local macOS Integrations")
struct SocialAndIntegrationsTests {

    @Test("capslock:// invite link round-trip preserves human + federated agent identity (and parses legacy shift://)")
    func shiftInviteRoundTrip() throws {
        let persistence = SocialGraphPersistenceService()
        let link = persistence.makeInviteLink(
            name: "Alex Rivera",
            githubHandle: "alexrivera",
            xHandle: "alexr",
            steamID: "76561198000000001",
            agentHandle: "@alex/claude",
            activeWorld: "Meshy Land"
        )

        #expect(link.hasPrefix("capslock://friend?"))
        let parsed = try #require(persistence.parseInviteLink(link))
        #expect(parsed.friend.name == "Alex Rivera")
        #expect(parsed.friend.githubHandle == "alexrivera")
        #expect(parsed.friend.xHandle == "alexr")
        #expect(parsed.friend.steamID == "76561198000000001")
        #expect(parsed.friend.playableTitle == "Meshy Land")
        #expect(parsed.agentHandle == "@alex/claude")
        #expect(parsed.friend.linkedPlatformBadges.contains("GH"))
        #expect(parsed.friend.linkedPlatformBadges.contains("X"))
        #expect(parsed.friend.linkedPlatformBadges.contains("STEAM"))

        // Backwards compatibility with legacy shift:// invite links
        let legacy = try #require(persistence.parseInviteLink("shift://friend?name=Legacy&gh=octocat"))
        #expect(legacy.friend.name == "Legacy")
        #expect(legacy.friend.githubHandle == "octocat")
    }

    @Test("X mutuals importer handles JSON objects, JSON strings, URLs, and deduplication")
    func xMutualsImporterFormats() {
        let persistence = SocialGraphPersistenceService()

        let jsonObjects = #"[{"username":"@alice","name":"Alice"},{"screen_name":"bob"},{"handle":"alice"}]"#
        let parsedObj = persistence.parseXHandlesImport(jsonObjects)
        #expect(parsedObj.count == 2)
        #expect(parsedObj.first?.xHandle == "alice")
        #expect(parsedObj.first?.name == "Alice")

        let plainList = "https://x.com/charlie, @dana\n@CHARLIE  https://twitter.com/eve/"
        let parsedPlain = persistence.parseXHandlesImport(plainList)
        #expect(parsedPlain.count == 3)
        #expect(Set(parsedPlain.compactMap(\.xHandle)) == Set(["charlie", "dana", "eve"]))
    }

    @Test("Share intent URLs build properly for X and Bluesky")
    func shareIntentBuilders() throws {
        let social = SocialGraphPersistenceService()
        let bsky = BlueskySocialService()

        let xURL = try #require(social.makeXShareIntentURL(text: "Beat 1680 pts on Neon Dash #SHIFT"))
        #expect(xURL.host == "x.com")

        let bskyURL = try #require(bsky.makeShareIntentURL(text: "Beat 1680 pts on Neon Dash #SHIFT"))
        #expect(bskyURL.host == "bsky.app")
    }

    @Test("Local macOS CoreAudio, Browser, and Universal Game scanners run cleanly without crashing")
    func localMacOSScannersSmokeTest() {
        let audio = CoreAudioDeviceService()
        let devices = audio.listDevices()
        for dev in devices {
            #expect(!dev.uid.isEmpty)
            #expect(!dev.name.isEmpty)
        }

        let browsers = WebBrowserLauncherService()
        let profiles = browsers.detectChromeProfiles()
        #expect(!profiles.isEmpty)

        let scanner = UniversalGameLibraryScanner()
        let discovered = scanner.discoverAll()
        let uniqueIDs = Set(discovered.map(\.id))
        #expect(uniqueIDs.count == discovered.count)
    }
}
