import Foundation

/// Unified descriptor passed into the cinematic Game Detail drawer
/// regardless of whether the title is a Playable Web world, Steam game, UE5 project, or macOS app.
struct GameDetailTarget: Identifiable, Sendable {
    let id: String
    let title: String
    let subtitle: String
    let platformLabel: String
    let genreOrBadge: String
    let artworkStyle: WorldArtworkBannerView.Style
    let artworkName: String?
    let localImagePath: String?
    let remoteImageURL: String?
    let pageURLForOG: String?
    let localFilePath: String?
    let webURLString: String?
    let hasDailySeed: Bool
    let sessionMinutes: Int
    let juiceScore: Int
    let playableEntry: PlayableWebEntry?
    let localExperience: ExperienceItem?
}
