import Foundation

struct LiveGameSession: Codable, Sendable, Equatable {
    var gameId: String
    var title: String
    var platform: String
    var url: String
    var seed: String
    var tunables: [TunableParam]
    var score: Int
    var elapsedMs: Int
    var deltaMs: Int
    var rivalName: String
    var dailyRank: Int
    var runState: String // "playing", "finished", "idle"
    var isConnectedLive: Bool
    var checkpoint: String? = nil
    var speedKmh: Double? = nil
}
