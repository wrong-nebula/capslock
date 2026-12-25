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
}
