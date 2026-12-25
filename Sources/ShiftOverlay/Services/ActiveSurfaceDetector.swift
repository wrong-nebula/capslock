import AppKit
import Foundation

@MainActor
final class ActiveSurfaceDetector {
    struct Snapshot: Sendable {
        let frontmostAppName: String
        let frontmostBundleID: String
        let detectedSurface: SurfaceKind
        let runningSurfaces: Set<SurfaceKind>
        let runningBundleIDs: Set<String>
    }

    /// O(1) classification for a single activated application (no `runningApplications` IPC scan).
    func classify(app: NSRunningApplication?) -> (name: String, bundleID: String, surface: SurfaceKind) {
        let name = app?.localizedName ?? "Desktop"
        let bid = app?.bundleIdentifier ?? ""
        let surface = classify(name: name, bundleID: bid) ?? .desktop
        return (name, bid, surface)
    }

    func scan() -> Snapshot {
        let running = NSWorkspace.shared.runningApplications
        let frontmost = NSWorkspace.shared.frontmostApplication

        var detectedRunning: Set<SurfaceKind> = []
        var bundleIDs: Set<String> = []

        for app in running {
            if let bid = app.bundleIdentifier {
                bundleIDs.insert(bid)
            }
            if let surface = classify(name: app.localizedName ?? "", bundleID: app.bundleIdentifier ?? "") {
                detectedRunning.insert(surface)
            }
        }

        let frontName = frontmost?.localizedName ?? "Desktop"
        let frontBid = frontmost?.bundleIdentifier ?? ""
        let frontSurface = classify(name: frontName, bundleID: frontBid) ?? .desktop

        return Snapshot(
            frontmostAppName: frontName,
            frontmostBundleID: frontBid,
            detectedSurface: frontSurface,
            runningSurfaces: detectedRunning,
            runningBundleIDs: bundleIDs
        )
    }

    func classify(name: String, bundleID: String) -> SurfaceKind? {
        let lowerName = name.lowercased()
        let lowerBid = bundleID.lowercased()

        if lowerName.contains("unreal") || lowerBid.contains("epicgames.unrealeditor") || lowerBid.contains("ue4editor") {
            return .unreal
        }
        if lowerName.contains("steam") || lowerBid.contains("valvesoftware.steam") {
            return .steam
        }
        if lowerName.contains("spawn") || lowerBid.contains("spawn.co") {
            return .spawn
        }
        if lowerName.contains("unity") || lowerBid.contains("unity3d") {
            return .unity
        }
        if lowerName.contains("godot") || lowerBid.contains("godotengine") {
            return .godot
        }
        if lowerName.contains("blender") || lowerBid.contains("blenderfoundation") {
            return .blender
        }
        if lowerName.contains("discord") || lowerBid.contains("hnc.discord") {
            return .discord
        }
        if lowerName.contains("obs") || lowerBid.contains("obsproject") {
            return .obs
        }
        if lowerName.contains("vrchat") || lowerName.contains("alvr") || lowerName.contains("realitycomposer") || lowerName.contains("virtual desktop") {
            return .vr
        }
        return nil
    }
}
