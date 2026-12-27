import AppKit
import Foundation

/// Tracks real wall-clock playtime & live `"RUNNING ●"` status by observing macOS app launches/exits
/// via `NSWorkspace` plus active web-game sessions launched through SHIFT.
@MainActor
final class PlaytimeTrackerService {
    struct ActiveSession: Sendable {
        let gameID: String
        let title: String
        let startedAt: Date
        var lastFlushedAt: Date
        var bundleIdentifier: String?
        var processIdentifier: pid_t?
        var isWebSession: Bool
    }

    private(set) var activeSessions: [String: ActiveSession] = [:]
    private var observers: [NSObjectProtocol] = []
    private var bundleIDCache: [String: String] = [:]

    var onPlaytimeDelta: (@MainActor (String, Double) -> Void)?
    var onRunningGamesChanged: (@MainActor (Set<String>) -> Void)?
    /// Fires only when we saw the game close, so the length is real and not a timeout.
    var onWebSessionClosed: (@MainActor (String, Int) -> Void)?
    var onAppLaunched: (@MainActor (NSRunningApplication) -> Void)?

    private func cachedBundleID(forAppPath path: String) -> String? {
        if let cached = bundleIDCache[path] {
            return cached.isEmpty ? nil : cached
        }
        let bid = Bundle(path: path)?.bundleIdentifier ?? ""
        bundleIDCache[path] = bid
        return bid.isEmpty ? nil : bid
    }

    func start() {
        stop()
        let nc = NSWorkspace.shared.notificationCenter

        let termObs = nc.addObserver(
            forName: NSWorkspace.didTerminateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication else { return }
            let pid = app.processIdentifier
            let bundleID = app.bundleIdentifier
            Task { @MainActor in
                self?.handleAppTerminated(pid: pid, bundleID: bundleID)
            }
        }
        let launchObs = nc.addObserver(
            forName: NSWorkspace.didLaunchApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication else { return }
            Task { @MainActor in
                self?.onAppLaunched?(app)
            }
        }
        observers = [termObs, launchObs]
    }

    func stop() {
        flushAll()
        let nc = NSWorkspace.shared.notificationCenter
        for obs in observers {
            nc.removeObserver(obs)
        }
        observers.removeAll()
    }

    func startSession(
        gameID: String,
        title: String,
        filePath: String?,
        isWeb: Bool
    ) {
        // Flush any existing session for this game first so relaunches never drop elapsed playtime
        if activeSessions[gameID] != nil {
            flush(gameID: gameID)
        }
        let now = Date()
        var bundleID: String?
        var pid: pid_t?

        if let filePath, filePath.hasSuffix(".app"), let bid = cachedBundleID(forAppPath: filePath) {
            bundleID = bid
            if let running = NSRunningApplication.runningApplications(withBundleIdentifier: bid).first {
                pid = running.processIdentifier
            }
        }

        activeSessions[gameID] = ActiveSession(
            gameID: gameID,
            title: title,
            startedAt: now,
            lastFlushedAt: now,
            bundleIdentifier: bundleID,
            processIdentifier: pid,
            isWebSession: isWeb
        )
        publishRunningIDs()
    }

    func stopSession(gameID: String) {
        reportWebSessionClosed(gameID: gameID)
        flush(gameID: gameID)
        if let session = activeSessions.removeValue(forKey: gameID) {
            if let bid = session.bundleIdentifier,
               let running = NSRunningApplication.runningApplications(withBundleIdentifier: bid).first {
                running.terminate()
            }
        }
        publishRunningIDs()
    }

    func focusRunningGame(gameID: String) -> Bool {
        guard let session = activeSessions[gameID] else { return false }
        if let bid = session.bundleIdentifier,
           let running = NSRunningApplication.runningApplications(withBundleIdentifier: bid).first {
            running.activate(options: [.activateAllWindows])
            return true
        }
        if session.isWebSession {
            // Focus Chrome/Chromium if running
            let chromeBundles = ["com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac"]
            for bid in chromeBundles {
                if let app = NSRunningApplication.runningApplications(withBundleIdentifier: bid).first {
                    app.activate(options: [.activateAllWindows])
                    return true
                }
            }
        }
        return false
    }

