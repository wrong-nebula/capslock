import SwiftUI

struct FriendPresence: Identifiable, Codable, Sendable {
    let id: String
    var name: String
    var initials: String
    var surface: SurfaceKind
    var activity: String
    var joinURI: String?
    var inParty: Bool
    var isSpeaking: Bool
    var tintHex: String

    // Unified social graph fields (GitHub + X + Bluesky + Steam + Twitch + playable worlds)
    var avatarURL: String? = nil
    var githubHandle: String? = nil
    var xHandle: String? = nil
    var blueskyHandle: String? = nil
    var steamID: String? = nil
    var twitchHandle: String? = nil
    var isLiveOnTwitch: Bool = false
    var playableURL: String? = nil
    var playableTitle: String? = nil
    var sourcePlatforms: [String] = []
    var isOnline: Bool = true
    var isLiveDiscovered: Bool = false

    var avatarColor: Color {
        switch tintHex {
        case "blue": .blue
        case "orange": .orange
        case "purple": .purple
        case "pink": .pink
        case "teal": .teal
        default: .indigo
        }
    }

    var linkedPlatformBadges: [String] {
        var badges: [String] = []
        if githubHandle != nil { badges.append("GH") }
        if xHandle != nil { badges.append("X") }
        if blueskyHandle != nil { badges.append("BSKY") }
        if steamID != nil { badges.append("STEAM") }
        if twitchHandle != nil { badges.append("TWITCH") }
        for extra in sourcePlatforms where !badges.contains(extra) {
            badges.append(extra)
        }
        return badges
    }
}
