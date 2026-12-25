import Foundation

enum LibrarySortOrder: String, CaseIterable, Identifiable, Sendable {
    case smart = "Smart"
    case recent = "Recent"
    case favorites = "Favorites ★"
    case quick = "Quickest"
    case juice = "Top Craft"
    case alphabetical = "A–Z"

    var id: String { rawValue }
}

struct GameLibraryStats: Codable, Sendable {
    var gameID: String
    var isFavorite: Bool = false
    var launchCount: Int = 0
    var lastPlayedAt: Date? = nil
    var collection: String? = nil // "Playing Now", "Co-op", "Backlog", "Completed"

    // Pro Launcher metadata (real playtime, custom cover override, per-game Pre-Flight profile)
    var playMinutes: Double = 0
    var customCoverURL: String? = nil
    var launchArgs: String = ""
    var autoStartOBSReplay: Bool = false
    var preferredCopilotID: String? = nil
    var preferAppWindow: Bool = true
    var enableMetalHUD: Bool = false
    var preferredAudioOutputUID: String? = nil

    enum CodingKeys: String, CodingKey {
        case gameID, isFavorite, launchCount, lastPlayedAt, collection
        case playMinutes, customCoverURL, launchArgs, autoStartOBSReplay, preferredCopilotID, preferAppWindow
        case enableMetalHUD, preferredAudioOutputUID
    }

    init(
        gameID: String,
        isFavorite: Bool = false,
        launchCount: Int = 0,
        lastPlayedAt: Date? = nil,
        collection: String? = nil,
        playMinutes: Double = 0,
        customCoverURL: String? = nil,
        launchArgs: String = "",
        autoStartOBSReplay: Bool = false,
        preferredCopilotID: String? = nil,
        preferAppWindow: Bool = true,
        enableMetalHUD: Bool = false,
        preferredAudioOutputUID: String? = nil
    ) {
        self.gameID = gameID
        self.isFavorite = isFavorite
        self.launchCount = launchCount
        self.lastPlayedAt = lastPlayedAt
        self.collection = collection
        self.playMinutes = playMinutes
        self.customCoverURL = customCoverURL
        self.launchArgs = launchArgs
        self.autoStartOBSReplay = autoStartOBSReplay
        self.preferredCopilotID = preferredCopilotID
        self.preferAppWindow = preferAppWindow
        self.enableMetalHUD = enableMetalHUD
        self.preferredAudioOutputUID = preferredAudioOutputUID
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        gameID = try c.decode(String.self, forKey: .gameID)
        isFavorite = try c.decodeIfPresent(Bool.self, forKey: .isFavorite) ?? false
        launchCount = try c.decodeIfPresent(Int.self, forKey: .launchCount) ?? 0
        lastPlayedAt = try c.decodeIfPresent(Date.self, forKey: .lastPlayedAt)
        collection = try c.decodeIfPresent(String.self, forKey: .collection)
        playMinutes = try c.decodeIfPresent(Double.self, forKey: .playMinutes) ?? 0
        customCoverURL = try c.decodeIfPresent(String.self, forKey: .customCoverURL)
        launchArgs = try c.decodeIfPresent(String.self, forKey: .launchArgs) ?? ""
        autoStartOBSReplay = try c.decodeIfPresent(Bool.self, forKey: .autoStartOBSReplay) ?? false
        preferredCopilotID = try c.decodeIfPresent(String.self, forKey: .preferredCopilotID)
        preferAppWindow = try c.decodeIfPresent(Bool.self, forKey: .preferAppWindow) ?? true
        enableMetalHUD = try c.decodeIfPresent(Bool.self, forKey: .enableMetalHUD) ?? false
        preferredAudioOutputUID = try c.decodeIfPresent(String.self, forKey: .preferredAudioOutputUID)
    }

    var lastPlayedLabel: String? {
        guard let lastPlayedAt else { return nil }
        let seconds = Int(Date().timeIntervalSince(lastPlayedAt))
        if seconds < 60 { return "Just now" }
        if seconds < 3600 { return "\(seconds / 60)m ago" }
        if seconds < 86_400 { return "\(seconds / 3600)h ago" }
        return "\(seconds / 86_400)d ago"
    }

    var playtimeLabel: String {
        if playMinutes < 1 { return launchCount > 0 ? "<1m" : "0m" }
        if playMinutes < 60 { return "\(Int(playMinutes.rounded()))m" }
        return String(format: "%.1fh", playMinutes / 60.0)
    }
}
