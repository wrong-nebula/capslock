import Foundation

struct PendingLiveOpsPatch: Identifiable, Codable, Sendable {
    let id: String
    var gameId: String
    var gameTitle: String
    var proposedBy: String
    var reason: String
    var patch: [String: Double]
    var timestampLabel: String
}
