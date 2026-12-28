import AppKit
import Foundation

struct SteamLibraryScanner: Sendable {
    var steamDirectory: URL = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/Steam")

    /// Steam's own folder plus every other drive the player installs games to.
    func libraryFolders() -> [URL] {
        var folders = [steamDirectory]
        let list = steamDirectory.appendingPathComponent("steamapps/libraryfolders.vdf")
        if let text = try? String(contentsOf: list, encoding: .utf8),
           let pattern = try? NSRegularExpression(pattern: "\"path\"\\s+\"((?:[^\"\\\\]|\\\\.)+)\"", options: [.caseInsensitive]) {
            for match in pattern.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
                guard let range = Range(match.range(at: 1), in: text) else { continue }
                let path = text[range].replacingOccurrences(of: "\\\"", with: "\"").replacingOccurrences(of: "\\\\", with: "\\")
                folders.append(URL(fileURLWithPath: path))
            }
        }
        var seen: Set<String> = []
        return folders.filter { seen.insert($0.resolvingSymlinksInPath().path).inserted }
    }

    func discoverInstalledGames() -> [ExperienceItem] {
        let manifests = libraryFolders().flatMap { folder in
            (try? FileManager.default.contentsOfDirectory(
                at: folder.appendingPathComponent("steamapps"),
                includingPropertiesForKeys: nil,
                options: [.skipsHiddenFiles]
            )) ?? []
        }.filter {
            $0.lastPathComponent.hasPrefix("appmanifest_") && $0.pathExtension == "acf"
        }

        var seen: Set<String> = []
        var items: [ExperienceItem] = []
        for fileURL in manifests {
            guard let text = try? String(contentsOf: fileURL, encoding: .utf8),
                  let appID = extractACFValue(key: "appid", from: text),
                  let name = extractACFValue(key: "name", from: text) else {
                continue
            }
            guard seen.insert(appID).inserted else { continue }

            if name.lowercased().contains("steamworks common redistributables") {
                continue
            }

            let libCache = steamDirectory.appendingPathComponent("appcache/librarycache")
            let localHeaderCandidates = [
                libCache.appendingPathComponent("\(appID)_header.jpg").path,
                libCache.appendingPathComponent("\(appID)_library_hero.jpg").path
            ]
            let localHeader = localHeaderCandidates.first { FileManager.default.fileExists(atPath: $0) }
            let cdnHeader = "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/\(appID)/header.jpg"

            items.append(
                ExperienceItem(
                    id: "steam-\(appID)",
                    title: name,
                    subtitle: "Steam · AppID \(appID) · Installed locally",
                    surface: .steam,
                    badge: "Installed",
                    launchURL: URL(string: "steam://rungameid/\(appID)"),
                    filePath: fileURL.path,
                    isLocalDiscovery: true,
                    friendCount: 0,
                    artworkName: "steam_helldivers",
                    localImagePath: localHeader,
                    remoteImageURL: cdnHeader
                )
            )
        }

        return items.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    func isSteamInstalled() -> Bool {
        FileManager.default.fileExists(atPath: "/Applications/Steam.app") ||
        FileManager.default.fileExists(atPath: steamDirectory.path)
    }

    @MainActor
    func openSteamURL(_ uriString: String) -> Bool {
        guard let url = URL(string: uriString) else { return false }
        return NSWorkspace.shared.open(url)
    }

    private func extractACFValue(key: String, from content: String) -> String? {
        let pattern = "\"\(key)\"\\s+\"([^\"]+)\""
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
            return nil
        }
        let range = NSRange(content.startIndex..<content.endIndex, in: content)
        guard let match = regex.firstMatch(in: content, range: range),
              match.numberOfRanges > 1,
              let valueRange = Range(match.range(at: 1), in: content) else {
            return nil
        }
        return String(content[valueRange])
    }
}
