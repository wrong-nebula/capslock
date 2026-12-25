import Foundation

struct DiscoveredFriendCandidate: Identifiable, Codable, Sendable {
    let id: String
    var name: String
    var initials: String
    var avatarURL: String?
    var githubHandle: String?
    var xHandle: String?
    var blueskyHandle: String? = nil
    var steamID: String?
    var twitchHandle: String? = nil
    var activity: String
    var playableURL: String?
    var playableTitle: String?
    var joinURI: String?
    var sourceLabel: String
    var surface: SurfaceKind
    var isOnline: Bool
    var currentGameName: String?

    var linkedBadges: [String] {
        var badges: [String] = []
        if githubHandle != nil { badges.append("GH") }
        if xHandle != nil { badges.append("X") }
        if blueskyHandle != nil { badges.append("BSKY") }
        if steamID != nil { badges.append("STEAM") }
        if playableURL != nil { badges.append("PLAYABLE") }
        return badges
    }
}
