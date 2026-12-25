import Foundation

enum RecommendationMood: String, CaseIterable, Identifiable, Codable, Sendable {
    case auto
    case quickFiveMin
    case squadCoop
    case creativeBuild
    case highSkill
    case chillSpatial

    var id: String { rawValue }

    var label: String {
        switch self {
        case .auto: "Auto"
        case .quickFiveMin: "Quick 5m"
        case .squadCoop: "Squad Co-op"
        case .creativeBuild: "Build & Remix"
        case .highSkill: "High-Skill"
        case .chillSpatial: "Chill / VR"
        }
    }

    var systemImage: String {
        switch self {
        case .auto: "sparkles"
        case .quickFiveMin: "bolt.fill"
        case .squadCoop: "person.3.fill"
        case .creativeBuild: "hammer.fill"
        case .highSkill: "flame.fill"
        case .chillSpatial: "visionpro.fill"
        }
    }
}
