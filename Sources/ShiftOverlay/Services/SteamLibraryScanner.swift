import AppKit
import Foundation

struct SteamLibraryScanner: Sendable {
    func discoverInstalledGames() -> [ExperienceItem] {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let steamAppsDir = home
            .appendingPathComponent("Library")
            .appendingPathComponent("Application Support")
            .appendingPathComponent("Steam")
            .appendingPathComponent("steamapps")

        guard let contents = try? FileManager.default.contentsOfDirectory(
            at: steamAppsDir,
            includingPropertiesForKeys: nil,
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        let manifests = contents.filter {
            $0.lastPathComponent.hasPrefix("appmanifest_") && $0.pathExtension == "acf"
        }

        var items: [ExperienceItem] = []
        for fileURL in manifests {
            guard let text = try? String(contentsOf: fileURL, encoding: .utf8),
                  let appID = extractACFValue(key: "appid", from: text),
                  let name = extractACFValue(key: "name", from: text) else {
                continue
            }

            if name.lowercased().contains("steamworks common redistributables") {
                continue
            }

            let libCache = home
                .appendingPathComponent("Library/Application Support/Steam/appcache/librarycache")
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
        FileManager.default.fileExists(
            atPath: FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent("Library/Application Support/Steam").path
        )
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
