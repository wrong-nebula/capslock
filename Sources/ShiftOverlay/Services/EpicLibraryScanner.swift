import Foundation

/// Finds games installed with the Epic Games Launcher from the small record it keeps for each one.
struct EpicLibraryScanner: Sendable {
    var manifestsDirectory: URL = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/Epic/EpicGamesLauncher/Data/Manifests")

    private struct Manifest: Decodable {
        let DisplayName: String
        let AppName: String
        let CatalogNamespace: String?
        let CatalogItemId: String?
        let InstallLocation: String?
        let LaunchExecutable: String?
        let MainGameAppName: String?
        let AppCategories: [String]?
        let bIsIncompleteInstall: Bool?
    }

    func discoverInstalledGames() -> [ExperienceItem] {
        let files = (try? FileManager.default.contentsOfDirectory(at: manifestsDirectory, includingPropertiesForKeys: nil)) ?? []
        var seen: Set<String> = []
        return files
            .filter { $0.pathExtension == "item" }
            .compactMap { try? Data(contentsOf: $0) }
            .compactMap(Self.game(from:))
            .filter { seen.insert($0.id).inserted }
            .sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    /// Returns nil for add-ons, half-finished installs, and Unreal Engine itself.
    static func game(from data: Data) -> ExperienceItem? {
        guard let item = try? JSONDecoder().decode(Manifest.self, from: data),
              !item.AppName.isEmpty, !item.DisplayName.isEmpty,
              item.bIsIncompleteInstall != true else { return nil }
        if let main = item.MainGameAppName, !main.isEmpty, main != item.AppName { return nil }
        let categories = (item.AppCategories ?? []).map { $0.lowercased() }
        if !categories.isEmpty, !categories.contains("games") { return nil }

        let parts = [item.CatalogNamespace, item.CatalogItemId, item.AppName].compactMap { $0 }.filter { !$0.isEmpty }
        // The launcher expects "namespace:item:app" with the colons escaped.
        guard let target = parts.joined(separator: ":").addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }

        var appPath = item.InstallLocation
        if let folder = item.InstallLocation, let exe = item.LaunchExecutable, let range = exe.range(of: ".app") {
            appPath = URL(fileURLWithPath: folder).appendingPathComponent(String(exe[..<range.upperBound])).path
        }
        return ExperienceItem(
            id: "epic-\(item.AppName.lowercased())",
            title: item.DisplayName,
            subtitle: "Epic Games · Installed on this Mac",
            surface: .steam,
            badge: "Epic Games",
            launchURL: URL(string: "com.epicgames.launcher://apps/\(target)?action=launch&silent=true"),
            filePath: appPath,
            isLocalDiscovery: true,
            friendCount: 0
        )
    }
}
