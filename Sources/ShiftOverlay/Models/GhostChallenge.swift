import Foundation

struct GhostChallenge: Identifiable, Codable, Sendable {
    let id: String
    var fromName: String
    var toFriendID: String
    var gameId: String
    var gameTitle: String
    var seed: String
    var targetScore: Int
    var targetElapsedMs: Int
    var ghostHash: String
    var deepLink: String
    var status: String // "incoming", "sent", "accepted"
}
