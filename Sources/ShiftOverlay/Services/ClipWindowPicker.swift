import CoreGraphics
import Foundation

/// The game a clip is being recorded for.
struct ClipGame: Sendable, Equatable {
    let id: String
    let title: String
    var bundleID: String?
    var isWeb: Bool
    var launchedAt: Date
    /// Browser windows that were already open, so the game's new window can be told apart from them.
    var windowsBeforeLaunch: Set<CGWindowID> = []
}

struct ClipWindow: Sendable, Equatable {
    let id: CGWindowID
    let bundleID: String
    let appName: String
    let title: String
    let size: CGSize
}

/// Finds the game's own window. When it is not sure it returns nil, because recording
/// the wrong window could put someone's private things in a clip.
enum ClipWindowPicker {
    static let browserIDs: Set<String> = [
        "com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac", "com.vivaldi.Vivaldi", "org.chromium.Chromium"
    ]
    private static let otherBrowserIDs: Set<String> = [
        "com.apple.Safari", "org.mozilla.firefox", "company.thebrowser.Browser", "com.operasoftware.Opera"
    ]
    static let newWindowGrace: TimeInterval = 15

    static func pick(for game: ClipGame, from windows: [ClipWindow], now: Date = Date()) -> ClipWindow? {
        let usable = windows.filter { $0.size.width >= 320 && $0.size.height >= 240 }
        let name = searchName(game.title)
        let titled: (ClipWindow) -> Bool = { name.count >= 3 && $0.title.lowercased().contains(name) }

        if game.isWeb {
            // Only a window that opened with the game. An older window has tabs, and switching tabs
            // would put other pages in the clip.
            let opened = usable.filter { browserIDs.contains($0.bundleID) && !game.windowsBeforeLaunch.contains($0.id) }
            if let match = largest(opened.filter(titled)) { return match }
            guard now.timeIntervalSince(game.launchedAt) <= newWindowGrace else { return nil }
            return opened.count == 1 ? opened[0] : nil
        }

        if let bundleID = game.bundleID {
            return largest(usable.filter { $0.bundleID == bundleID })
        }
        let apps = usable.filter {
            !browserIDs.contains($0.bundleID) && !otherBrowserIDs.contains($0.bundleID) && $0.bundleID != "gg.capslock.overlay"
        }
        return largest(apps.filter { $0.appName.lowercased() == name || $0.title.lowercased() == name })
    }

    static func searchName(_ title: String) -> String {
        (title.split(separator: "·").first.map(String.init) ?? title)
            .trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    /// Fits a window into at most 1920 pixels on its long side, with the even sizes video needs.
    static func videoSize(for size: CGSize, scale: CGFloat, longSide: CGFloat = 1920) -> (width: Int, height: Int) {
        let w = max(2, size.width * scale), h = max(2, size.height * scale)
        let fit = min(1, longSide / max(w, h))
        return (max(2, Int(w * fit / 2) * 2), max(2, Int(h * fit / 2) * 2))
    }

    private static func largest(_ windows: [ClipWindow]) -> ClipWindow? {
        windows.max { $0.size.width * $0.size.height < $1.size.width * $1.size.height }
    }
}
