import Foundation
import Network
import Testing
@testable import ShiftOverlay

@Suite("Game library catalog")
struct GameLibraryCatalogTests {
    private static let feed = Data("""
    {"ok":true,"games":[
      {"id":"url-chess-com","slug":"chess-com","title":"Chess.com","tagline":"Play blitz","authorHandle":"chesscom","sourceKind":"url","playUrl":"https://www.chess.com/play","tags":["chess","strategy","multiplayer"]},
      {"slug":"hexgl","title":"HexGL","playUrl":"https://hexgl.bkcore.com/play/","tags":["racing"]},
      {"slug":"toybox","title":"Physics Toybox","tagline":"Like chess, but it falls over","sourceKind":"clay","playUrl":"https://clay.now/?exp=toybox","tags":["sandbox"]},
      {"slug":"hexgl","title":"Duplicate","playUrl":"https://example.com/"},
      {"slug":"bad-scheme","title":"Script","playUrl":"javascript:alert(1)"},
      {"slug":"local-file","title":"File","playUrl":"file:///etc/passwd"},
      {"slug":"plain-http","title":"Http","playUrl":"http://example.com/"}
    ]}
    """.utf8)

    @Test("Keeps real https games once each and drops unsafe addresses")
    func decodesSafely() {
        let games = CapslockCatalogService.entries(from: Self.feed)
        #expect(games.map(\.catalogSlug) == ["chess-com", "hexgl", "toybox"])
        #expect(games[0].id == "url-chess-com")
        #expect(games[0].genre == "Chess")
        #expect(games[1].id == "registry-hexgl")
        #expect(games[2].platform == .clay)
        #expect(CapslockCatalogService.entries(from: Data("nonsense".utf8)).isEmpty)
    }

    @Test("Games on any website are web games, never the built-in demo")
    func otherWebsitesAreNotLocal() {
        let games = CapslockCatalogService.entries(from: Self.feed)
        #expect(games.map(\.platform) == [.web, .web, .clay])
        for game in games {
            let url = URL(string: game.urlString)
            #expect(url?.isFileURL == false)
            #expect(url.flatMap(WebBrowserLauncherService.appModeArgument(for:)) == "--app=\(game.urlString)")
        }
    }

    @Test("The demo keeps its full address when the app folder is a relative URL")
    @MainActor
    func demoAddressIsComplete() {
        let page = URL(fileURLWithPath: "Contents/Resources", relativeTo: URL(fileURLWithPath: "/Applications/Some App.app/"))
            .appendingPathComponent("web-sdk/demo.html")
        let url = ShiftStore.demoURL(page, seed: "7", rival: "A B")
        #expect(url.absoluteString == "file:///Applications/Some%20App.app/Contents/Resources/web-sdk/demo.html?seed=7&rival=A%20B")
        #expect(WebBrowserLauncherService.appModeArgument(for: URL(string: "Contents/demo.html?seed=7")!) == nil)
    }

    @Test("Title matches rank above description matches, and every word must match")
    func ranksSearch() {
        let games = CapslockCatalogService.entries(from: Self.feed)
        let search = { (query: String, tag: String?) in
            CapslockCatalogService.search(games, query: query, tag: tag).compactMap(\.catalogSlug)
        }
        #expect(search("  CHESS ", nil) == ["chess-com", "toybox"])
        #expect(search("chess strategy", nil) == ["chess-com"])
        #expect(search("chess", "sandbox") == ["toybox"])
        #expect(search("minecraft", nil).isEmpty)
        #expect(search("", nil).count == 3)
    }

    @Test("Filters show kinds of games, not where they come from")
    func meaningfulTags() {
        let games = CapslockCatalogService.entries(from: Data("""
        {"games":[
          {"slug":"a","title":"A","playUrl":"https://a.example/","tags":["web","webgl","racing","3d"]},
          {"slug":"b","title":"B","playUrl":"https://b.example/","tags":["top","racing"]}
        ]}
        """.utf8))
        #expect(games.map(\.genre) == ["Racing", "Racing"])
        #expect(CapslockCatalogService.topTags(games, limit: 5) == ["racing", "3d"])
        #expect(CapslockCatalogService.displayName(forTag: "3d") == "3D")
    }

    @Test("Squad links are left for the squad code")
    @MainActor
    func ignoresOtherLinks() throws {
        #expect(ShiftStore().handleGameLink(try #require(URL(string: "capslock://join/world/room"))) == false)
    }

    @Test("Pins saved before the library existed still load")
    func decodesOldPins() throws {
        let game = CapslockCatalogService.entries(from: Self.feed)[0]
        var object = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(game)) as? [String: Any])
        object["catalogSlug"] = nil
        let old = try JSONDecoder().decode(PlayableWebEntry.self, from: JSONSerialization.data(withJSONObject: object))
        #expect(old.catalogSlug == nil)
        #expect(old.title == "Chess.com")
    }
}

@Suite("Anonymous play counts")
@MainActor
struct UsageStatsTests {
    private final class Sent: @unchecked Sendable {
        private let lock = NSLock()
        private var stored: [UsageStatsService.Event] = []
        var events: [UsageStatsService.Event] { lock.withLock { stored } }
        func add(_ event: UsageStatsService.Event) { lock.withLock { stored.append(event) } }
    }

