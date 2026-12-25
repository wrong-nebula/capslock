import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Clay <-> CAPSLOCK Bridge & Deterministic Seed Tests")
struct ClayBridgeTests {
    @Test("Deterministic daily seed token is URL-safe base64url and repeatable")
    func deterministicDailySeedToken() {
        let a = PlayableWebDiscoveryService.buildDailySeedToken(slug: "flight_game", dateString: "2026-12-25")
        let b = PlayableWebDiscoveryService.buildDailySeedToken(slug: "flight_game", dateString: "2026-12-25")
        #expect(a == b)
        #expect(!a.isEmpty)
        #expect(!a.contains("+"))
        #expect(!a.contains("/"))
        #expect(!a.contains("="))
    }

    @Test("Clay daily seed URL injects base64url seed and capslock=1 flag")
    func clayDailySeedURL() throws {
        let url = try #require(
            PlayableWebDiscoveryService.buildDailySeedURL(
                for: "https://clay.now/?exp=flight_game",
                slug: "clay-flight-game",
                dateString: "2026-12-25"
            )
        )
        let comps = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false))
        let items = Dictionary(uniqueKeysWithValues: (comps.queryItems ?? []).map { ($0.name, $0.value ?? "") })
        #expect(items["exp"] == "flight_game")
        #expect(items["capslock"] == "1")
        #expect(items["seed"] == PlayableWebDiscoveryService.buildDailySeedToken(slug: "flight_game", dateString: "2026-12-25"))
    }

    @Test("External web game daily seed URL uses ISO date string")
    func externalDailySeedURL() throws {
        let url = try #require(
            PlayableWebDiscoveryService.buildDailySeedURL(
                for: "https://swingverse.app/",
                slug: "swingverse",
                dateString: "2026-12-25"
            )
        )
        #expect(url.absoluteString.contains("seed=2026-12-25"))
    }

    @Test("Two-way Clay remix URL preserves Clay exp slug and wraps external games with ?import=")
    func twoWayClayRemixURL() throws {
        let clayRemix = try #require(
            PlayableWebDiscoveryService.buildClayRemixURL(
                for: "https://clay.wrong.systems/?exp=tokyo_loft&capslock=1",
                slug: "tokyo_loft"
            )
        )
        #expect(clayRemix.absoluteString == "https://clay.now/?exp=tokyo_loft")

        let externalImport = try #require(
            PlayableWebDiscoveryService.buildClayRemixURL(
                for: "https://capslock.run/hosted/neon-dash/",
                slug: "neon-dash"
            )
        )
        #expect(externalImport.host == "clay.now")
        #expect(externalImport.absoluteString.contains("import="))
        #expect(externalImport.absoluteString.contains("neon-dash"))
    }
}
