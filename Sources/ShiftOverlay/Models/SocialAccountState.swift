import Foundation

enum SocialProvider: String, CaseIterable, Identifiable, Codable, Sendable {
    case github
    case x
    case bluesky
    case steam
    case discord

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .github: "GitHub"
        case .x: "X"
        case .bluesky: "Bluesky"
        case .steam: "Steam"
        case .discord: "Discord"
        }
    }

    var shortTag: String {
        switch self {
        case .github: "GH"
        case .x: "X"
        case .bluesky: "BSKY"
        case .steam: "STEAM"
        case .discord: "RPC"
        }
    }

    var systemImage: String {
        switch self {
        case .github: "chevron.left.forwardslash.chevron.right"
        case .x: "at"
        case .bluesky: "cloud.fill"
        case .steam: "gamecontroller.fill"
        case .discord: "waveform.circle.fill"
        }
    }
}

struct SocialAccountProfile: Codable, Sendable {
    var provider: SocialProvider
    var handle: String
    var displayName: String
    var avatarURL: String?
    var externalID: String?
    var authSource: String
    var connectedAt: Date
}

struct SocialGraphSnapshot: Codable, Sendable {
    var accounts: [String: SocialAccountProfile] = [:]
    var liveFriends: [FriendPresence] = []
    var discoveredCandidates: [DiscoveredFriendCandidate] = []
    var discordRPCEnabled: Bool = true
    var lastSyncAt: Date? = nil
}
