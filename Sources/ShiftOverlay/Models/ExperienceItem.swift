import Foundation

struct ExperienceItem: Identifiable, Sendable {
    let id: String
    var title: String
    var subtitle: String
    var surface: SurfaceKind
    var badge: String
    var launchURL: URL?
    var filePath: String?
    var isLocalDiscovery: Bool
    var friendCount: Int
    var artworkName: String? = nil
    var localImagePath: String? = nil
    var remoteImageURL: String? = nil

    /// True for a game the player owns on Steam that is not on this Mac yet.
    var needsInstall: Bool {
        launchURL?.absoluteString.hasPrefix("steam://install/") == true
    }

    /// Where the game comes from. Epic, Battle.net and Mac games share the Steam surface but are not Steam games.
    var sourceLabel: String {
        guard surface == .steam, !id.hasPrefix("steam-"), !id.hasPrefix("sample-steam-") else { return surface.shortName }
        return badge
    }
}
