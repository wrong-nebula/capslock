import AppKit
import Foundation

struct CapturedMediaItem: Identifiable, Sendable {
    let id: String
    let filePath: String
    let fileName: String
    let createdAt: Date
    let isVideo: Bool

    var ageLabel: String {
        let sec = Int(Date().timeIntervalSince(createdAt))
        if sec < 60 { return "Just now" }
        if sec < 3600 { return "\(sec / 60)m ago" }
        if sec < 86_400 { return "\(sec / 3600)h ago" }
        return "\(sec / 86_400)d ago"
    }
}

/// Discovers per-game screenshots & OBS clips from:
/// 1. `~/Pictures/CAPSLOCK Captures/<game-slug>/` (dedicated CAPSLOCK captures)
/// 2. macOS Screenshots location (`com.apple.screencapture location`, fallback `~/Desktop`)
/// 3. `~/Movies` (OBS Replay Buffer clips)
/// Also provides 1-click silent screenshot capture into the game's dedicated gallery.
struct GameMediaGalleryService: Sendable {
    var shiftCapturesRoot: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Pictures/CAPSLOCK Captures", isDirectory: true)
    }

    func slug(for gameID: String) -> String {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        return gameID.lowercased().unicodeScalars.map { allowed.contains($0) ? Character($0) : "-" }.reduce("") { $0 + String($1) }
    }

    func folderForGame(_ gameID: String) -> URL {
        shiftCapturesRoot.appendingPathComponent(slug(for: gameID), isDirectory: true)
    }

    func loadCaptures(for gameID: String, gameTitle: String, lastPlayedAt: Date?) -> [CapturedMediaItem] {
        let fm = FileManager.default
        let exts: Set<String> = ["png", "jpg", "jpeg", "webp", "mov", "mp4"]
        let videoExts: Set<String> = ["mov", "mp4"]
        var results: [CapturedMediaItem] = []

        // 1. Dedicated per-game SHIFT captures folder (always included)
        let gameDir = folderForGame(gameID)
        if let files = try? fm.contentsOfDirectory(
            at: gameDir,
            includingPropertiesForKeys: [.creationDateKey, .contentModificationDateKey],
            options: [.skipsHiddenFiles]
        ) {
            for url in files where exts.contains(url.pathExtension.lowercased()) {
                let date = fileDate(url)
                results.append(CapturedMediaItem(
                    id: url.path,
                    filePath: url.path,
                    fileName: url.lastPathComponent,
                    createdAt: date,
                    isVideo: videoExts.contains(url.pathExtension.lowercased())
                ))
            }
        }

        // 2. macOS Screenshots folder + ~/Movies matched by title token OR within 90m of lastPlayedAt
        let searchDirs = [resolveMacOSScreenshotDirectory(), fm.homeDirectoryForCurrentUser.appendingPathComponent("Movies")]
        let titleToken = gameTitle.lowercased().split(separator: " ").first.map(String.init) ?? ""

        for dir in searchDirs {
            guard let files = try? fm.contentsOfDirectory(
                at: dir,
                includingPropertiesForKeys: [.creationDateKey, .contentModificationDateKey],
                options: [.skipsHiddenFiles]
            ) else { continue }

            for url in files {
                let ext = url.pathExtension.lowercased()
                guard exts.contains(ext) else { continue }
                let lowerName = url.lastPathComponent.lowercased()
                let isCaptureLike = lowerName.contains("screenshot")
                    || lowerName.contains("screen shot")
                    || lowerName.contains("replay")
                    || lowerName.contains("obs")
                    || (!titleToken.isEmpty && titleToken.count >= 4 && lowerName.contains(titleToken))
                guard isCaptureLike else { continue }

                let date = fileDate(url)
                let matchesTitle = !titleToken.isEmpty && titleToken.count >= 4 && lowerName.contains(titleToken)
                let matchesSessionWindow: Bool
                if let lastPlayedAt {
                    let delta = abs(date.timeIntervalSince(lastPlayedAt))
                    matchesSessionWindow = delta <= 5400 // within 90 minutes of playing this game
                } else {
                    matchesSessionWindow = false
                }

                if matchesTitle || matchesSessionWindow {
                    results.append(CapturedMediaItem(
                        id: url.path,
                        filePath: url.path,
                        fileName: url.lastPathComponent,
                        createdAt: date,
                        isVideo: videoExts.contains(ext)
                    ))
                }
            }
        }

        var seen = Set<String>()
        return results
            .sorted { $0.createdAt > $1.createdAt }
            .filter { seen.insert($0.filePath).inserted }
            .prefix(12)
            .map { $0 }
    }

    /// A free file name for a new clip in the game's folder.
    func newClipURL(for gameID: String, suffix: String = "clip", date: Date = Date()) -> URL {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd-HHmmss"
        let base = "capslock-\(formatter.string(from: date))-\(suffix)"
        let folder = folderForGame(gameID)
        var url = folder.appendingPathComponent("\(base).mp4")
        var copy = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = folder.appendingPathComponent("\(base)-\(copy).mp4")
            copy += 1
        }
        return url
    }

    /// Captures a silent screenshot directly into `~/Pictures/SHIFT Captures/<game-slug>/`.
    func captureScreenshot(for gameID: String) -> String? {
        let dir = folderForGame(gameID)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

        let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: Date())
        let stamp = String(
            format: "%04d%02d%02d-%02d%02d%02d",
            comps.year ?? 2026, comps.month ?? 1, comps.day ?? 1,
            comps.hour ?? 0, comps.minute ?? 0, comps.second ?? 0
        )
        let outURL = dir.appendingPathComponent("capslock-\(stamp).png")

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        proc.arguments = ["-x", outURL.path]
        do {
            try proc.run()
            proc.waitUntilExit()
            return (proc.terminationStatus == 0 && FileManager.default.fileExists(atPath: outURL.path))
                ? outURL.path
                : nil
        } catch {
            return nil
        }
    }

    private func resolveMacOSScreenshotDirectory() -> URL {
        if let custom = UserDefaults(suiteName: "com.apple.screencapture")?.string(forKey: "location") {
            let expanded = (custom as NSString).expandingTildeInPath
            return URL(fileURLWithPath: expanded, isDirectory: true)
        }
        return FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Desktop", isDirectory: true)
    }

    private func fileDate(_ url: URL) -> Date {
        let values = try? url.resourceValues(forKeys: [.creationDateKey, .contentModificationDateKey])
        return values?.creationDate ?? values?.contentModificationDate ?? .distantPast
    }
}
