import Foundation

/// Centralized configuration paths for CAPSLOCK (`~/.config/capslock/`).
/// Automatically migrates any existing `~/.config/shift/` data on first launch so user stats,
/// favorites, pinned worlds, social graph, and workflows carry over seamlessly.
enum CapslockPaths {
    static var configDirectory: URL {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let capslockDir = home.appendingPathComponent(".config/capslock", isDirectory: true)
        let legacyShiftDir = home.appendingPathComponent(".config/shift", isDirectory: true)
        let fm = FileManager.default

        if !fm.fileExists(atPath: capslockDir.path), fm.fileExists(atPath: legacyShiftDir.path) {
            try? fm.createDirectory(at: capslockDir.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? fm.copyItem(at: legacyShiftDir, to: capslockDir)
        }
        return capslockDir
    }

    static func file(_ relativePath: String) -> URL {
        configDirectory.appendingPathComponent(relativePath)
    }

    static func directory(_ relativePath: String) -> URL {
        configDirectory.appendingPathComponent(relativePath, isDirectory: true)
    }
}