    private func makeService(_ sent: Sent, suite: String = UUID().uuidString) throws -> UsageStatsService {
        UsageStatsService(
            defaults: try #require(UserDefaults(suiteName: suite)),
            endpoint: URL(string: "http://127.0.0.1:9/")
        ) { _, event in sent.add(event) }
    }

    @Test("Tests and development builds have no live endpoint")
    func neverLiveInTests() {
        #expect(UsageStatsService.defaultEndpoint() == nil)
    }

    @Test("A play from a search records the search once, the pick, and the play")
    func recordsSearchThenPlay() throws {
        let sent = Sent()
        let stats = try makeService(sent)
        stats.noteSearchTyped("ch", matches: 9)
        stats.noteSearchTyped("chess", matches: 2)
        stats.notePlay(slug: "chess-com", searchQuery: " Chess ", matches: 2)
        stats.notePlay(slug: "hexgl", searchQuery: "", matches: 0)
        stats.notePlayEnded(slug: "chess-com", seconds: 95)
        stats.notePlayEnded(slug: "chess-com", seconds: 1)
        #expect(sent.events.map(\.kind) == ["search", "search_pick", "app_play", "app_play", "play_end"])
        #expect(sent.events[0].target == "chess")
        #expect(sent.events[0].value == 2)
        #expect(sent.events[4].value == 95)
        #expect(sent.events.allSatisfy { $0.surface == "app" })
    }

    @Test("Turning it off stops everything and is remembered")
    func optOut() throws {
        let sent = Sent()
        let suite = UUID().uuidString
        let stats = try makeService(sent, suite: suite)
        stats.setEnabled(false)
        stats.noteOpened()
        stats.notePlay(slug: "chess-com", searchQuery: "chess", matches: 1)
        #expect(sent.events.isEmpty)
        #expect(try makeService(sent, suite: suite).isEnabled == false)
    }

    @Test("Opens count once a day and the id changes with the day")
    func dailySession() throws {
        let sent = Sent()
        let stats = try makeService(sent)
        let day = Date(timeIntervalSince1970: 1_800_000_000)
        stats.noteOpened(now: day)
        stats.noteOpened(now: day.addingTimeInterval(60))
        stats.noteOpened(now: day.addingTimeInterval(86_400))
        #expect(sent.events.count == 2)
        #expect(sent.events[0].visitor != sent.events[1].visitor)
    }
}

@Suite("Local bridge port")
struct BridgePortTests {
    /// Holds a port on every interface, the way most dev servers do.
    private final class Occupant {
        let fd: Int32
        let port: UInt16
        init() throws {
            let fd = socket(AF_INET, SOCK_STREAM, 0)
            var address = sockaddr_in()
            address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
            address.sin_family = sa_family_t(AF_INET)
            var length = socklen_t(MemoryLayout<sockaddr_in>.size)
            let bound = withUnsafeMutablePointer(to: &address) { pointer in
                pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { socketAddress -> Bool in
                    guard Darwin.bind(fd, socketAddress, length) == 0, listen(fd, 8) == 0 else { return false }
                    return getsockname(fd, socketAddress, &length) == 0
                }
            }
            self.fd = fd
            port = UInt16(bigEndian: address.sin_port)
            try #require(bound)
        }
        deinit { close(fd) }
    }

    @MainActor
    private func startAndWait(_ daemon: LocalMeshDaemonService) async -> Bool {
        await withCheckedContinuation { continuation in
            var answered = false
            daemon.onListeningChanged = { online in
                guard !answered else { return }
                answered = true
                continuation.resume(returning: online)
            }
            daemon.start()
        }
    }

    private func freePort() throws -> UInt16 { try Occupant().port }

    @Test("1337 is the default and 4820 the fallback")
    func defaults() {
        #expect(LocalMeshDaemonService.candidatePorts == [1337, 4820])
        #expect(LocalMeshDaemonService().port == 1337)
    }

    @Test("Uses the first port when it is free")
    func firstPort() async throws {
        let (first, second) = (try freePort(), try freePort())
        let daemon = LocalMeshDaemonService(candidatePorts: [first, second])
        #expect(await startAndWait(daemon))
        #expect(daemon.port == first)
        daemon.stop()
    }

    @Test("Leaves another server's port alone, falls back, and reports the real port")
    func fallback() async throws {
        let taken = try Occupant()
        let second = try freePort()
        let daemon = LocalMeshDaemonService(candidatePorts: [taken.port, second])
        #expect(await startAndWait(daemon))
        #expect(daemon.port == second)
        let (data, _) = try await URLSession.shared.data(from: #require(URL(string: "http://127.0.0.1:\(second)/v1/spec")))
        let spec = try JSONDecoder().decode(LocalMeshDaemonService.SpecResponse.self, from: data)
        #expect(spec.port == second)
        #expect(spec.sdkURL.contains(":\(second)/"))
        daemon.stop()
    }

    @Test("Reports offline when every port is taken")
    func allTaken() async throws {
        let taken = try Occupant()
        let daemon = LocalMeshDaemonService(candidatePorts: [taken.port])
        #expect(await startAndWait(daemon) == false)
        withExtendedLifetime(taken) {}
    }
}
