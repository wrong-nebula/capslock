import CryptoKit
import Foundation
import Testing
@testable import ShiftOverlay

private func temporaryFolder() throws -> URL {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("capslock-tests-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
}

private func write(_ text: String, to url: URL) throws {
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data(text.utf8).write(to: url)
}

@Suite("Installed store games")
struct InstalledStoreGamesTests {
    @Test("Steam games on another drive are found once each")
    func steamDrives() throws {
        let root = try temporaryFolder()
        defer { try? FileManager.default.removeItem(at: root) }
        let steam = root.appendingPathComponent("Steam"), drive = root.appendingPathComponent("Big Drive/SteamLibrary")
        func manifest(_ id: String, _ name: String) -> String { "\"AppState\"\n{\n\t\"appid\"\t\t\"\(id)\"\n\t\"name\"\t\t\"\(name)\"\n}" }
        try write("""
        "libraryfolders"
        {
        \t"0" { "path"\t\t"\(steam.path)" }
        \t"1" { "path"\t\t"\(drive.path)" }
        \t"2" { "path"\t\t"/Volumes/Not Plugged In" }
        }
        """, to: steam.appendingPathComponent("steamapps/libraryfolders.vdf"))
        try write(manifest("620", "Portal 2"), to: steam.appendingPathComponent("steamapps/appmanifest_620.acf"))
        try write(manifest("620", "Portal 2"), to: drive.appendingPathComponent("steamapps/appmanifest_620.acf"))
        try write(manifest("413150", "Stardew Valley"), to: drive.appendingPathComponent("steamapps/appmanifest_413150.acf"))

        let games = SteamLibraryScanner(steamDirectory: steam).discoverInstalledGames()
        #expect(Set(games.map(\.id)) == ["steam-620", "steam-413150"])
        #expect(games.count == 2)
        #expect(SteamLibraryScanner(steamDirectory: root.appendingPathComponent("none")).discoverInstalledGames().isEmpty)
    }

    @Test("Epic games launch through Epic; add-ons, engines and half installs are skipped")
    func epic() throws {
        let root = try temporaryFolder()
        defer { try? FileManager.default.removeItem(at: root) }
        let base = #""CatalogNamespace":"ns1","CatalogItemId":"item1","InstallLocation":"/Games/Hero","LaunchExecutable":"Hero.app/Contents/MacOS/Hero""#
        try write(#"{"DisplayName":"Hero","AppName":"HeroApp",\#(base),"MainGameAppName":"HeroApp","AppCategories":["public","games","applications"]}"#, to: root.appendingPathComponent("a.item"))
        try write(#"{"DisplayName":"Hero DLC","AppName":"HeroDLC",\#(base),"MainGameAppName":"HeroApp"}"#, to: root.appendingPathComponent("b.item"))
        try write(#"{"DisplayName":"Unreal Engine","AppName":"UE_5.5",\#(base),"AppCategories":["public","engines"]}"#, to: root.appendingPathComponent("c.item"))
        try write(#"{"DisplayName":"Half","AppName":"Half",\#(base),"bIsIncompleteInstall":true}"#, to: root.appendingPathComponent("d.item"))
        try write("not json", to: root.appendingPathComponent("e.item"))

        let games = EpicLibraryScanner(manifestsDirectory: root).discoverInstalledGames()
        #expect(games.map(\.title) == ["Hero"])
        #expect(games.first?.launchURL?.absoluteString == "com.epicgames.launcher://apps/ns1%3Aitem1%3AHeroApp?action=launch&silent=true")
        #expect(games.first?.filePath == "/Games/Hero/Hero.app")
        #expect(games.first?.sourceLabel == "Epic Games")
    }

    private static func field(_ number: UInt8, _ body: [UInt8]) -> [UInt8] {
        var out = [number << 3 | 2], length = body.count
        while length > 127 { out.append(UInt8(length & 127) | 128); length >>= 7 }
        return out + [UInt8(length)] + body
    }

    private static func product(_ code: String, _ path: String, installed: UInt8) -> [UInt8] {
        field(1, field(1, Array(code.utf8)) + field(2, Array(code.utf8)) + field(3, field(1, Array(path.utf8)))
            + field(4, field(1, [1 << 3, installed])))
    }

    @Test("Battle.net games open the game's own app, not its helpers")
    func battleNet() throws {
        let root = try temporaryFolder()
        defer { try? FileManager.default.removeItem(at: root) }
        let fm = FileManager.default
        for app in ["Hearthstone/Hearthstone Beta Launcher.app", "Hearthstone/Hearthstone.app",
                    "WoW/_retail_/World of Warcraft.app", "WoW/World of Warcraft Launcher.app"] {
            try fm.createDirectory(at: root.appendingPathComponent(app), withIntermediateDirectories: true)
        }
        let record = root.appendingPathComponent("product.db")
        let bytes = Self.product("agent", root.path, installed: 1)
            + Self.product("hsb", root.appendingPathComponent("Hearthstone").path, installed: 1)
            + Self.product("wow", root.appendingPathComponent("WoW").path, installed: 1)
            + Self.product("s2", root.appendingPathComponent("Deleted").path, installed: 1)
            + Self.product("d3", root.appendingPathComponent("Hearthstone").path, installed: 0)
        try Data(bytes).write(to: record)

        let games = BattleNetLibraryScanner(recordURL: record).discoverInstalledGames()
        #expect(games.map(\.title) == ["Hearthstone", "World of Warcraft"])
        #expect(games.map { $0.launchURL?.lastPathComponent } == ["Hearthstone.app", "World of Warcraft.app"])
        // A damaged record must never crash the app.
        for length in stride(from: 0, to: bytes.count, by: 3) {
            _ = BattleNetLibraryScanner.installs(in: Data(bytes.prefix(length)))
        }
        #expect(BattleNetLibraryScanner.installs(in: Data(repeating: 0xFF, count: 64)).isEmpty)
    }
}

@Suite("Steam account")
struct SteamAccountTests {
    @Test("Sign-in sends only the hash of its secret, and each one is different")
    func signInRequest() {
        let service = SteamAccountService()
        let first = service.beginSignIn(), second = service.beginSignIn()
        #expect(first.verifier != second.verifier)
        #expect(first.verifier.count == 43)
        let challenge = URLComponents(url: first.url, resolvingAgainstBaseURL: false)?.queryItems?.first?.value
        let expected = Data(SHA256.hash(data: Data(first.verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        #expect(challenge == expected)
        #expect(!first.url.absoluteString.contains(first.verifier))
    }

    @Test("Only Steam links carry a sign-in code")
    func links() {
        #expect(SteamAccountService.signInCode(from: URL(string: "capslock://steam?code=abc.def")!) == "abc.def")
        #expect(SteamAccountService.signInCode(from: URL(string: "capslock://steam")!) == nil)
        #expect(SteamAccountService.signInCode(from: URL(string: "capslock://launch/steam?code=abc")!) == nil)
    }

    @Test("Hidden libraries are told apart from empty ones")
    func privacy() {
        #expect(SteamAccountService.library(fromSteamReply: Data(#"{"response":{}}"#.utf8))?.visible == false)
        #expect(SteamAccountService.library(fromSteamReply: Data(#"{"response":{"game_count":0}}"#.utf8))?.visible == true)
        #expect(SteamAccountService.library(fromSteamReply: Data("oops".utf8)) == nil)
        let library = SteamAccountService.library(fromSteamReply: Data(#"{"response":{"game_count":2,"games":[{"appid":620,"name":"Portal 2","playtime_forever":125},{"appid":7}]}}"#.utf8))
        #expect(library?.games == [SteamOwnedGame(appId: 620, name: "Portal 2", minutes: 125, lastPlayed: 0)])
    }

    @Test("Games already on this Mac are not offered for install")
    func notInstalled() {
        let games = [
            SteamOwnedGame(appId: 1, name: "Zeta", minutes: 0, lastPlayed: 0),
            SteamOwnedGame(appId: 2, name: "Alpha", minutes: 30, lastPlayed: 0),
            SteamOwnedGame(appId: 3, name: "Recent", minutes: 300, lastPlayed: 1_700_000_000),
            SteamOwnedGame(appId: 4, name: "Installed", minutes: 9, lastPlayed: 1_800_000_000)
        ]
        let items = SteamAccountService.notInstalled(games, installedIDs: ["steam-4"])
        #expect(items.map(\.title) == ["Recent", "Alpha", "Zeta"])
        #expect(items.first?.launchURL?.absoluteString == "steam://install/3")
        let allNeedInstall = items.allSatisfy { $0.needsInstall && $0.sourceLabel == $0.surface.shortName }
        #expect(allNeedInstall)
    }
}

@Suite("Steam library in the app", .serialized)
@MainActor
struct SteamLibraryStoreTests {
    private func store(with games: [SteamOwnedGame]) -> ShiftStore {
        let store = ShiftStore()
        store.steamLibrary = SteamLibrarySnapshot(steamID: "1", fetchedAt: Date(), visible: true, games: games)
        store.rebuildSteamLibraryItems()
        return store
    }

    @Test("A sign-in link that this app did not ask for is refused")
    func unrequestedSignIn() {
        let store = ShiftStore()
        let before = store.socialProfile(for: .steam)?.externalID
        #expect(store.handleSteamSignInLink(URL(string: "capslock://steam?code=someone.elses")!))
        #expect(!store.isSyncingSocial)
        #expect(store.socialProfile(for: .steam)?.externalID == before)
        #expect(!store.handleSteamSignInLink(URL(string: "capslock://launch/hexgl")!))
    }

    @Test("Owned games replace the samples, can be searched, and installing is not counted as playing")
    func ownedGames() {
        let store = store(with: [SteamOwnedGame(appId: 999_999_620, name: "Quiet Lighthouse", minutes: 5, lastPlayed: 0)])
        let id = "steam-999999620"
        let samples = store.experiences.filter { $0.id.hasPrefix("sample-steam-") }
        #expect(samples.isEmpty)
        #expect(store.localExperience(withID: id)?.title == "Quiet Lighthouse")
        // It stays out of the way until someone searches for it.
        let isListed = { store.filteredCommands.contains { $0.targetID == id } }
        store.searchQuery = ""
        #expect(!isListed())
        store.searchQuery = "quiet lighthouse"
        #expect(isListed())
        store.autoHideOnLaunch = false
        store.recordGameLaunch(gameID: id, title: "Quiet Lighthouse")
        #expect(store.stats(for: id).launchCount == 0)
    }
}
