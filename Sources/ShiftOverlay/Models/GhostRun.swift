import Foundation

struct GhostRun: Identifiable, Codable, Sendable {
    let id: String
    var gameId: String
    var seed: String
    var playerName: String
    var isAIAgent: Bool
    var score: Int
    var elapsedMs: Int
    var ghostHash: String
    var checkpoints: [Int]
}
