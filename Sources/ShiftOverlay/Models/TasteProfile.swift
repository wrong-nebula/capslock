import Foundation

/// Local-only learned taste vector persisted at ~/.config/shift/taste_profile.json (mode 0600).
struct TasteProfile: Codable, Sendable {
    var tagWeights: [String: Double]
    var platformWeights: [String: Double]
    var boostedIDs: Set<String>
    var dismissedIDs: Set<String>
    var launchCounts: [String: Int]
    var recentLaunchIDs: [String]

    static let initial = TasteProfile(
        tagWeights: [
            "daily-seed": 0.75,
            "arcade": 0.70,
            "multiplayer": 0.72,
            "webgpu": 0.65,
            "creative": 0.68,
            "physics": 0.60,
            "spatial": 0.55
        ],
        platformWeights: [
            "clay": 0.65,
            "spawn": 0.75,
            "opengame": 0.60,
            "astrocade": 0.55,
            "remix": 0.62,
            "meshy": 0.68,
            "steam": 0.70,
            "unreal": 0.72,
            "vr": 0.58,
            "local": 0.78
        ],
        boostedIDs: [],
        dismissedIDs: [],
        launchCounts: [:],
        recentLaunchIDs: []
    )
}
