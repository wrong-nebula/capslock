import Foundation

/// Finds Blizzard games from the record the Battle.net app keeps of what it installed.
struct BattleNetLibraryScanner: Sendable {
    var recordURL = URL(fileURLWithPath: "/Users/Shared/Battle.net/Agent/product.db")

    struct Install: Equatable, Sendable {
        let product: String
        let path: String
    }

    /// Battle.net's short name for each game that runs on a Mac, and where its app sits.
    private static let games: [String: (title: String, folder: String)] = [
        "wow": ("World of Warcraft", "_retail_"),
        "wow_classic": ("World of Warcraft Classic", "_classic_"),
        "wow_classic_era": ("World of Warcraft Classic Era", "_classic_era_"),
        "hsb": ("Hearthstone", ""),
        "d3": ("Diablo III", ""),
        "s1": ("StarCraft", ""),
        "s2": ("StarCraft II", ""),
        "w3": ("Warcraft III", "_retail_"),
        "hero": ("Heroes of the Storm", "")
    ]

    func discoverInstalledGames() -> [ExperienceItem] {
        guard let data = try? Data(contentsOf: recordURL) else { return [] }
        return Self.installs(in: data)
            .compactMap(game(for:))
            .sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    private func game(for install: Install) -> ExperienceItem? {
        guard let known = Self.games[install.product] else { return nil }
        let root = URL(fileURLWithPath: install.path)
        let folders = known.folder.isEmpty ? [root] : [root.appendingPathComponent(known.folder), root]
        // Opening the game's own app works even if the Battle.net app has been removed.
        guard let app = folders.lazy.compactMap({ Self.gameApp(in: $0, title: known.title) }).first else { return nil }
        return ExperienceItem(
            id: "battlenet-\(install.product)",
            title: known.title,
            subtitle: "Battle.net · Installed on this Mac",
            surface: .steam,
            badge: "Battle.net",
            launchURL: app,
            filePath: app.path,
            isLocalDiscovery: true,
            friendCount: 0
        )
    }

    private static func gameApp(in folder: URL, title: String) -> URL? {
        let apps = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [])
            .filter { $0.pathExtension == "app" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        func name(_ url: URL) -> String { url.deletingPathExtension().lastPathComponent.lowercased() }
        let helpers = ["launcher", "repair", "error", "uninstall", "editor", "updater", "crash"]
        return apps.first { name($0) == title.lowercased() }
            ?? apps.first { app in !helpers.contains { name(app).contains($0) } }
    }

    /// The record is a protocol buffer: field 1 repeats once per product, holding
    /// the short name (2), the settings with the folder (3 → 1) and "is installed" (4 → 1 → 1).
    static func installs(in data: Data) -> [Install] {
        fields(of: data).filter { $0.number == 1 }.compactMap { entry in
            guard let product = entry.bytes else { return nil }
            let parts = fields(of: product)
            func first(_ number: Int, _ list: [Field]) -> Field? { list.first { $0.number == number } }
            guard let code = first(2, parts)?.text, !code.isEmpty,
                  let path = first(3, parts)?.bytes.flatMap({ first(1, fields(of: $0)) })?.text, !path.isEmpty,
                  let state = first(4, parts)?.bytes.flatMap({ first(1, fields(of: $0)) })?.bytes,
                  first(1, fields(of: state))?.value == 1 else { return nil }
            return Install(product: code.lowercased(), path: path)
        }
    }

    private struct Field {
        let number: Int
        var value: UInt64?
        var bytes: Data?
        var text: String? { bytes.flatMap { String(data: $0, encoding: .utf8) } }
    }

    /// Reads one level of a protocol buffer. Damaged data gives back only the fields before the damage.
    private static func fields(of data: Data) -> [Field] {
        let raw = [UInt8](data)
        var at = 0
        var found: [Field] = []

        func number() -> UInt64? {
            var result: UInt64 = 0
            var shift: UInt64 = 0
            while at < raw.count, shift < 64 {
                let byte = raw[at]
                at += 1
                result |= UInt64(byte & 0x7F) << shift
                if byte < 0x80 { return result }
                shift += 7
            }
            return nil
        }

        while at < raw.count {
            guard let tag = number(), tag >> 3 > 0, tag >> 3 < 100_000 else { break }
            let field = Int(tag >> 3)
            switch tag & 7 {
            case 0:
                guard let value = number() else { return found }
                found.append(Field(number: field, value: value))
            case 1, 5:
                at += tag & 7 == 1 ? 8 : 4
                if at > raw.count { return found }
            case 2:
                guard let length = number(), length <= UInt64(raw.count - at) else { return found }
                found.append(Field(number: field, bytes: Data(raw[at..<(at + Int(length))])))
                at += Int(length)
            default:
                return found
            }
        }
        return found
    }
}
