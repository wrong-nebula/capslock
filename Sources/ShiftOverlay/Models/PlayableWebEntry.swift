import Foundation

struct PlayableWebEntry: Identifiable, Codable, Sendable {
    var id: String
    var title: String
    var subtitle: String
    var platform: WebGamePlatform
    var genre: String
    var urlString: String
    var hasDailySeed: Bool
    var activePlayers: Int
    var isUserPinned: Bool
    var tags: [String]
    var sessionMinutes: Int
    var juiceScore: Int // 0–100 craft / game-feel score (anti-slop signal)
    var isMultiplayer: Bool
    var isCreative: Bool
    var artworkName: String?
    var thumbnailURL: String?
    /// Slug in the public CAPSLOCK catalog. Set only for games that come from it.
    var catalogSlug: String?

    init(
        id: String,
        title: String,
        subtitle: String,
        platform: WebGamePlatform,
        genre: String,
        urlString: String,
        hasDailySeed: Bool,
        activePlayers: Int,
        isUserPinned: Bool,
        tags: [String] = ["arcade"],
        sessionMinutes: Int = 5,
        juiceScore: Int = 82,
        isMultiplayer: Bool = true,
        isCreative: Bool = false,
        artworkName: String? = nil,
        thumbnailURL: String? = nil,
        catalogSlug: String? = nil
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.platform = platform
        self.genre = genre
        self.urlString = urlString
        self.hasDailySeed = hasDailySeed
        self.activePlayers = activePlayers
        self.isUserPinned = isUserPinned
        self.tags = tags
        self.sessionMinutes = sessionMinutes
        self.juiceScore = juiceScore
        self.isMultiplayer = isMultiplayer
        self.isCreative = isCreative
        self.artworkName = artworkName
        self.thumbnailURL = thumbnailURL
        self.catalogSlug = catalogSlug
    }
}
