import Foundation

/// Persists real local launcher metadata (Favorites ★, Launch counts, Last Played timestamps,
/// Collections) at ~/.config/capslock/library_stats.json (mode 0600).
struct LibraryStatsService: Sendable {
    var statsFileURL: URL {
        CapslockPaths.file("library_stats.json")
    }

    func load() -> [String: GameLibraryStats] {
        guard let data = try? Data(contentsOf: statsFileURL),
              let decoded = try? JSONDecoder().decode([String: GameLibraryStats].self, from: data) else {
            return [:]
        }
        return decoded
    }

    func save(_ map: [String: GameLibraryStats]) {
        let fm = FileManager.default
        let dir = statsFileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(map) else { return }
        try? data.write(to: statsFileURL, options: [.atomic])
        try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: statsFileURL.path)
    }
}
