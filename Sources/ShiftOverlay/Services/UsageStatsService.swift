import Foundation

/// Anonymous counts of what gets played and searched in the CAPSLOCK game library.
///
/// Only games from the public catalog and searches typed into the library are ever sent.
/// Installed apps, Steam games, pinned links, friends, voice and the main command search never are.
/// The session id is random, lives in memory only, and changes every day and every launch.
@MainActor
final class UsageStatsService {
    private static let enabledDefaultsKey = "gg.capslock.overlay.shareUsageStats"
    nonisolated private static let appBundleID = "gg.capslock.overlay"
    nonisolated private static let liveEndpoint = "https://capslock.run/api/v1/analytics/event"

    nonisolated static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "dev"
    }

    nonisolated static var userAgent: String {
        "CAPSLOCK-macOS/\(appVersion) (Macintosh)"
    }

    struct Event: Encodable, Equatable, Sendable {
        let kind: String
        let target: String
        let meta: String
        let value: Int?
        let visitor: String
        let surface: String
    }

    private let defaults: UserDefaults
    private let endpoint: URL?
    private let send: @Sendable (URL, Event) -> Void
    private var sessionID = UUID().uuidString
    private var sessionDay = 0
    private var lastOpenDay = 0
    private var lastSearch = ""
    private var pendingSearch: Task<Void, Never>?

    private(set) var isEnabled: Bool

    init(
        defaults: UserDefaults = .standard,
        endpoint: URL? = UsageStatsService.defaultEndpoint(),
        send: @escaping @Sendable (URL, Event) -> Void = UsageStatsService.post
    ) {
        self.defaults = defaults
        self.endpoint = endpoint
        self.send = send
        isEnabled = defaults.object(forKey: Self.enabledDefaultsKey) as? Bool ?? true
    }

    /// Development builds and tests have no bundle id, so they never reach the live numbers.
    /// `CAPSLOCK_STATS_URL` may point at a server on this Mac for testing.
    nonisolated static func defaultEndpoint() -> URL? {
        if let raw = ProcessInfo.processInfo.environment["CAPSLOCK_STATS_URL"],
           let url = URL(string: raw), url.host == "127.0.0.1" || url.host == "localhost" {
            return url
        }
        return Bundle.main.bundleIdentifier == appBundleID ? URL(string: liveEndpoint) : nil
    }

    func setEnabled(_ enabled: Bool) {
        isEnabled = enabled
        defaults.set(enabled, forKey: Self.enabledDefaultsKey)
        if !enabled { pendingSearch?.cancel() }
    }

    /// Counts one app open per day while CAPSLOCK keeps running.
    func noteOpened(now: Date = Date()) {
        let day = Self.dayNumber(now)
        guard day != lastOpenDay else { return }
        lastOpenDay = day
        record("app_open", target: "macos", meta: Self.appVersion, now: now)
    }

    func notePlay(slug: String, searchQuery: String, matches: Int) {
        let query = Self.normalized(searchQuery)
        if query.count >= 2 {
            logSearch(query, matches: matches)
            record("search_pick", target: slug, meta: query)
        }
        record("app_play", target: slug)
    }

    func notePlayEnded(slug: String, seconds: Int) {
        guard seconds >= 3 else { return }
        record("play_end", target: slug, meta: "app", value: seconds)
    }

    /// Waits until typing stops, so one search is one entry rather than one per letter.
    func noteSearchTyped(_ rawQuery: String, matches: Int) {
        pendingSearch?.cancel()
        let query = Self.normalized(rawQuery)
        guard isEnabled, query.count >= 2 else { return }
        pendingSearch = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(1200))
            guard !Task.isCancelled else { return }
            self?.logSearch(query, matches: matches)
        }
    }

    private func logSearch(_ query: String, matches: Int) {
        pendingSearch?.cancel()
        guard query != lastSearch else { return }
        lastSearch = query
        record("search", target: query, meta: String(matches), value: matches)
    }

    private func record(_ kind: String, target: String, meta: String = "", value: Int? = nil, now: Date = Date()) {
        guard isEnabled, let endpoint else { return }
        let day = Self.dayNumber(now)
        if day != sessionDay {
            sessionDay = day
            sessionID = UUID().uuidString
        }
        send(endpoint, Event(kind: kind, target: target, meta: meta, value: value, visitor: sessionID, surface: "app"))
    }

    private static func normalized(_ query: String) -> String {
        String(query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().prefix(64))
    }

    private static func dayNumber(_ date: Date) -> Int {
        Int(date.timeIntervalSince1970 / 86_400)
    }

    nonisolated static func post(_ url: URL, _ event: Event) {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 6
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        req.httpBody = try? JSONEncoder().encode(event)
        Task.detached(priority: .background) {
            _ = try? await URLSession.shared.data(for: req)
        }
    }
}
