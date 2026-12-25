import Foundation

struct WorldRecommendation: Identifiable, Sendable {
    let id: String
    let title: String
    let subtitle: String
    let platformLabel: String
    let sdkLabel: String
    let artworkStyle: WorldArtworkBannerView.Style
    let matchPercent: Int
    let primaryReason: String
    let signalBreakdown: String
    let sessionMinutes: Int
    let juiceScore: Int
    let hasDailySeed: Bool
    let tags: [String]
    let artworkName: String?
    let localImagePath: String?
    let remoteImageURL: String?
    let pageURLForOG: String?
    let playableEntry: PlayableWebEntry?
    let localExperience: ExperienceItem?
}