    /// Called periodically (e.g. every ~30s) to commit elapsed playtime safely and detect newly matched PIDs.
    func tick(knownLocalPaths: [String: String]) {
        let runningApps = NSWorkspace.shared.runningApplications
        let runningByBundle = Dictionary(
            runningApps.compactMap { app -> (String, NSRunningApplication)? in
                guard let bid = app.bundleIdentifier else { return nil }
                return (bid, app)
            },
            uniquingKeysWith: { first, _ in first }
        )

        // Attach newly launched local .app games even if launched outside CAPSLOCK (zero repeated plist I/O)
        for (gameID, path) in knownLocalPaths where path.hasSuffix(".app") {
            if let bid = cachedBundleID(forAppPath: path), let running = runningByBundle[bid] {
                if activeSessions[gameID] == nil {
                    let now = Date()
                    activeSessions[gameID] = ActiveSession(
                        gameID: gameID,
                        title: running.localizedName ?? gameID,
                        startedAt: now,
                        lastFlushedAt: now,
                        bundleIdentifier: bid,
                        processIdentifier: running.processIdentifier,
                        isWebSession: false
                    )
                } else {
                    activeSessions[gameID]?.processIdentifier = running.processIdentifier
                }
            }
        }

        // Inspect on-screen Chromium windows (Chrome/Brave/Edge/Vivaldi/Chromium) so web game sessions
        // stop accurately as soon as you close the --app window instead of waiting 20m.
        let openBrowserWindowTitles = Self.openChromiumWindowTitles()
        let hasActiveChromium = openBrowserWindowTitles != nil

        // Flush deltas and expire closed native apps or closed Chrome --app web game windows
        let now = Date()
        for (gameID, session) in activeSessions {
            if !session.isWebSession, let bid = session.bundleIdentifier, runningByBundle[bid] == nil {
                // Only expire after 12s grace period so initial launch has time to spin up
                if now.timeIntervalSince(session.startedAt) > 12 {
                    flush(gameID: gameID)
                    activeSessions.removeValue(forKey: gameID)
                    continue
                }
            }
            if session.isWebSession {
                let elapsed = now.timeIntervalSince(session.startedAt)
                if elapsed > 20, let titles = openBrowserWindowTitles, !titles.isEmpty {
                    let needle = session.title.lowercased().split(separator: "·").first.map { String($0).trimmingCharacters(in: .whitespaces) } ?? session.title.lowercased()
                    let stillOpen = titles.contains { title in
                        let lower = title.lowercased()
                        return lower.contains(needle) || (!needle.isEmpty && needle.split(separator: " ").first.map { lower.contains($0) } == true)
                    }
                    if !stillOpen {
                        reportWebSessionClosed(gameID: gameID)
                        flush(gameID: gameID)
                        activeSessions.removeValue(forKey: gameID)
                        continue
                    }
                } else if !hasActiveChromium && elapsed > 25 {
                    flush(gameID: gameID)
                    activeSessions.removeValue(forKey: gameID)
                    continue
                } else if elapsed > 1200 {
                    flush(gameID: gameID)
                    activeSessions.removeValue(forKey: gameID)
                    continue
                }
            }
            flush(gameID: gameID)
        }
        publishRunningIDs()
    }

    /// Returns titles of visible Chromium-family windows, or `nil` if no Chromium browser is running.
    private static func openChromiumWindowTitles() -> [String]? {
        let chromiumOwners: Set<String> = ["Google Chrome", "Brave Browser", "Microsoft Edge", "Vivaldi", "Chromium"]
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else {
            return nil
        }
        var sawChromium = false
        var titles: [String] = []
        for win in list {
            guard let owner = win[kCGWindowOwnerName as String] as? String, chromiumOwners.contains(owner) else { continue }
            sawChromium = true
            if let name = win[kCGWindowName as String] as? String, !name.isEmpty {
                titles.append(name)
            }
        }
        return sawChromium ? titles : nil
    }

    func flushAll() {
        for gameID in Array(activeSessions.keys) {
            flush(gameID: gameID)
        }
    }

    func backdateActiveSessionForTesting(gameID: String, secondsAgo: TimeInterval) {
        guard var session = activeSessions[gameID] else { return }
        session.lastFlushedAt = Date().addingTimeInterval(-secondsAgo)
        activeSessions[gameID] = session
    }

    private func reportWebSessionClosed(gameID: String) {
        guard let session = activeSessions[gameID], session.isWebSession else { return }
        onWebSessionClosed?(gameID, Int(Date().timeIntervalSince(session.startedAt)))
    }

    private func flush(gameID: String) {
        guard var session = activeSessions[gameID] else { return }
        let now = Date()
        let deltaMinutes = now.timeIntervalSince(session.lastFlushedAt) / 60.0
        guard deltaMinutes >= 0.25 else { return }
        session.lastFlushedAt = now
        activeSessions[gameID] = session
        onPlaytimeDelta?(gameID, deltaMinutes)
    }

    private func handleAppTerminated(pid: pid_t, bundleID: String?) {
        let matchingIDs = activeSessions.compactMap { id, session -> String? in
            if let spid = session.processIdentifier, spid == pid { return id }
            if let sbid = session.bundleIdentifier, let bundleID, sbid == bundleID { return id }
            return nil
        }
        guard !matchingIDs.isEmpty else { return }
        for id in matchingIDs {
            flush(gameID: id)
            activeSessions.removeValue(forKey: id)
        }
        publishRunningIDs()
    }

    private func publishRunningIDs() {
        onRunningGamesChanged?(Set(activeSessions.keys))
    }
}
